import {
  Client,
  GatewayIntentBits,
  Events,
  ChatInputCommandInteraction,
  Partials,
} from "discord.js";
import { commands } from "./commands.js";
import { registerCommands } from "./register-commands.js";
import { addXPAndMessage } from "./economy.js";
import { handleDmMessage } from "./dm-admin.js";
import { startTiktokWatcher } from "./tiktok-watcher.js";
import { startTiktokLiveWatcher } from "./tiktok-live-watcher.js";
import { startPhasmoGame, isGameActive } from "./phasmo-game.js";
import { addWorldEnergy, tickWorldState } from "./civilization.js";
import { handleSocialButton } from "./social-commands.js";
import { handleMusicAutocomplete, handleMusicButton } from "./music-commands.js";
import { logger } from "../lib/logger.js";

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export let botClient: Client | null = null;

export async function startBot() {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) {
    throw new Error("DISCORD_BOT_TOKEN no está configurado");
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.DirectMessages,
    ],
    partials: [Partials.Channel, Partials.Message], // Necesario para DMs
  });

  const commandMap = new Map(commands.map((cmd) => [cmd.data.name, cmd]));

  client.once(Events.ClientReady, async (readyClient) => {
    botClient = client;
    logger.info({ tag: readyClient.user.tag }, "Bot de Discord conectado y listo");
    await registerCommands(readyClient.user.id, token, readyClient);
    startTiktokWatcher(client);
    startTiktokLiveWatcher(client);

    // Tick del simulador de civilización cada 30 minutos
    setInterval(() => {
      for (const guild of client.guilds.cache.values()) {
        tickWorldState(guild.id).catch((err) =>
          logger.error({ err, guild: guild.name }, "Error en tick de civilización"),
        );
      }
    }, 30 * 60 * 1000);

    // Auto-iniciar phasmo en el canal de chat de cada servidor
    for (const guild of readyClient.guilds.cache.values()) {
      if (isGameActive(guild.id)) continue;
      const chatChannel = guild.channels.cache.find(
        (c) => c.isTextBased() && c.name.includes("chat"),
      );
      if (chatChannel) {
        logger.info({ guild: guild.name, channel: chatChannel.name }, "Auto-iniciando phasmo en canal de chat");
        startPhasmoGame(client, guild.id, chatChannel.id).catch((err) =>
          logger.error({ err }, "Error al auto-iniciar phasmo"),
        );
      } else {
        logger.warn({ guild: guild.name }, "No se encontró canal de chat para phasmo");
      }
    }
  });

  // ── Listener de mensajes ──
  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot) return;

    // Mensajes en DM → panel de admin para nicolasw1w
    if (!message.guildId) {
      await handleDmMessage(message, client).catch((err) =>
        logger.error({ err }, "Error en panel DM"),
      );
      return;
    }

    // Mensajes en servidor → XP + monedas + energía mundial
    const xpGain = randomInt(15, 25);
    const coinsGain = randomInt(1, 5);

    try {
      const [result] = await Promise.all([
        addXPAndMessage(message.author.id, message.guildId, xpGain, coinsGain),
        addWorldEnergy(message.guildId, 1).catch(() => {}),
      ]);

      if (result.leveledUp) {
        await message.channel
          .send(
            `🎉 <@${message.author.id}> ¡Subiste al nivel **${result.newLevel}**! Sigue chateando para ganar más XP y monedas.`,
          )
          .catch(() => {});
      }
    } catch (err) {
      logger.error({ err, userId: message.author.id }, "Error al procesar XP de mensaje");
    }
  });

  // ── Listener de interacciones (slash commands + botones) ──
  client.on(Events.InteractionCreate, async (interaction) => {
    // ── Botones ──
    if (interaction.isButton()) {
      if (interaction.customId.startsWith("social:return:")) {
        await handleSocialButton(interaction).catch((err) =>
          logger.error({ err }, "Error en botón social"),
        );
      } else if (interaction.customId.startsWith("music:")) {
        await handleMusicButton(interaction).catch((err) =>
          logger.error({ err }, "Error en botón de música"),
        );
      }
      return;
    }

    // ── Autocomplete (búsqueda YouTube para /reproducir) ──
    if (interaction.isAutocomplete()) {
      if (interaction.commandName === "reproducir") {
        const focused = interaction.options.getFocused();
        const choices = await handleMusicAutocomplete(focused).catch(() => []);
        await interaction.respond(choices).catch(() => {});
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const cmd = commandMap.get(interaction.commandName);
    if (!cmd) {
      logger.warn({ command: interaction.commandName }, "Comando desconocido");
      return;
    }

    try {
      logger.info(
        {
          command: interaction.commandName,
          user: interaction.user.tag,
          guild: interaction.guildId,
        },
        "Ejecutando comando",
      );
      await cmd.execute(interaction as ChatInputCommandInteraction, client);
    } catch (err) {
      logger.error({ err, command: interaction.commandName }, "Error al ejecutar comando");
      const msg = { content: "Ocurrió un error al ejecutar ese comando.", ephemeral: true };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(msg);
      } else {
        await interaction.reply(msg);
      }
    }
  });

  client.on(Events.Error, (err) => {
    logger.error({ err }, "Error en el cliente de Discord");
  });

  await client.login(token);
}
