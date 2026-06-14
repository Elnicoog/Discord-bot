import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  GuildMember,
  type ButtonInteraction,
  type Message,
} from "discord.js";
import type { Command } from "./commands.js";
import {
  searchYoutube,
  playOrQueue,
  getQueue,
  skipSong,
  stopMusic,
  pauseResume,
  isPaused,
  getNowPlaying,
  setOnSongChange,
  isSpotifyUrl,
  isYoutubeUrl,
  type QueueEntry,
} from "./music.js";

// ─── Panel de control ─────────────────────────────────────────────────────────
function sourceEmoji(entry: QueueEntry) {
  return entry.source === "spotify" ? "🟢" : "🔴";
}

function buildPanel(entry: QueueEntry, queueLen: number, paused: boolean) {
  const embed = new EmbedBuilder()
    .setColor(paused ? 0xfee75c : 0x57f287)
    .setTitle(paused ? "⏸️ En pausa" : "🎵 Reproduciendo ahora")
    .setDescription(`### ${sourceEmoji(entry)} [${entry.title}](${entry.url})`)
    .addFields(
      { name: "⏱️ Duración", value: `\`${entry.duration}\``, inline: true },
      { name: "👤 Pedido por", value: entry.requestedBy, inline: true },
      { name: "📋 En cola", value: queueLen > 1 ? `${queueLen - 1} más` : "Última canción", inline: true },
    )
    .setTimestamp();
  if (entry.thumbnail) embed.setThumbnail(entry.thumbnail);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("music:pause")
      .setLabel(paused ? "▶️ Reanudar" : "⏸️ Pausar")
      .setStyle(paused ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("music:skip")
      .setLabel("⏭️ Siguiente")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("music:stop")
      .setLabel("⏹️ Parar")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("music:queue")
      .setLabel("📋 Cola")
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

function buildStoppedPanel() {
  const embed = new EmbedBuilder()
    .setColor(0xed4245)
    .setDescription("⏹️ Reproducción terminada. Usa `/reproducir` para poner más música.");
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("music:pause").setLabel("⏸️ Pausar").setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId("music:skip").setLabel("⏭️ Siguiente").setStyle(ButtonStyle.Primary).setDisabled(true),
    new ButtonBuilder().setCustomId("music:stop").setLabel("⏹️ Parar").setStyle(ButtonStyle.Danger).setDisabled(true),
    new ButtonBuilder().setCustomId("music:queue").setLabel("📋 Cola").setStyle(ButtonStyle.Secondary).setDisabled(true),
  );
  return { embeds: [embed], components: [row] };
}

// ─── /reproducir ─────────────────────────────────────────────────────────────
const reproducirCmd: Command = {
  data: new SlashCommandBuilder()
    .setName("reproducir")
    .setDescription("🎵 Reproduce música de YouTube o Spotify")
    .addStringOption((opt) =>
      opt
        .setName("cancion")
        .setDescription("Nombre, URL de YouTube o link de Spotify")
        .setRequired(true)
        .setAutocomplete(true),
    ) as SlashCommandBuilder,

  async execute(interaction) {
    const member = interaction.member as GuildMember;
    const voiceChannel = member.voice.channel;

    if (!voiceChannel) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("❌ Entra a un canal de voz primero.")],
        ephemeral: true,
      });
      return;
    }

    const input = interaction.options.getString("cancion", true);
    await interaction.deferReply();

    try {
      const guild = interaction.guild!;
      const { entry, queued } = await playOrQueue(
        guild,
        voiceChannel.id,
        interaction.channelId,
        input,
        interaction.user.displayName,
      );

      if (queued) {
        const queue = getQueue(guild.id);
        const embed = new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle(`➕ Añadida a la cola ${sourceEmoji(entry)}`)
          .setDescription(`**[${entry.title}](${entry.url})**`)
          .addFields(
            { name: "⏱️ Duración", value: `\`${entry.duration}\``, inline: true },
            { name: "👤 Pedido por", value: entry.requestedBy, inline: true },
            { name: "📋 Posición", value: `#${queue.length}`, inline: true },
          )
          .setTimestamp();
        if (entry.thumbnail) embed.setThumbnail(entry.thumbnail);
        await interaction.editReply({ embeds: [embed] });
        return;
      }

      const queue = getQueue(guild.id);
      const panelData = buildPanel(entry, queue.length, false);
      const panelMsg = await interaction.editReply(panelData) as Message;

      setOnSongChange(guild.id, (nextEntry) => {
        if (!nextEntry) { panelMsg.edit(buildStoppedPanel()).catch(() => {}); return; }
        const q = getQueue(guild.id);
        panelMsg.edit(buildPanel(nextEntry, q.length, false)).catch(() => {});
      });

    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error desconocido";
      await interaction.editReply({
        embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No pude reproducir esa canción.\n\`${msg}\``)],
      });
    }
  },
};

