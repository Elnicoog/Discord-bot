import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ButtonInteraction,
  AttachmentBuilder,
} from "discord.js";
import type { Command } from "./commands.js";
import { logger } from "../lib/logger.js";

// ─── Acciones sociales ───────────────────────────────────────────────────────
const SOCIAL_ACTIONS = [
  { name: "abrazar",    endpoint: "hug",      emoji: "🤗", text: "abrazó",               returnText: "le devolvió el abrazo" },
  { name: "besar",      endpoint: "kiss",     emoji: "💋", text: "besó",                 returnText: "le devolvió el beso" },
  { name: "acariciar",  endpoint: "pat",      emoji: "🥰", text: "acarició",              returnText: "le devolvió la caricia" },
  { name: "abofetear",  endpoint: "slap",     emoji: "💢", text: "abofeteó",              returnText: "le devolvió la bofetada" },
  { name: "morder",     endpoint: "bite",     emoji: "😤", text: "mordió",                returnText: "le mordió de vuelta" },
  { name: "cosquillas", endpoint: "tickle",   emoji: "😂", text: "hizo cosquillas a",     returnText: "le hizo cosquillas de vuelta" },
  { name: "saludar",    endpoint: "wave",     emoji: "👋", text: "saludó",                returnText: "le devolvió el saludo" },
  { name: "mimar",      endpoint: "cuddle",   emoji: "🫂", text: "mimó",                 returnText: "lo mimó de vuelta" },
  { name: "punetazo",   endpoint: "punch",    emoji: "👊", text: "dio un puñetazo a",    returnText: "le devolvió el golpe" },
  { name: "poke",       endpoint: "poke",     emoji: "👉", text: "hizo poke a",           returnText: "le hizo poke de vuelta" },
  { name: "palmadita",  endpoint: "pat",      emoji: "✋", text: "dio una palmadita a",   returnText: "le devolvió la palmadita" },
  { name: "bailar",     endpoint: "dance",    emoji: "💃", text: "bailó con",             returnText: "bailó de vuelta" },
  { name: "reir",       endpoint: "laugh",    emoji: "😂", text: "se rió de",             returnText: "también se rió" },
  { name: "llorar",     endpoint: "cry",      emoji: "😭", text: "lloró con",             returnText: "también lloró" },
  { name: "highfive",   endpoint: "highfive", emoji: "🖐️", text: "chocó esos cinco con", returnText: "le chocó los cinco" },
] as const;

type SocialAction = (typeof SOCIAL_ACTIONS)[number];

// ─── Obtener GIF como attachment (descarga el binario y lo sube directamente) ──
async function fetchGifAttachment(endpoint: string): Promise<{ attachment: AttachmentBuilder; filename: string } | null> {
  try {
    // Paso 1: obtener la URL del GIF desde la API
    const apiRes = await fetch(`https://nekos.best/api/v2/${endpoint}?amount=1`, {
      headers: { "User-Agent": "FelinoArmyBot/1.0" },
    });
    if (!apiRes.ok) {
      logger.warn({ endpoint, status: apiRes.status }, "nekos.best API error");
      return null;
    }
    const data = await apiRes.json() as { results: { url: string }[] };
    const gifUrl = data.results[0]?.url;
    if (!gifUrl) return null;

    // Paso 2: descargar el GIF como binario
    const gifRes = await fetch(gifUrl, {
      headers: { "User-Agent": "FelinoArmyBot/1.0" },
    });
    if (!gifRes.ok) {
      logger.warn({ gifUrl, status: gifRes.status }, "Error descargando GIF");
      return null;
    }

    const arrayBuffer = await gifRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const filename = `${endpoint}.gif`;

    logger.info({ endpoint, bytes: buffer.byteLength }, "GIF descargado correctamente");

    return {
      attachment: new AttachmentBuilder(buffer, { name: filename }),
      filename,
    };
  } catch (err) {
    logger.error({ err, endpoint }, "Error al obtener GIF social");
    return null;
  }
}

// ─── Generador de comandos ───────────────────────────────────────────────────
function makeSocialCommand(action: SocialAction): Command {
  return {
    data: new SlashCommandBuilder()
      .setName(action.name)
      .setDescription(`${action.emoji} Interactúa con otro miembro del servidor`)
      .addUserOption((opt) =>
        opt
          .setName("usuario")
          .setDescription("Persona a quien va dirigido")
          .setRequired(true),
      ) as SlashCommandBuilder,

    async execute(interaction) {
      const sender = interaction.user;
      const target = interaction.options.getUser("usuario", true);

      if (target.bot) {
        await interaction.reply({ content: "❌ No puedes interactuar con bots.", ephemeral: true });
        return;
      }
      if (target.id === sender.id) {
        await interaction.reply({ content: "❌ ¡No puedes hacerlo contigo mismo!", ephemeral: true });
        return;
      }

      await interaction.deferReply();

      const gif = await fetchGifAttachment(action.endpoint);

      const embed = new EmbedBuilder()
        .setColor(0xff69b4)
        .setDescription(`## ${action.emoji} ${sender.displayName} ${action.text} ${target.displayName}`)
        .setFooter({ text: `${target.displayName} puede devolver la acción ↓` })
        .setTimestamp();

      if (gif) {
        embed.setImage(`attachment://${gif.filename}`);
      }

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`social:return:${action.endpoint}:${action.returnText}:${sender.id}:${target.id}`)
          .setLabel(`${action.emoji} Devolver`)
          .setStyle(ButtonStyle.Primary),
      );

      await interaction.editReply({
        embeds: [embed],
        components: [row],
        ...(gif ? { files: [gif.attachment] } : {}),
      });
    },
  };
}

export const socialCommands: Command[] = SOCIAL_ACTIONS.map(makeSocialCommand);

// ─── Handler del botón "Devolver" ────────────────────────────────────────────
export async function handleSocialButton(interaction: ButtonInteraction) {
  // customId: social:return:{endpoint}:{returnText}:{originalSenderId}:{originalTargetId}
  const parts = interaction.customId.split(":");
  const endpoint   = parts[2]!;
  const returnText = parts[3]!;
  const senderId   = parts[4]!;
  const targetId   = parts[5]!;

  // Solo la persona tageada originalmente puede pulsar
  if (interaction.user.id !== targetId) {
    await interaction.reply({
      content: "❌ Solo la persona mencionada puede devolver esta acción.",
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply();

  const gif = await fetchGifAttachment(endpoint);

  const embed = new EmbedBuilder()
    .setColor(0x57f287)
    .setDescription(`## ↩️ ${interaction.user.displayName} ${returnText} <@${senderId}>`)
    .setTimestamp();

  if (gif) {
    embed.setImage(`attachment://${gif.filename}`);
  }

  await interaction.editReply({
    embeds: [embed],
    ...(gif ? { files: [gif.attachment] } : {}),
  });
}
