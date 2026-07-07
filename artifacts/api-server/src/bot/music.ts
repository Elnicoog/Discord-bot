import {
  createAudioPlayer,
  createAudioResource,
  joinVoiceChannel,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState,
  NoSubscriberBehavior,
  StreamType,
  type AudioPlayer,
  type VoiceConnection,
} from "@discordjs/voice";
import { create as createYtdlp } from "yt-dlp-exec";
import playdl from "play-dl";
import { existsSync } from "fs";
import { chmod, writeFile, mkdir } from "fs/promises";
import path from "path";
import os from "os";
import type { Guild } from "discord.js";
import { logger } from "../lib/logger.js";

export interface QueueEntry {
  title: string;
  url: string;
  thumbnail?: string;
  duration: string;
  requestedBy: string;
  source: "youtube" | "spotify";
}

interface GuildPlayer {
  queue: QueueEntry[];
  voiceChannelId: string;
  textChannelId: string;
  audioPlayer: AudioPlayer;
  connection: VoiceConnection;
  paused: boolean;
  onSongChange?: (entry: QueueEntry | null) => void;
}

const players = new Map<string, GuildPlayer>();

// ─── yt-dlp binario ───────────────────────────────────────────────────────────
// Ruta portable: funciona tanto en Replit como en otros hosts (Wispbyte, etc.)
const YTDLP_DIR =
  process.env["YTDLP_DIR"] || path.join(os.tmpdir(), "felinoarmy-bin");
const YTDLP_PATH = path.join(YTDLP_DIR, "yt-dlp");
let ytdlp: ReturnType<typeof createYtdlp> | null = null;

async function getYtdlp() {
  if (ytdlp) return ytdlp;
  if (!existsSync(YTDLP_PATH)) {
    logger.info("Descargando yt-dlp...");
    await mkdir(path.dirname(YTDLP_PATH), { recursive: true });
    const res = await fetch(
      "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux",
    );
    if (!res.ok) throw new Error(`Error descargando yt-dlp: ${res.status}`);
    await writeFile(YTDLP_PATH, Buffer.from(await res.arrayBuffer()));
    await chmod(YTDLP_PATH, 0o755);
    logger.info("yt-dlp descargado correctamente");
  }
  ytdlp = createYtdlp(YTDLP_PATH);
  return ytdlp;
}

function formatSeconds(secs: number): string {
  if (!secs || isNaN(secs)) return "?";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ─── Detectores de URL ────────────────────────────────────────────────────────
export function isYoutubeUrl(s: string) {
  return /youtube\.com|youtu\.be/.test(s);
}
export function isSpotifyUrl(s: string) {
  return /open\.spotify\.com\/(track|album|playlist)/.test(s);
}

// ─── Búsqueda en YouTube (autocomplete) ──────────────────────────────────────
export async function searchYoutube(
  query: string,
  limit = 8,
): Promise<{ title: string; url: string; duration: string }[]> {
  try {
    const results = await playdl.search(query, {
      source: { youtube: "video" },
      limit,
    });
    return results.map((r) => ({
      title: (r.title ?? "Desconocido").slice(0, 100),
      url: r.url,
      duration: r.durationRaw ?? "?",
    }));
  } catch {
    return [];
  }
}

// ─── Info de Spotify vía scraping embed ───────────────────────────────────────
async function getSpotifyInfo(
  url: string,
): Promise<{ title: string; artists: string; thumbnail?: string } | null> {
  try {
    // Extraer ID del track de la URL de Spotify
    const match = url.match(/open\.spotify\.com\/track\/([a-zA-Z0-9]+)/);
    if (!match) return null;
    const trackId = match[1];
    const res = await fetch(
      `https://open.spotify.com/embed/track/${trackId}`,
      { headers: { "User-Agent": "Mozilla/5.0" } },
    );
    if (!res.ok) return null;
    const html = await res.text();
    // Extraer JSON de metadata embebido
    const jsonMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!jsonMatch) return null;
    const data = JSON.parse(jsonMatch[1]) as any;
    const entity = data?.props?.pageProps?.state?.data?.entity;
    if (!entity) return null;
    return {
      title: entity.name ?? "Desconocido",
      artists: (entity.artists ?? []).map((a: any) => a.name).join(", ") || "Artista desconocido",
      thumbnail: entity.visualIdentity?.image?.[0]?.url ?? entity.coverArt?.sources?.[0]?.url,
    };
  } catch {
    return null;
  }
}

// ─── Resolver URL a entry reproducible ───────────────────────────────────────
export async function resolveEntry(
  input: string,
  requestedBy: string,
): Promise<QueueEntry | null> {
  // Spotify track → buscar en YouTube
  if (isSpotifyUrl(input)) {
    const info = await getSpotifyInfo(input);
    if (!info) return null;
    const query = `${info.title} ${info.artists}`;
    const results = await searchYoutube(query, 1);
    if (!results.length) return null;
    return {
      title: `${info.title} — ${info.artists}`,
      url: results[0]!.url,
      thumbnail: info.thumbnail,
      duration: results[0]!.duration,
      requestedBy,
      source: "spotify",
    };
  }

  // URL de YouTube o texto → info via yt-dlp
  const ydl = await getYtdlp();
  const info = await (ydl as any)(input, {
    dumpSingleJson: true,
    noCheckCertificates: true,
    noWarnings: true,
    preferFreeFormats: true,
    format: "bestaudio/best",
  }) as { title?: string; duration?: number; thumbnail?: string; webpage_url?: string };

  return {
    title: info.title ?? "Desconocido",
    url: input,
    thumbnail: info.thumbnail,
    duration: formatSeconds(info.duration ?? 0),
    requestedBy,
    source: "youtube",
  };
}