// ─── /cola ────────────────────────────────────────────────────────────────────
const colaCmd: Command = {
  data: new SlashCommandBuilder()
    .setName("cola")
    .setDescription("📋 Ver la cola de reproducción") as SlashCommandBuilder,

  async execute(interaction) {
    const queue = getQueue(interaction.guildId!);
    if (!queue.length) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xfee75c).setDescription("📭 La cola está vacía.")],
        ephemeral: true,
      });
      return;
    }
    const now = queue[0]!;
    const lines = queue.slice(1, 11).map((e, i) =>
      `**${i + 1}.** ${sourceEmoji(e)} [${e.title}](${e.url}) — \`${e.duration}\` · *${e.requestedBy}*`,
    );
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("📋 Cola de reproducción")
      .addFields({ name: "🎵 Ahora", value: `${sourceEmoji(now)} [${now.title}](${now.url}) — \`${now.duration}\``, inline: false })
      .setTimestamp();
    if (lines.length) embed.addFields({ name: `🔜 Siguientes (${queue.length - 1})`, value: lines.join("\n"), inline: false });
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};

// ─── /siguiente ───────────────────────────────────────────────────────────────
const siguienteCmd: Command = {
  data: new SlashCommandBuilder().setName("siguiente").setDescription("⏭️ Salta a la siguiente canción") as SlashCommandBuilder,
  async execute(interaction) {
    const skipped = skipSong(interaction.guildId!);
    if (!skipped) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("❌ No hay canción reproduciéndose.")], ephemeral: true });
      return;
    }
    await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x57f287).setDescription(`⏭️ Saltada: **${skipped.title}**`)], ephemeral: true });
  },
};

// ─── /pausa ───────────────────────────────────────────────────────────────────
const pausaCmd: Command = {
  data: new SlashCommandBuilder().setName("pausa").setDescription("⏸️ Pausa o reanuda la reproducción") as SlashCommandBuilder,
  async execute(interaction) {
    const result = pauseResume(interaction.guildId!);
    if (!result) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("❌ No hay música reproduciéndose.")], ephemeral: true });
      return;
    }
    await interaction.reply({ embeds: [new EmbedBuilder().setColor(0xfee75c).setDescription(result === "paused" ? "⏸️ Pausada." : "▶️ Reanudada.")], ephemeral: true });
  },
};

// ─── /parar ───────────────────────────────────────────────────────────────────
const pararCmd: Command = {
  data: new SlashCommandBuilder().setName("parar").setDescription("⏹️ Para la música y sale del canal de voz") as SlashCommandBuilder,
  async execute(interaction) {
    const stopped = stopMusic(interaction.guildId!);
    if (!stopped) {
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("❌ No hay música reproduciéndose.")], ephemeral: true });
      return;
    }
    await interaction.reply({ embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("⏹️ Detenido y desconectado.")], ephemeral: true });
  },
};

export const musicCommands: Command[] = [
  reproducirCmd, colaCmd, siguienteCmd, pausaCmd, pararCmd,
];

// ─── Handler de botones del panel ─────────────────────────────────────────────
export async function handleMusicButton(interaction: ButtonInteraction) {
  const guildId = interaction.guildId!;
  const action = interaction.customId.split(":")[1];

  switch (action) {
    case "pause": {
      const result = pauseResume(guildId);
      if (!result) { await interaction.reply({ content: "❌ No hay música.", ephemeral: true }); return; }
      const now = getNowPlaying(guildId);
      if (now) await interaction.update(buildPanel(now, getQueue(guildId).length, result === "paused"));
      else await interaction.update(buildStoppedPanel());
      break;
    }
    case "skip": {
      const skipped = skipSong(guildId);
      if (!skipped) { await interaction.reply({ content: "❌ No hay canción para saltar.", ephemeral: true }); return; }
      await interaction.deferUpdate();
      break;
    }
    case "stop": {
      stopMusic(guildId);
      await interaction.update(buildStoppedPanel());
      break;
    }
    case "queue": {
      const queue = getQueue(guildId);
      if (!queue.length) { await interaction.reply({ content: "📭 La cola está vacía.", ephemeral: true }); return; }
      const now = queue[0]!;
      const lines = queue.slice(1, 11).map((e, i) =>
        `**${i + 1}.** ${sourceEmoji(e)} [${e.title}](${e.url}) — \`${e.duration}\``,
      );
      const embed = new EmbedBuilder()
        .setColor(0x5865f2).setTitle("📋 Cola")
        .addFields({ name: "🎵 Ahora", value: `${sourceEmoji(now)} [${now.title}](${now.url}) — \`${now.duration}\``, inline: false });
      if (lines.length) embed.addFields({ name: `🔜 Siguientes (${queue.length - 1})`, value: lines.join("\n") });
      await interaction.reply({ embeds: [embed], ephemeral: true });
      break;
    }
  }
}

// ─── Autocomplete ─────────────────────────────────────────────────────────────
export async function handleMusicAutocomplete(
  focused: string,
): Promise<{ name: string; value: string }[]> {
  if (focused.length < 2) return [];
  // URLs directas → no mostrar opciones (se usan tal cual)
  if (isYoutubeUrl(focused) || isSpotifyUrl(focused)) return [];
  const results = await searchYoutube(focused, 8);
  return results.map((r) => ({
    name: `🔴 ${r.title.slice(0, 75)} [${r.duration}]`,
    value: r.url,
  }));
}
