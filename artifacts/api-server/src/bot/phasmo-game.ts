import {
  Client,
  TextChannel,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  ButtonInteraction,
} from "discord.js";
import { db } from "@workspace/db";
import { phasmoGamesTable, phasmoGuessesTable } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { addBalance } from "./economy.js";
import { GHOST_OPTIONS, GHOST_DATA, type GhostName } from "./phasmo-data.js";
import { logger } from "../lib/logger.js";

const GAME_INTERVAL_MS = 5 * 60 * 60 * 1000; // 5 horas
const ANSWER_TIMEOUT_MS = 30 * 60 * 1000; // 30 min para responder

const activeTimers = new Map<string, NodeJS.Timeout>();

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function startPhasmoGame(
  client: Client,
  guildId: string,
  channelId: string,
): Promise<void> {
  const ghostName = GHOST_OPTIONS[
    randomInt(0, GHOST_OPTIONS.length - 1)
  ] as GhostName;

  const ghostEntry = GHOST_DATA.find((g) => g.name === ghostName)!;
  const clueSetIndex = randomInt(0, ghostEntry.clues.length - 1);
  const clues = ghostEntry.clues[clueSetIndex]!;
  const reward = randomInt(150, 250);

  const [game] = await db
    .insert(phasmoGamesTable)
    .values({
      guildId,
      channelId,
      ghostType: ghostName,
      clueSet: clueSetIndex,
      isActive: 1,
      reward,
    })
    .returning();

  if (!game) return;

  const channel = client.channels.cache.get(channelId) as TextChannel | undefined;
  if (!channel) {
    logger.warn({ channelId }, "Canal de phasmophobia no encontrado");
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x2b2d31)
    .setTitle("👻 ¡Aparición detectada! — Phasmophobia")
    .setDescription(
      "Se ha registrado una nueva presencia paranormal. Analiza las siguientes pistas con cuidado y determina el tipo de entidad. **Solo tienes una oportunidad.**\n\u200b",
    )
    .addFields(
      { name: "📋 Pista #1", value: `*${clues[0]}*`, inline: false },
      { name: "📋 Pista #2", value: `*${clues[1]}*`, inline: false },
      { name: "📋 Pista #3", value: `*${clues[2]}*`, inline: false },
      {
        name: "\u200b",
        value: `**Premio:** hasta **${reward}** monedas\n**Tiempo:** 30 minutos`,
        inline: false,
      },
    )
    .setFooter({ text: `Partida #${game.id} • Selecciona un fantasma abajo` })
    .setTimestamp();

  const buttons = GHOST_OPTIONS.map((ghost) =>
    new ButtonBuilder()
      .setCustomId(`phasmo_${game.id}_${ghost}`)
      .setLabel(ghost)
      .setStyle(ButtonStyle.Secondary),
  );

  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        ...buttons.slice(i, i + 5),
      ),
    );
  }

  const message = await channel.send({ embeds: [embed], components: rows });

  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: ANSWER_TIMEOUT_MS,
    filter: (i) => i.customId.startsWith(`phasmo_${game.id}_`),
  });

  const guessedUsers = new Set<string>();

  collector.on("collect", async (interaction: ButtonInteraction) => {
    const userId = interaction.user.id;

    if (guessedUsers.has(userId)) {
      await interaction.reply({
        content: "Ya has intentado adivinar en esta partida. ¡Solo se permite un intento!",
        ephemeral: true,
      });
      return;
    }

    guessedUsers.add(userId);
    const guessedGhost = interaction.customId.split("_").slice(2).join("_");
    const isCorrect = guessedGhost === ghostName ? 1 : 0;

    await db.insert(phasmoGuessesTable).values({
      gameId: game.id,
      userId,
      guessedGhost,
      isCorrect,
    });

    if (isCorrect) {
      const actualReward = randomInt(Math.floor(reward * 0.7), reward);
      await addBalance(userId, guildId, actualReward);

      await db
        .update(phasmoGamesTable)
        .set({
          isActive: 0,
          winnerId: userId,
          reward: actualReward,
          endedAt: new Date(),
        })
        .where(eq(phasmoGamesTable.id, game.id));

      const winEmbed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle("🎉 ¡Fantasma identificado!")
        .setDescription(
          `<@${userId}> ha identificado correctamente la entidad como **${ghostName}** y gana **${actualReward} monedas**.`,
        )
        .setTimestamp();

      await message.edit({ embeds: [embed, winEmbed], components: [] });
      collector.stop("winner");

      scheduleNextGame(client, guildId, channelId);
    } else {
      await interaction.reply({
        content: `❌ Incorrecto. **${guessedGhost}** no es la entidad presente. Sigue intentando si tienes otros intentos... oh, espera, no los tienes.`,
        ephemeral: true,
      });
    }
  });

  collector.on("end", async (_collected, reason) => {
    if (reason === "winner") return;

    await db
      .update(phasmoGamesTable)
      .set({ isActive: 0, endedAt: new Date() })
      .where(eq(phasmoGamesTable.id, game.id));

    const timeoutEmbed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle("⏱️ Tiempo agotado")
      .setDescription(
        `Nadie identificó la entidad a tiempo. Era un **${ghostName}**.\n\nPróxima aparición en **5 horas**.`,
      )
      .setTimestamp();

    await message
      .edit({ embeds: [embed, timeoutEmbed], components: [] })
      .catch(() => {});

    scheduleNextGame(client, guildId, channelId);
  });
}

function scheduleNextGame(
  client: Client,
  guildId: string,
  channelId: string,
): void {
  const existing = activeTimers.get(guildId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    activeTimers.delete(guildId);
    startPhasmoGame(client, guildId, channelId).catch((err) =>
      logger.error({ err }, "Error al iniciar partida automática de phasmophobia"),
    );
  }, GAME_INTERVAL_MS);

  activeTimers.set(guildId, timer);
  logger.info({ guildId, channelId }, "Próxima partida de phasmophobia programada en 5h");
}

export function isGameActive(guildId: string): boolean {
  return activeTimers.has(guildId);
}