// ─── Registrar callback ───────────────────────────────────────────────────────
export function setOnSongChange(
  guildId: string,
  cb: (entry: QueueEntry | null) => void,
) {
  const gp = players.get(guildId);
  if (gp) gp.onSongChange = cb;
}

// ─── Reproducir o encolar ────────────────────────────────────────────────────
export async function playOrQueue(
  guild: Guild,
  voiceChannelId: string,
  textChannelId: string,
  input: string,
  requestedBy: string,
): Promise<{ entry: QueueEntry; queued: boolean }> {
  const entry = await resolveEntry(input, requestedBy);
  if (!entry) throw new Error("No se pudo resolver la canción");

  const existing = players.get(guild.id);
  if (existing) {
    existing.queue.push(entry);
    return { entry, queued: true };
  }

  const connection = joinVoiceChannel({
    channelId: voiceChannelId,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true,
  });

  await entersState(connection, VoiceConnectionStatus.Ready, 20_000);

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      logger.info({ guildId: guild.id }, "Desconectado de voz permanentemente");
      cleanup(guild.id);
    }
  });

  const audioPlayer = createAudioPlayer({
    behaviors: { noSubscriber: NoSubscriberBehavior.Stop },
  });
  connection.subscribe(audioPlayer);

  const gp: GuildPlayer = {
    queue: [entry],
    voiceChannelId,
    textChannelId,
    audioPlayer,
    connection,
    paused: false,
  };
  players.set(guild.id, gp);

  await startPlaying(guild.id);
  return { entry, queued: false };
}

// ─── Reproductor interno ──────────────────────────────────────────────────────
async function startPlaying(guildId: string) {
  const gp = players.get(guildId);
  if (!gp || gp.queue.length === 0) {
    gp?.onSongChange?.(null);
    cleanup(guildId);
    return;
  }

  const entry = gp.queue[0]!;
  gp.paused = false;

  try {
    const ydl = await getYtdlp();
    const proc = (ydl as any).exec(entry.url, {
      format: "bestaudio/best",
      output: "-",
      quiet: true,
      noCheckCertificates: true,
      noWarnings: true,
      addHeaders: "referer:youtube.com",
    });

    if (!proc.stdout) throw new Error("yt-dlp no produjo stdout");

    proc.on("error", (err: Error) => {
      logger.error({ err, title: entry.title }, "Error en proceso yt-dlp");
    });

    const resource = createAudioResource(proc.stdout, {
      inputType: StreamType.Arbitrary,
    });

    gp.audioPlayer.play(resource);
    gp.onSongChange?.(entry);
    logger.info({ title: entry.title, source: entry.source }, "🎵 Reproduciendo");
  } catch (err) {
    logger.error({ err, title: entry.title }, "Error al reproducir canción");
    gp.queue.shift();
    await startPlaying(guildId);
    return;
  }

  gp.audioPlayer.once(AudioPlayerStatus.Idle, () => {
    const current = players.get(guildId);
    if (!current) return;
    current.queue.shift();
    startPlaying(guildId).catch((e) =>
      logger.error({ err: e }, "Error en siguiente canción"),
    );
  });
}

function cleanup(guildId: string) {
  const gp = players.get(guildId);
  gp?.connection.destroy();
  players.delete(guildId);
}

// ─── Controles públicos ───────────────────────────────────────────────────────
export function getQueue(guildId: string): QueueEntry[] {
  return players.get(guildId)?.queue ?? [];
}
export function isPaused(guildId: string): boolean {
  return players.get(guildId)?.paused ?? false;
}
export function getNowPlaying(guildId: string): QueueEntry | null {
  return players.get(guildId)?.queue[0] ?? null;
}
export function skipSong(guildId: string): QueueEntry | null {
  const gp = players.get(guildId);
  if (!gp || !gp.queue.length) return null;
  const skipped = gp.queue[0]!;
  gp.audioPlayer.stop(true);
  return skipped;
}
export function stopMusic(guildId: string): boolean {
  const gp = players.get(guildId);
  if (!gp) return false;
  gp.queue = [];
  gp.audioPlayer.stop(true);
  cleanup(guildId);
  return true;
}
export function pauseResume(guildId: string): "paused" | "resumed" | null {
  const gp = players.get(guildId);
  if (!gp) return null;
  if (gp.paused) { gp.audioPlayer.unpause(); gp.paused = false; return "resumed"; }
  else { gp.audioPlayer.pause(); gp.paused = true; return "paused"; }
}
export function isPlaying(guildId: string): boolean {
  return players.has(guildId);
}
