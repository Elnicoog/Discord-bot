import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Message,
  TextChannel,
} from "discord.js";
import { db } from "@workspace/db";
import { botSettingsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger.js";

const USERNAME = "sonfelino";
const DISPLAY_NAME = "Son felino";
const PROFILE_URL = `https://www.tiktok.com/@${USERNAME}`;
const LIVE_URL = `${PROFILE_URL}/live`;
const ANNOUNCEMENT_CHANNEL_ID = "1438720227260108810";
const IDLE_INTERVAL_MS = 60 * 1000; // sin live: revisa cada 1 minuto
const LIVE_INTERVAL_MS = 30 * 1000; // en live: actualiza cada 30 segundos
const MISSES_TO_END = 2; // lecturas seguidas "sin live" antes de dar el live por terminado
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const LIVE_CONTENT = `@everyone 🔴 ${DISPLAY_NAME} está transmitiendo por TikTok`;
const ENDED_CONTENT = `⚫ ${DISPLAY_NAME} terminó su transmisión en TikTok`;

// Claves en botSettingsTable
const KEY_MSG_ID     = "tiktok_live_sonfelino_msg_id";
const KEY_CHANNEL_ID = "tiktok_live_sonfelino_channel_id";
const KEY_GUILD_ID   = "tiktok_live_sonfelino_guild_id";
const KEY_IS_LIVE    = "tiktok_live_sonfelino_active";
const KEY_PEAK       = "tiktok_live_sonfelino_peak";
const KEY_TOTAL      = "tiktok_live_sonfelino_total";

// Nombres de campo con los que TikTok suele devolver las cifras de la sala.
// La respuesta no está documentada, así que se buscan varios nombres posibles.
const CURRENT_KEYS = ["userCount", "user_count", "viewerCount", "viewer_count"];
const TOTAL_KEYS = ["totalUser", "total_user", "enterCount", "enter_count", "totalViewers"];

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

function parseStoredNumber(value: string | null): number | undefined {
  if (value === null) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// ─── Scraping TikTok ──────────────────────────────────────────────────────────
interface ViewerStats {
  current?: number;
  total?: number;
}

interface TikTokLiveInfo {
  /** false si no se pudo leer TikTok (error de red, bloqueo, HTML distinto). */
  ok: boolean;
  isLive: boolean;
  avatarUrl?: string;
  roomId?: string;
  viewers?: ViewerStats;
}

let warnedNoViewers = false;

function findNumber(obj: unknown, keys: string[], depth = 0): number | undefined {
  if (depth > 6 || obj === null || typeof obj !== "object") return undefined;
  const rec = obj as Record<string, unknown>;
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
  }
  for (const value of Object.values(rec)) {
    const found = findNumber(value, keys, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

async function fetchViewerStats(roomId: string): Promise<ViewerStats | undefined> {
  try {
    const res = await fetch(
      `https://www.tiktok.com/api/live/detail/?aid=1988&roomID=${roomId}`,
      { headers: { "User-Agent": USER_AGENT } },
    );
    if (!res.ok) return undefined;

    const json: unknown = await res.json();
    const current = findNumber(json, CURRENT_KEYS);
    const total = findNumber(json, TOTAL_KEYS);

    if (current === undefined && total === undefined && !warnedNoViewers) {
      warnedNoViewers = true;
      logger.warn(
        { topKeys: json !== null && typeof json === "object" ? Object.keys(json as object) : [] },
        "TikTok Live: la respuesta no trae cifras de espectadores",
      );
    }

    return { current, total };
  } catch {
    return undefined;
  }
}

async function fetchTikTokLiveInfo(): Promise<TikTokLiveInfo> {
  try {
    const res = await fetch(PROFILE_URL, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });

    if (!res.ok) {
      logger.warn({ status: res.status }, "TikTok Live: respuesta con error");
      return { ok: false, isLive: false };
    }

    const html = await res.text();

    // Extraer el JSON embebido por TikTok
    const jsonMatch = html.match(
      /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/,
    );
    if (!jsonMatch?.[1]) {
      logger.warn("TikTok Live: no se encontró JSON de rehydration");
      return { ok: false, isLive: false };
    }

    const data = JSON.parse(jsonMatch[1]) as Record<string, any>;

    // Navegación por el objeto JSON de TikTok (estructura puede variar)
    const userDetail =
      data?.["__DEFAULT_SCOPE__"]?.["webapp.user-detail"]?.["userInfo"] ??
      data?.["__DEFAULT_SCOPE__"]?.["webapp.user-detail"] ??
      null;

    const user = userDetail?.user ?? userDetail?.User ?? null;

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

    const avatarUrl: string | undefined =
      user?.avatarLarger ??
      user?.avatarMedium ??
      user?.avatar ??
      undefined;

    // Espectadores actuales y totales (solo mientras hay live)
    let viewers: ViewerStats | undefined;
    if (isLive && roomId) {
      viewers = await fetchViewerStats(roomId);
    }

    return { ok: true, isLive, avatarUrl, roomId, viewers };
  } catch (err) {
    logger.error({ err }, "TikTok Live: error en fetch de perfil");
    return { ok: false, isLive: false };
  }
}

// ─── Embed y botón ────────────────────────────────────────────────────────────
interface LiveStats {
  peak?: number;
  total?: number;
}

function formatViewers(value: number | undefined): string {
  return value !== undefined ? `${value.toLocaleString("es-ES")} 👥` : "—";
}

function buildEmbed(state: "live" | "ended", avatarUrl: string | undefined, stats: LiveStats) {
  const live = state === "live";

  const embed = new EmbedBuilder()
    .setColor(live ? 0xfe2c55 : 0x888888) // rojo TikTok / gris
    .setTitle(
      live
        ? `🔴 Transmisión de ${DISPLAY_NAME} en vivo`
        : `Transmisión de ${DISPLAY_NAME} finalizada`,
    )
    .setDescription(live ? "La transmisión está en vivo ahora mismo." : "La transmisión ha terminado.")
    .addFields(
      { name: "Streamer", value: USERNAME, inline: true },
      { name: "Espectadores máximos", value: formatViewers(stats.peak), inline: true },
      { name: "Plataforma", value: "TikTok", inline: true },
      { name: "Espectadores totales", value: formatViewers(stats.total), inline: true },
    )
    .setTimestamp()
    .setFooter({ text: "TikTok Live • FelinoArmy Bot" });

  if (avatarUrl) embed.setThumbnail(avatarUrl);

  return embed;
}

/** Botón "Ver en TikTok": al live si está transmitiendo, al perfil si ya terminó. */
function buildButtonRow(live: boolean) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel("Ver en TikTok")
      .setURL(live ? LIVE_URL : PROFILE_URL),
  );
}

/**
 * Anuncio de prueba (sin @everyone) con cifras de ejemplo, para ver el diseño
 * en Discord sin esperar a un live real. Lo usa el comando /probar-anuncio.
 */
export function buildTestLiveMessage(state: "live" | "ended") {
  const live = state === "live";
  return {
    content: live
      ? "🧪 PRUEBA — así se verá el anuncio cuando Son felino prenda un live (sin mención)"
      : "🧪 PRUEBA — así se verá el anuncio cuando termine el live",
    embeds: [buildEmbed(state, undefined, { peak: 6, total: 91 })],
    components: [buildButtonRow(live)],
  };
}

async function fetchTrackedMessage(client: Client): Promise<Message | null> {
  const [msgId, channelId, guildId] = await Promise.all([
    getSetting(KEY_MSG_ID),
    getSetting(KEY_CHANNEL_ID),
    getSetting(KEY_GUILD_ID),
  ]);
  if (!msgId || !channelId || !guildId) return null;

  const channel = client.guilds.cache.get(guildId)?.channels.cache.get(channelId) as
    | TextChannel
    | undefined;
  if (!channel) return null;

  return channel.messages.fetch(msgId).catch(() => null);
}

// ─── Monitor principal ────────────────────────────────────────────────────────
export function startTiktokLiveWatcher(client: Client): void {
  logger.info({ username: USERNAME }, "Monitor de TikTok Live iniciado");

  let stats: LiveStats = {};
  let lastAvatar: string | undefined;
  let lastRendered = "";
  let misses = 0;
  let isLiveNow = false;

  const renderKey = () => `${stats.peak ?? "-"}|${stats.total ?? "-"}`;

  /** Actualiza máximo y total con la lectura nueva. Devuelve true si algo cambió. */
  const applyViewers = (viewers: ViewerStats | undefined): boolean => {
    if (!viewers) return false;
    let changed = false;

    if (viewers.current !== undefined && viewers.current > (stats.peak ?? -1)) {
      stats.peak = viewers.current;
      changed = true;
    }
    // El total acumulado solo puede subir
    if (viewers.total !== undefined && viewers.total > (stats.total ?? -1)) {
      stats.total = viewers.total;
      changed = true;
    }
    return changed;
  };

  const persistStats = async () => {
    if (stats.peak !== undefined) await setSetting(KEY_PEAK, String(stats.peak));
    if (stats.total !== undefined) await setSetting(KEY_TOTAL, String(stats.total));
  };

  const loadStats = async () => {
    const [peak, total] = await Promise.all([getSetting(KEY_PEAK), getSetting(KEY_TOTAL)]);
    stats = { peak: parseStoredNumber(peak), total: parseStoredNumber(total) };
  };

  const announceLive = async () => {
    for (const [, guild] of client.guilds.cache) {
      const channel = guild.channels.cache.get(ANNOUNCEMENT_CHANNEL_ID);
      if (!channel?.isTextBased()) continue;
      const textChannel = channel as TextChannel;

      try {
        const msg = await textChannel.send({
          content: LIVE_CONTENT,
          embeds: [buildEmbed("live", lastAvatar, stats)],
          components: [buildButtonRow(true)],
        });

        // Guardar referencia del mensaje para actualizarlo durante el live
        await setSetting(KEY_MSG_ID, msg.id);
        await setSetting(KEY_CHANNEL_ID, channel.id);
        await setSetting(KEY_GUILD_ID, guild.id);

        logger.info({ guild: guild.name, channelId: ANNOUNCEMENT_CHANNEL_ID, msgId: msg.id }, "TikTok Live: anuncio enviado");
      } catch (err) {
        logger.error({ err, guild: guild.name }, "TikTok Live: error al enviar anuncio");
      }
    }
    lastRendered = renderKey();
  };

  const refreshLiveMessage = async () => {
    const msg = await fetchTrackedMessage(client);
    if (!msg) return;

    try {
      await msg.edit({
        embeds: [buildEmbed("live", lastAvatar, stats)],
        components: [buildButtonRow(true)],
      });
      lastRendered = renderKey();
    } catch (err) {
      logger.error({ err }, "TikTok Live: error al actualizar el anuncio");
    }
  };

  const finishLive = async () => {
    const msg = await fetchTrackedMessage(client);
    let edited = false;

    if (msg) {
      try {
        // El aviso de inicio y el aviso de cierre son el mismo mensaje.
        await msg.edit({
          content: ENDED_CONTENT,
          embeds: [buildEmbed("ended", lastAvatar, stats)],
          components: [buildButtonRow(false)],
        });
        edited = true;
        logger.info({ msgId: msg.id }, "TikTok Live: mensaje original editado al finalizar");
      } catch (err) {
        logger.error({ err, msgId: msg.id }, "TikTok Live: error al editar mensaje de fin; se reintentará");
      }
    } else {
      logger.warn("TikTok Live: no se encontró el mensaje original; se conservará la referencia para reintentar");
    }

    // No perder la referencia si Discord tuvo un error temporal o el bot se
    // reinició: el siguiente ciclo debe volver a editar el mismo mensaje.
    if (!edited) {
      await setSetting(KEY_IS_LIVE, "true");
      return;
    }

    await setSetting(KEY_IS_LIVE, "false");

    // Limpiar estado únicamente después de confirmar la edición.
    await Promise.all([
      deleteSetting(KEY_MSG_ID),
      deleteSetting(KEY_CHANNEL_ID),
      deleteSetting(KEY_GUILD_ID),
      deleteSetting(KEY_PEAK),
      deleteSetting(KEY_TOTAL),
    ]);
    stats = {};
    lastRendered = "";
  };

  const check = async () => {
    const info = await fetchTikTokLiveInfo();

    // Si no se pudo leer TikTok no se cambia nada: evita falsos "terminó" y avisos repetidos
    if (!info.ok) return;

    if (info.avatarUrl) lastAvatar = info.avatarUrl;

    const wasLive = (await getSetting(KEY_IS_LIVE)) === "true";
    isLiveNow = info.isLive || wasLive;

    if (info.isLive) {
      misses = 0;

      if (!wasLive) {
        // ── Recién empezó el live ──
        logger.info({ username: USERNAME }, "TikTok: detectado inicio de live");
        stats = {};
        warnedNoViewers = false;
        applyViewers(info.viewers);

        await setSetting(KEY_IS_LIVE, "true");
        await persistStats();
        await announceLive();
      } else {
        // ── Live en curso: actualizar cifras ──
        if (applyViewers(info.viewers)) await persistStats();
        if (renderKey() !== lastRendered) await refreshLiveMessage();
      }
      return;
    }

    if (wasLive) {
      // ── Posible fin del live: se exigen varias lecturas seguidas sin live ──
      misses += 1;
      if (misses < MISSES_TO_END) return;

      misses = 0;
      logger.info({ username: USERNAME }, "TikTok: live terminado");
      await finishLive();
      isLiveNow = false;
    }
  };

  const loop = async () => {
    try {
      await check();
    } catch (err) {
      logger.error({ err }, "TikTok Live: error en la comprobación");
    }
    setTimeout(() => {
      void loop();
    }, isLiveNow ? LIVE_INTERVAL_MS : IDLE_INTERVAL_MS);
  };

  // Recuperar cifras guardadas (por si el bot se reinició en pleno live) y arrancar
  loadStats()
    .catch((err) => logger.error({ err }, "TikTok Live: no se pudieron cargar las cifras guardadas"))
    .finally(() => {
      void loop();
    });
}
