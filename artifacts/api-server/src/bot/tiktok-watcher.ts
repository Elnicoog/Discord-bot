import { Client, TextChannel } from "discord.js";
import { db } from "@workspace/db";
import { botSettingsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger.js";

const TIKTOK_USERNAME = "sonfelinoguias";
const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const TRANSMISSIONS_CHANNEL = "「trasmisiones」🎬";
const SETTINGS_KEY = "tiktok_last_video_id";

async function getLatestTiktokVideoId(): Promise<string | null> {
  try {
    const res = await fetch(`https://www.tiktok.com/@${TIKTOK_USERNAME}`, {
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
      logger.warn({ status: res.status }, "TikTok respondió con error");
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

    logger.warn("TikTok: no se pudo extraer ID de video del HTML");
    return null;
  } catch (err) {
    logger.error({ err }, "TikTok: error al hacer fetch");
    return null;
  }
}

async function getLastKnownVideoId(): Promise<string | null> {
  try {
    const rows = await db
      .select()
      .from(botSettingsTable)
      .where(eq(botSettingsTable.key, SETTINGS_KEY))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch {
    return null;
  }
}

async function saveLastVideoId(videoId: string): Promise<void> {
  try {
    await db
      .insert(botSettingsTable)
      .values({ key: SETTINGS_KEY, value: videoId })
      .onConflictDoUpdate({
        target: botSettingsTable.key,
        set: { value: videoId, updatedAt: new Date() },
      });
  } catch (err) {
    logger.error({ err }, "TikTok: error al guardar ID de video");
  }
}

export function startTiktokWatcher(client: Client): void {
  logger.info("Monitor de TikTok iniciado para @sonfelinoguias");

  const check = async () => {
    const latestId = await getLatestTiktokVideoId();
    if (!latestId) return;

    const lastKnown = await getLastKnownVideoId();

    if (lastKnown === null) {
      await saveLastVideoId(latestId);
      logger.info({ videoId: latestId }, "TikTok: ID inicial guardado");
      return;
    }

    if (latestId !== lastKnown) {
      await saveLastVideoId(latestId);

      for (const [, guild] of client.guilds.cache) {
        const channel = guild.channels.cache.find(
          (c) => c.name === TRANSMISSIONS_CHANNEL && c.isTextBased(),
        ) as TextChannel | undefined;

        if (!channel) {
          logger.warn({ guild: guild.name }, "TikTok: canal de trasmisiones no encontrado");
          continue;
        }

        await channel
          .send(
            `@everyone Sonfelinoguias ha subido una nueva guia 🎮\nhttps://www.tiktok.com/@${TIKTOK_USERNAME}/video/${latestId}`,
          )
          .catch((err) => logger.error({ err, guild: guild.name }, "TikTok: error al notificar"));

        logger.info({ guild: guild.name, videoId: latestId }, "TikTok: notificación enviada");
      }
    }
  };

  check().catch((err) => logger.error({ err }, "TikTok: error en verificación inicial"));
  setInterval(() => {
    check().catch((err) => logger.error({ err }, "TikTok: error en verificación periódica"));
  }, CHECK_INTERVAL_MS);
}
