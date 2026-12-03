import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  MessageCreateOptions,
  TextChannel,
} from "discord.js";
import { db } from "@workspace/db";
import { botSettingsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger.js";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const TRANSMISSIONS_CHANNEL = "「trasmisiones」🎬";

interface WatchedAccount {
  username: string;
  /** Clave en botSettingsTable donde se guarda el último video conocido. */
  settingsKey: string;
  buildMessage: (videoId: string) => MessageCreateOptions;
}

function videoUrl(username: string, videoId: string): string {
  return `https://www.tiktok.com/@${username}/video/${videoId}`;
}

function buildSonFelinoVideoMessage(
  url: string,
  content = "@everyone 🎬 Son felino subió un video nuevo a TikTok",
): MessageCreateOptions {
  const embed = new EmbedBuilder()
    .setColor(0xfe2c55)
    .setTitle("🎬 Nuevo video de Son felino")
    .setDescription("Son felino acaba de subir un video nuevo a TikTok.")
    .addFields(
      { name: "Streamer", value: "sonfelino", inline: true },
      { name: "Plataforma", value: "TikTok", inline: true },
    )
    .setTimestamp()
    .setFooter({ text: "TikTok • FelinoArmy Bot" });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Ver en TikTok").setURL(url),
  );

  return {
    content,
    embeds: [embed],
    components: [row],
  };
}

/**
 * Aviso de video de prueba (sin @everyone) que apunta al perfil, para ver el
 * diseño en Discord. Lo usa el comando /probar-anuncio.
 */
export function buildTestVideoMessage(): MessageCreateOptions {
  return buildSonFelinoVideoMessage(
    "https://www.tiktok.com/@sonfelino",
    "🧪 PRUEBA — así se verá el aviso cuando Son felino suba un video (sin mención)",
  );
}

const ACCOUNTS: WatchedAccount[] = [
  {
    username: "sonfelinoguias",
    // Se mantiene la clave original para no re-anunciar el último video al desplegar
    settingsKey: "tiktok_last_video_id",
    buildMessage: (videoId) => ({
      content: `@everyone Sonfelinoguias ha subido una nueva guia 🎮\n${videoUrl("sonfelinoguias", videoId)}`,
    }),
  },
  {
    username: "sonfelino",
    settingsKey: "tiktok_last_video_id_sonfelino",
    buildMessage: (videoId) => buildSonFelinoVideoMessage(videoUrl("sonfelino", videoId)),
  },
];

async function getLatestTiktokVideoId(username: string): Promise<string | null> {
  try {
    const res = await fetch(`https://www.tiktok.com/@${username}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });

    if (!res.ok) {
      logger.warn({ status: res.status, username }, "TikTok respondió con error");
      return null;
    }

    const html = await res.text();

    const patterns = [
      /"videoId"\s*:\s*"(\d{15,20})"/,
      /\/video\/(\d{15,20})/,
      /"id"\s*:\s*"(\d{15,20})"/,
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) return match[1];
    }

    logger.warn({ username }, "TikTok: no se pudo extraer ID de video del HTML");
    return null;
  } catch (err) {
    logger.error({ err, username }, "TikTok: error al hacer fetch");
    return null;
  }
}

async function getLastKnownVideoId(settingsKey: string): Promise<string | null> {
  try {
    const rows = await db
      .select()
      .from(botSettingsTable)
      .where(eq(botSettingsTable.key, settingsKey))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch {
    return null;
  }
}

async function saveLastVideoId(settingsKey: string, videoId: string): Promise<void> {
  try {
    await db
      .insert(botSettingsTable)
      .values({ key: settingsKey, value: videoId })
      .onConflictDoUpdate({
        target: botSettingsTable.key,
        set: { value: videoId, updatedAt: new Date() },
      });
  } catch (err) {
    logger.error({ err, settingsKey }, "TikTok: error al guardar ID de video");
  }
}

export function startTiktokWatcher(client: Client): void {
  logger.info(
    { accounts: ACCOUNTS.map((a) => a.username) },
    "Monitor de videos de TikTok iniciado",
  );

  const checkAccount = async (account: WatchedAccount) => {
    const latestId = await getLatestTiktokVideoId(account.username);
    if (!latestId) return;

    const lastKnown = await getLastKnownVideoId(account.settingsKey);

    if (lastKnown === null) {
      // Primera vez: se guarda el video actual sin anunciarlo
      await saveLastVideoId(account.settingsKey, latestId);
      logger.info({ videoId: latestId, username: account.username }, "TikTok: ID inicial guardado");
      return;
    }

    if (latestId === lastKnown) return;

    await saveLastVideoId(account.settingsKey, latestId);

    for (const [, guild] of client.guilds.cache) {
      const channel = guild.channels.cache.find(
        (c) => c.name === TRANSMISSIONS_CHANNEL && c.isTextBased(),
      ) as TextChannel | undefined;

      if (!channel) {
        logger.warn({ guild: guild.name }, "TikTok: canal de trasmisiones no encontrado");
        continue;
      }

      await channel
        .send(account.buildMessage(latestId))
        .catch((err) =>
          logger.error({ err, guild: guild.name, username: account.username }, "TikTok: error al notificar"),
        );

      logger.info(
        { guild: guild.name, videoId: latestId, username: account.username },
        "TikTok: notificación enviada",
      );
    }
  };

  const check = async () => {
    for (const account of ACCOUNTS) {
      await checkAccount(account).catch((err) =>
        logger.error({ err, username: account.username }, "TikTok: error al revisar la cuenta"),
      );
    }
  };

  check().catch((err) => logger.error({ err }, "TikTok: error en verificación inicial"));
  setInterval(() => {
    check().catch((err) => logger.error({ err }, "TikTok: error en verificación periódica"));
  }, CHECK_INTERVAL_MS);
}
