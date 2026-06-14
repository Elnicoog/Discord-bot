import {
  Client,
  Message,
  TextChannel,
  Guild,
  EmbedBuilder,
  AllowedMentionsTypes,
} from "discord.js";
import { logger } from "../lib/logger.js";

const ADMIN_USERNAME = "nicolasw1w";

interface DmSession {
  step: "guild" | "channel" | "message";
  guild?: Guild;
  channel?: TextChannel;
}

const sessions = new Map<string, DmSession>();

export async function handleDmMessage(message: Message, client: Client) {
  if (message.author.bot) return;
  if (message.author.username.toLowerCase() !== ADMIN_USERNAME) {
    await message.reply("No tienes permiso para usar esta función.");
    return;
  }

  const userId = message.author.id;
  const content = message.content.trim();

  // Comando para reiniciar sesión
  if (content.toLowerCase() === "reset" || content.toLowerCase() === "inicio") {
    sessions.delete(userId);
  }

  const session = sessions.get(userId);

  // ── Paso 0: sin sesión → mostrar servidores ──
  if (!session) {
    const guilds = [...client.guilds.cache.values()];
    if (guilds.length === 0) {
      await message.reply("El bot no está en ningún servidor.");
      return;
    }

    sessions.set(userId, { step: "guild" });

    const lines = guilds.map((g, i) => `**${i + 1}.** ${g.name} (${g.memberCount} miembros)`);
    await message.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle("📡 Panel de difusión")
          .setDescription(
            "Elige el servidor al que quieres enviar un mensaje.\n\n" +
              lines.join("\n") +
              "\n\nResponde con el número del servidor. Escribe `reset` para volver al inicio.",
          ),
      ],
    });
    return;
  }

  // ── Paso 1: eligiendo servidor ──
  if (session.step === "guild") {
    const guilds = [...client.guilds.cache.values()];
    const index = parseInt(content, 10) - 1;
    if (isNaN(index) || index < 0 || index >= guilds.length) {
      await message.reply(`Número inválido. Elige entre 1 y ${guilds.length}.`);
      return;
    }

    const guild = guilds[index]!;
    session.guild = guild;
    session.step = "channel";

    const textChannels = [...guild.channels.cache.values()].filter(
      (c): c is TextChannel => c.isTextBased() && !c.isThread() && !c.isDMBased(),
    );

    if (textChannels.length === 0) {
      await message.reply("No hay canales de texto disponibles en ese servidor.");
      sessions.delete(userId);
      return;
    }

    const lines = textChannels.map((c, i) => `**${i + 1}.** #${c.name}`);
    await message.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle(`📡 Servidor: ${guild.name}`)
          .setDescription(
            "Elige el canal donde quieres enviar el mensaje:\n\n" +
              lines.join("\n") +
              "\n\nResponde con el número del canal.",
          ),
      ],
    });
    return;
  }

  // ── Paso 2: eligiendo canal ──
  if (session.step === "channel") {
    const guild = session.guild!;
    const textChannels = [...guild.channels.cache.values()].filter(
      (c): c is TextChannel => c.isTextBased() && !c.isThread() && !c.isDMBased(),
    );

    const index = parseInt(content, 10) - 1;
    if (isNaN(index) || index < 0 || index >= textChannels.length) {
      await message.reply(`Número inválido. Elige entre 1 y ${textChannels.length}.`);
      return;
    }

    session.channel = textChannels[index]!;
    session.step = "message";

    await message.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle(`✅ Canal: #${session.channel.name}`)
          .setDescription(
            "Ahora escribe el mensaje que quieres enviar como el bot.\n\n" +
              "Puedes usar:\n" +
              "• `@everyone` para mencionar a todos\n" +
              "• `@here` para los conectados\n" +
              "• `@username` para mencionar a un miembro (por su nombre de usuario)\n\n" +
              "Escribe `reset` para cancelar y volver al inicio.",
          ),
      ],
    });
    return;
  }

  // ── Paso 3: enviando mensaje ──
  if (session.step === "message") {
    const channel = session.channel!;
    const guild = session.guild!;

    // Resolver menciones @username → <@id>
    let finalMessage = content;

    const mentionRegex = /@([^\s@#:]+)/g;
    const matches = [...content.matchAll(mentionRegex)];

    for (const match of matches) {
      const name = match[1]!.toLowerCase();
      if (name === "everyone" || name === "here") continue;

      const member = guild.members.cache.find(
        (m) =>
          m.user.username.toLowerCase() === name ||
          m.displayName.toLowerCase() === name,
      );
      if (member) {
        finalMessage = finalMessage.replace(match[0], `<@${member.id}>`);
      }
    }

    try {
      await (channel as TextChannel).send({
        content: finalMessage,
        allowedMentions: {
          parse: [
            AllowedMentionsTypes.Everyone,
            AllowedMentionsTypes.User,
            AllowedMentionsTypes.Role,
          ],
        },
      });

      await message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setDescription(
              `✅ Mensaje enviado a **#${channel.name}** en **${guild.name}**.\n\nEscribe otro mensaje para enviarlo al mismo canal, o escribe \`reset\` para elegir otro canal.`,
            ),
        ],
      });

      logger.info(
        { channel: channel.name, guild: guild.name },
        "Mensaje de admin enviado por DM",
      );
    } catch (err) {
      logger.error({ err }, "Error al enviar mensaje de admin");
      await message.reply("❌ No pude enviar el mensaje. ¿Tengo permisos en ese canal?");
      sessions.delete(userId);
    }
  }
}
