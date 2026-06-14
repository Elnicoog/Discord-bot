import { Client, EmbedBuilder, TextChannel } from "discord.js";
import { db } from "@workspace/db";
import { botSettingsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger.js";

const USERNAME = "sonfelino";
const LIVE_CHANNEL_NAME = "trasmisiones";
const CHECK_INTERVAL_MS = 60 * 1000; // cada 1 minuto

// Claves en botSettingsTable
const KEY_MSG_ID      = "tiktok_live_sonfelino_msg_id";
const KEY_CHANNEL_ID  = "tiktok_live_sonfelino_channel_id";
const KEY_GUILD_ID    = "tiktok_live_sonfelino_guild_id";
const KEY_IS_LIVE     = "tiktok_live_sonfelino_active";

// ─── DB helpers ───────────────────────────────────────────────────────────────
async function getSetting(key: string): Promise<string | null> {
  const rows = await db.select().from(botSettingsTable).where(eq(botSettingsTable.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

async function setSetting(key: string, value: string): Promise<void> {
  await db.insert(botSettingsTable).values({ key, value })
    .onConflictDoUpdate({ target: botSettingsTable.key, set: { value, updatedAt: new Date() } });
}

async function deleteSetting(key: string): Promise<void> {
  await db.delete(botSettingsTable).where(eq(botSettingsTable.key, key));
}

// ─── Scraping TikTok ──────────────────────────────────────────────────────────
interface TikTokLiveInfo {
  isLive: boolean;
  avatarUrl?: string;
  nickname?: string;
  viewerCount?: number;
  roomId?: string;
}

async function fetchTikTokLiveInfo(): Promise<TikTokLiveInfo> {
  try {
    const res = await fetch(`https://www.tiktok.com/@${USERNAME}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });

    if (!res.ok) {
      logger.warn({ status: res.status }, "TikTok Live: respuesta con error");
      return { isLive: false };
    }

    const html = await res.text();

    // Extraer el JSON embebido por TikTok
    const jsonMatch = html.match(
      /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/,
    );
    if (!jsonMatch?.[1]) {
      logger.warn("TikTok Live: no se encontró JSON de rehydration");
      return { isLive: false };
    }

    const data = JSON.parse(jsonMatch[1]) as Record<string, any>;

    // Navegación por el objeto JSON de TikTok (estructura puede variar)
    const userDetail =
      data?.["__DEFAULT_SCOPE__"]?.["webapp.user-detail"]?.["userInfo"] ??
      data?.["__DEFAULT_SCOPE__"]?.["webapp.user-detail"] ??
      null;

    const user  = userDetail?.user  ?? userDetail?.User ?? null;
    const stats = userDetail?.stats ?? null;

    // Indicadores de live en distintas estructuras posibles
    const roomId: string | undefined =
      user?.roomId ??
      user?.liveRoomId ??
      user?.roomID ??
      undefined;

    // TikTok indica live con roomId presente Y status activo
    const isLiveByRoom = Boolean(roomId && roomId !== "0" && roomId !== "");

    // También puede haber un flag directo
    const isLiveFlag: boolean =
      user?.isLive === true ||
      user?.live === true ||
      userDetail?.isLiveNow === true ||
      false;

    const isLive = isLiveByRoom || isLiveFlag;

    // Avatar y nickname
    const avatarUrl: string | undefined =
      user?.avatarLarger ??
      user?.avatarMedium ??
      user?.avatar ??
      undefined;

    const nickname: string | undefined = user?.nickname ?? user?.Nickname ?? undefined;

    // Intentar leer el viewer count desde el live page si está en live
    let viewerCount: number | undefined;
    if (isLive && roomId) {
      viewerCount = await fetchViewerCount(roomId);
    }

    return { isLive, avatarUrl, nickname, viewerCount, roomId };
  } catch (err) {
    logger.error({ err }, "TikTok Live: error en fetch de perfil");
    return { isLive: false };
  }
}

async function fetchViewerCount(roomId: string): Promise<number | undefined> {
  try {
    // TikTok API pública para datos de sala
    const res = await fetch(
      `https://www.tiktok.com/api/live/detail/?aid=1988&roomID=${roomId}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        },
      },
    );
    if (!res.ok) return undefined;
    const json = (await res.json()) as Record<string, any>;
    const count =
      json?.liveRoomUserInfo?.total_user_desp ??
      json?.data?.liveRoom?.viewerCount ??
      json?.liveRoom?.viewerCount ??
      undefined;
    return typeof count === "number" ? count : undefined;
  } catch {
    return undefined;
  }
}

// ─── Embeds ───────────────────────────────────────────────────────────────────
function buildLiveEmbed(info: TikTokLiveInfo) {
  const name = info.nickname ?? `@${USERNAME}`;
  const embed = new EmbedBuilder()
    .setColor(0xfe2c55) // TikTok red
    .setTitle(`🔴 ${name} está en LIVE`)
    .setURL(`https://www.tiktok.com/@${USERNAME}/live`)
    .setDescription(
      `**Son Felino está en live** 🎮\n\n` +
      `📺 **[Únete al live aquí](https://www.tiktok.com/@${USERNAME}/live)**`,
    )
    .setTimestamp()
    .setFooter({ text: "TikTok Live • FelinoArmy Bot" });

  if (info.avatarUrl) embed.setThumbnail(info.avatarUrl);

  return embed;
}

function buildEndedEmbed(info: TikTokLiveInfo, startedAt: Date) {
  const name = info.nickname ?? `@${USERNAME}`;
  const duration = Math.round((Date.now() - startedAt.getTime()) / 60_000);
  const embed = new EmbedBuilder()
    .setColor(0x888888)
    .setTitle(`⚫ ${name} — Live terminado`)
    .setDescription(
      `El live de Son Felino ha terminado.\n\n` +
      `⏱️ **Duración:** aprox. ${duration} minuto${duration !== 1 ? "s" : ""}\n` +
      (info.viewerCount != null
        ? `👀 **Visitas:** ${info.viewerCount.toLocaleString("es-ES")}\n`
        : "") +
      `\n📺 [Ir al live](https://www.tiktok.com/@${USERNAME}/live)`,
    )
    .setTimestamp()
    .setFooter({ text: "TikTok Live • FelinoArmy Bot" });

  if (info.avatarUrl) embed.setThumbnail(info.avatarUrl);

  return embed;
}

// ─── Monitor principal ────────────────────────────────────────────────────────
export function startTiktokLiveWatcher(client: Client): void {
  logger.info({ username: USERNAME }, "Monitor de TikTok Live iniciado");

  let liveStartedAt: Date | null = null;
  let lastAvatar: string | undefined;
  let lastNickname: string | undefined;

  const check = async () => {
    const info = await fetchTikTokLiveInfo();

    // Actualizar datos de perfil si los tenemos
    if (info.avatarUrl) lastAvatar = info.avatarUrl;
    if (info.nickname) lastNickname = info.nickname;

    const wasLive = (await getSetting(KEY_IS_LIVE)) === "true";

    if (info.isLive && !wasLive) {
      // ── Recién empezó el live ──
      liveStartedAt = new Date();
      logger.info({ username: USERNAME }, "TikTok: detectado inicio de live");

      await setSetting(KEY_IS_LIVE, "true");

      for (const [, guild] of client.guilds.cache) {
        const channel = guild.channels.cache.find(
          (c) =>
            c.isTextBased() &&
            (c.name === LIVE_CHANNEL_NAME ||
              c.name.includes(LIVE_CHANNEL_NAME)),
        ) as TextChannel | undefined;

        if (!channel) {
          logger.warn({ guild: guild.name }, "TikTok Live: canal #live no encontrado");
          continue;
        }

        try {
          const msg = await channel.send({
            content: `@everyone 🔴 **¡Son Felino está en live!**`,
            embeds: [buildLiveEmbed(info)],
          });

          // Guardar referencia del mensaje para editarlo después
          await setSetting(KEY_MSG_ID, msg.id);
          await setSetting(KEY_CHANNEL_ID, channel.id);
          await setSetting(KEY_GUILD_ID, guild.id);

          logger.info({ guild: guild.name, msgId: msg.id }, "TikTok Live: anuncio enviado");
        } catch (err) {
          logger.error({ err, guild: guild.name }, "TikTok Live: error al enviar anuncio");
        }
      }
    } else if (!info.isLive && wasLive) {
      // ── Terminó el live ──
      logger.info({ username: USERNAME }, "TikTok: live terminado");

      await setSetting(KEY_IS_LIVE, "false");

      const msgId     = await getSetting(KEY_MSG_ID);
      const channelId = await getSetting(KEY_CHANNEL_ID);
      const guildId   = await getSetting(KEY_GUILD_ID);

      // Intentar obtener viewer count final
      const finalInfo: TikTokLiveInfo = {
        ...info,
        avatarUrl: info.avatarUrl ?? lastAvatar,
        nickname: info.nickname ?? lastNickname,
      };

      if (msgId && channelId && guildId) {
        try {
          const guild   = client.guilds.cache.get(guildId);
          const channel = guild?.channels.cache.get(channelId) as TextChannel | undefined;
          const msg     = await channel?.messages.fetch(msgId);

          if (msg) {
            await msg.edit({
              content: `⚫ **El live de Son Felino ha terminado**`,
              embeds: [buildEndedEmbed(finalInfo, liveStartedAt ?? new Date(Date.now() - 60_000))],
            });
            logger.info({ msgId }, "TikTok Live: mensaje de fin editado");
          }
        } catch (err) {
          logger.error({ err }, "TikTok Live: error al editar mensaje de fin");
        }
      }

      // Limpiar estado
      liveStartedAt = null;
      await deleteSetting(KEY_MSG_ID);
      await deleteSetting(KEY_CHANNEL_ID);
      await deleteSetting(KEY_GUILD_ID);
    }
  };

  // Primera comprobación al arrancar
  check().catch((err) => logger.error({ err }, "TikTok Live: error en comprobación inicial"));

  setInterval(() => {
    check().catch((err) => logger.error({ err }, "TikTok Live: error en comprobación periódica"));
  }, CHECK_INTERVAL_MS);
}
