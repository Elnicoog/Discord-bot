import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  Client,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  ChannelType,
  AttachmentBuilder,
  PermissionFlagsBits,
  TextChannel,
} from "discord.js";
import { logger } from "../lib/logger.js";
import { buildTestLiveMessage } from "./tiktok-live-watcher.js";
import { buildTestVideoMessage } from "./tiktok-watcher.js";
import {
  playSlots,
  createDeck,
  handValue,
  formatHand,
  dealerPlay,
  getOutcome,
  outcomeMultiplier,
  outcomeLabel,
  type BlackjackState,
} from "./gambling.js";
import {
  getOrCreateUser,
  addBalance,
  addXPAndMessage,
  addMigajas,
  getLeaderboard,
  canUseJob,
  setJobUsed,
  formatCooldown,
  xpForNextLevel,
} from "./economy.js";
import { startPhasmoGame, isGameActive } from "./phasmo-game.js";
import { getInventory, addItemToInventory, hasItem, isEffectActive, activateTimedItem, consumeItem } from "./shop.js";
import { SHOP_ITEMS, getItem } from "./shop-data.js";
import { MIGAJAS_SHOP_ITEMS, getMigajasItem } from "./migajas-shop-data.js";
import { socialCommands } from "./social-commands.js";
import { musicCommands } from "./music-commands.js";
import {
  getWorldState,
  getWorldMultiplier,
  addChaos,
  investInEconomy,
  getConstructions,
  contributeToBuilding,
  getActiveVote,
  castVote,
  createVote,
  getClimateEmoji,
  getEventInfo,
  BUILDINGS,
} from "./civilization.js";

export interface Command {
  data: SlashCommandBuilder;
  execute: (interaction: ChatInputCommandInteraction, client: Client) => Promise<void>;
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getPPTResult(a: string, b: string): "ganas" | "pierdes" | "empate" {
  if (a === b) return "empate";
  if (
    (a === "piedra" && b === "tijeras") ||
    (a === "papel" && b === "piedra") ||
    (a === "tijeras" && b === "papel")
  )
    return "ganas";
  return "pierdes";
}

export const commands: Command[] = [
  // ───── Utilidades ─────
  {
    data: new SlashCommandBuilder()
      .setName("ping")
      .setDescription("Comprueba si el bot está activo") as SlashCommandBuilder,
    async execute(interaction) {
      const latency = Date.now() - interaction.createdTimestamp;
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle("🏓 ¡Pong!")
            .addFields(
              { name: "Latencia", value: `${latency}ms`, inline: true },
              { name: "API", value: `${interaction.client.ws.ping}ms`, inline: true },
            )
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("hola")
      .setDescription("El bot te saluda con tu nombre") as SlashCommandBuilder,
    async execute(interaction) {
      const username = interaction.user.displayName;
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("👋 ¡Hola!")
            .setDescription(`¡Bienvenido, **${username}**! ¿En qué puedo ayudarte?`)
            .setThumbnail(interaction.user.displayAvatarURL({ size: 64 }))
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("dado")
      .setDescription("Lanza un dado de N caras")
      .addIntegerOption((opt) =>
        opt
          .setName("caras")
          .setDescription("Número de caras (por defecto 6)")
          .setMinValue(2)
          .setMaxValue(1000)
          .setRequired(false),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const caras = interaction.options.getInteger("caras") ?? 6;
      const resultado = randomInt(1, caras);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle("🎲 Lanzamiento de dado")
            .setDescription(`Dado de **${caras}** caras → **${resultado}**`)
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("ayuda")
      .setDescription("Muestra todos los comandos disponibles") as SlashCommandBuilder,
    async execute(interaction) {
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xeb459e)
            .setTitle("📖 Comandos disponibles")
            .addFields(
              { name: "🔧 **Utilidades**", value: "`/ping` `/hola` `/dado` `/ayuda`", inline: false },
              {
                name: "💰 **Economía**",
                value: "`/saldo` — ver tus monedas y nivel\n`/ranking` — top 10 de monedas o mensajes",
                inline: false,
              },
              {
                name: "🛠️ **Trabajos**",
                value:
                  "`/trabajar` (4h) — trabajo fijo: 80–200 🪙\n" +
                  "`/pescar` (1h) — pesca: 30–100 🪙\n" +
                  "`/minar` (2h) — minería: 50–150 🪙\n" +
                  "`/mendigar` (10m) — mendigar: 5–30 🪙\n" +
                  "`/asaltar` (3h) — asalto arriesgado: ±0–200 🪙",
                inline: false,
              },
              {
                name: "👻 **Phasmophobia**",
                value: "`/phasmo` — iniciar minijuego de identificación de fantasmas (cada 5h)",
                inline: false,
              },
              {
                name: "🎰 **Apuestas**",
                value:
                  "`/tragaperras [apuesta]` — máquina tragaperras (mín. 10 🪙)\n" +
                  "`/blackjack [apuesta]` — juega al 21 contra el crupier\n" +
                  "`/duelo @usuario [apuesta]` — reta a otro jugador 1v1",
                inline: false,
              },
              {
                name: "🪨 **Juegos**",
                value:
                  "`/ppt` — piedra papel tijeras contra el bot\n" +
                  "`/ppt @rival` — reta a otro jugador (ambos eligen en secreto)",
                inline: false,
              },
              {
                name: "💞 **Interacciones sociales**",
                value:
                  "`/abrazar` `/besar` `/acariciar` `/mimar`\n" +
                  "`/abofetear` `/punetazo` `/morder` `/cosquillas`\n" +
                  "`/saludar` `/poke` `/palmadita` `/highfive`\n" +
                  "`/bailar` `/reir` `/llorar`\n" +
                  "*Taguea a alguien y la persona puede devolver la acción con el botón* 🔄",
                inline: false,
              },
              {
                name: "🙏 **Súplica & Migajas**",
                value:
                  "`/suplicar [@usuario]` (30m) — gana migajas 🍞\n" +
                  "`/tienda_migajas` — tienda exclusiva de migajas\n" +
                  "`/comprar_migaja [item]` — comprar con migajas",
                inline: false,
              },
              {
                name: "🛒 **Tienda de Monedas**",
                value:
                  "`/tienda` — ver artículos disponibles\n" +
                  "`/comprar [item]` — comprar un artículo\n" +
                  "`/inventario` — ver tus artículos\n" +
                  "`/usar [item]` — activar un artículo\n" +
                  "`/regalar @jugador` — regala un objeto a otro jugador",
                inline: false,
              },
              {
                name: "🌍 **Civilización**",
                value:
                  "`/mundo` — estado del servidor (clima, economía, caos…)\n" +
                  "`/invertir [cantidad]` (6h) — sube la economía global\n" +
                  "`/votar [A/B]` — participa en decisiones de gobierno\n" +
                  "`/construir [edificio]` — contribuye a edificios colectivos",
                inline: false,
              },
              {
                name: "🎵 **Música**",
                value:
                  "`/reproducir [canción o URL]` — reproduce de YouTube o busca por nombre\n" +
                  "*El panel incluye botones para:* ⏸️ pausar · ⏭️ siguiente · ⏹️ parar · 📋 cola\n" +
                  "`/cola` — ver la lista completa de canciones en espera",
                inline: false,
              },
              {
                name: "ℹ️ **Información**",
                value:
                  "`/servidor` — estadísticas del servidor\n" +
                  "`/perfil [@usuario]` — perfil de economía de un jugador",
                inline: false,
              },
            )
            .setFooter({ text: "Ganas XP y monedas por cada mensaje enviado" })
            .setTimestamp(),
        ],
      });
    },
  },

  // ───── Economía ─────
  {
    data: new SlashCommandBuilder()
      .setName("saldo")
      .setDescription("Ver tu balance, nivel y XP")
      .addUserOption((opt) =>
        opt.setName("usuario").setDescription("Ver el saldo de otro usuario").setRequired(false),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const target = interaction.options.getUser("usuario") ?? interaction.user;
      const guildId = interaction.guildId!;
      const user = await getOrCreateUser(target.id, guildId);
      const xpNeeded = xpForNextLevel(user.level);
      const barFilled = Math.round((user.xp / xpNeeded) * 10);
      const bar = "█".repeat(barFilled) + "░".repeat(10 - barFilled);

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle(`💼 Perfil de ${target.displayName}`)
            .setThumbnail(target.displayAvatarURL({ size: 64 }))
            .addFields(
              { name: "💰 Monedas", value: `**${user.balance.toLocaleString()}** 🪙`, inline: true },
              { name: "📊 Nivel", value: `**${user.level}**`, inline: true },
              { name: "💬 Mensajes", value: `**${user.messageCount.toLocaleString()}**`, inline: true },
              {
                name: `✨ XP — ${user.xp}/${xpNeeded}`,
                value: `\`${bar}\``,
                inline: false,
              },
            )
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("ranking")
      .setDescription("Top 10 del servidor")
      .addStringOption((opt) =>
        opt
          .setName("tipo")
          .setDescription("Tipo de ranking")
          .setRequired(true)
          .addChoices(
            { name: "💰 Monedas", value: "balance" },
            { name: "💬 Mensajes", value: "messages" },
          ),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const tipo = interaction.options.getString("tipo", true) as "balance" | "messages";
      const guildId = interaction.guildId!;
      const top = await getLeaderboard(guildId, tipo);

      if (top.length === 0) {
        await interaction.reply("Aún no hay datos de economía en este servidor.");
        return;
      }

      const medals = ["🥇", "🥈", "🥉"];
      const lines = top.map((u, i) => {
        const medal = medals[i] ?? `**${i + 1}.**`;
        const value =
          tipo === "balance"
            ? `${u.balance.toLocaleString()} 🪙`
            : `${u.messageCount.toLocaleString()} 💬`;
        return `${medal} <@${u.userId}> — ${value}`;
      });

      const title = tipo === "balance" ? "💰 Ranking de Riqueza" : "💬 Ranking de Mensajes";

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle(title)
            .setDescription(lines.join("\n"))
            .setFooter({ text: `Servidor: ${interaction.guild?.name}` })
            .setTimestamp(),
        ],
      });
    },
  },

  // ───── Trabajos ─────
  {
    data: new SlashCommandBuilder()
      .setName("trabajar")
      .setDescription("Trabaja para ganar monedas (cooldown: 4 horas)") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastWork", 4 * 3600000);
      if (!canUse) {
        await interaction.reply({
          embeds: [
            new EmbedBuilder().setColor(0xed4245).setDescription(
              `⏳ Aún necesitas descansar. Podrás volver a trabajar en **${formatCooldown(remainingMs)}**.`,
            ),
          ],
          ephemeral: true,
        });
        return;
      }
      const trabajos = [
        "repartiste pizzas", "programaste durante horas", "trabajaste en el almacén",
        "hiciste de guardia nocturno", "pintaste una fachada", "cargaste camiones",
        "atendiste la caja del supermercado", "trabajaste de DJ en un bar",
      ];
      const trabajo = trabajos[randomInt(0, trabajos.length - 1)]!;
      const gananciaBase = randomInt(80, 200);
      const trebolActivo = await isEffectActive(userId, guildId, "trebol");
      const gananciaConTrebol = trebolActivo ? gananciaBase * 2 : gananciaBase;
      const { multiplier: worldMult, reason: worldReason } = await getWorldMultiplier(guildId);
      const ganancia = Math.floor(gananciaConTrebol * worldMult);
      await setJobUsed(userId, guildId, "lastWork");
      await addBalance(userId, guildId, ganancia);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle("💼 ¡Trabajo completado!")
            .setDescription(
              `Hoy **${trabajo}** y ganaste **${ganancia} 🪙**.` +
              (trebolActivo ? "\n🍀 *¡Trébol de la Suerte activo! Ganancias duplicadas.*" : "") +
              (worldMult !== 1 ? `\n🌍 *${worldReason}*` : ""),
            )
            .setFooter({ text: "Próximo turno disponible en 4 horas" })
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("pescar")
      .setDescription("Ve a pescar para ganar monedas (cooldown: 1 hora)") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastFish", 3600000);
      if (!canUse) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏳ El lago aún está tranquilo. Vuelve en **${formatCooldown(remainingMs)}**.`)],
          ephemeral: true,
        });
        return;
      }
      const capturas = [
        { pez: "una trucha enorme", ganancia: randomInt(70, 100) },
        { pez: "un par de sardinas", ganancia: randomInt(30, 50) },
        { pez: "un salmón plateado", ganancia: randomInt(60, 90) },
        { pez: "una bota vieja", ganancia: randomInt(5, 15) },
        { pez: "un pez espada pequeño", ganancia: randomInt(80, 100) },
        { pez: "nada... hoy no pican", ganancia: randomInt(1, 10) },
      ];
      const captura = capturas[randomInt(0, capturas.length - 1)]!;
      const trebolPesca = await isEffectActive(userId, guildId, "trebol");
      const pescaConTrebol = trebolPesca ? captura.ganancia * 2 : captura.ganancia;
      const { multiplier: pescaMult, reason: pescaReason } = await getWorldMultiplier(guildId);
      const gananciaPesca = Math.floor(pescaConTrebol * pescaMult);
      await setJobUsed(userId, guildId, "lastFish");
      await addBalance(userId, guildId, gananciaPesca);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("🎣 ¡Sesión de pesca!")
            .setDescription(
              `Pescaste **${captura.pez}** y lo vendiste por **${gananciaPesca} 🪙**.` +
              (trebolPesca ? "\n🍀 *¡Trébol de la Suerte activo! Ganancias duplicadas.*" : "") +
              (pescaMult !== 1 ? `\n🌍 *${pescaReason}*` : ""),
            )
            .setFooter({ text: "Vuelve en 1 hora" })
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("minar")
      .setDescription("Ve a minar recursos para ganar monedas (cooldown: 2 horas)") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastMine", 2 * 3600000);
      if (!canUse) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏳ Tus picos están rotos. Vuelve en **${formatCooldown(remainingMs)}**.`)],
          ephemeral: true,
        });
        return;
      }
      const minerales = [
        { mineral: "un filón de carbón", ganancia: randomInt(50, 80) },
        { mineral: "fragmentos de hierro", ganancia: randomInt(60, 90) },
        { mineral: "algunas gemas brutas", ganancia: randomInt(100, 150) },
        { mineral: "polvo de roca sin valor", ganancia: randomInt(10, 30) },
        { mineral: "un pepita de oro pequeña", ganancia: randomInt(120, 150) },
      ];
      const mineral = minerales[randomInt(0, minerales.length - 1)]!;
      const trebolMina = await isEffectActive(userId, guildId, "trebol");
      const minaConTrebol = trebolMina ? mineral.ganancia * 2 : mineral.ganancia;
      const { multiplier: minaMult, reason: minaReason } = await getWorldMultiplier(guildId);
      const gananciaMina = Math.floor(minaConTrebol * minaMult);
      await setJobUsed(userId, guildId, "lastMine");
      await addBalance(userId, guildId, gananciaMina);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle("⛏️ ¡Jornada de minería!")
            .setDescription(
              `Extrajiste **${mineral.mineral}** y lo vendiste por **${gananciaMina} 🪙**.` +
              (trebolMina ? "\n🍀 *¡Trébol de la Suerte activo! Ganancias duplicadas.*" : "") +
              (minaMult !== 1 ? `\n🌍 *${minaReason}*` : ""),
            )
            .setFooter({ text: "Vuelve en 2 horas" })
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("mendigar")
      .setDescription("Mendiga monedas (cooldown: 10 minutos)") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastBeg", 10 * 60000);
      if (!canUse) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏳ Deja que la gente te olvide antes de volver a mendigar. Espera **${formatCooldown(remainingMs)}**.`)],
          ephemeral: true,
        });
        return;
      }
      const eventos = [
        { desc: "un señor mayor te dio algo de suelto", ganancia: randomInt(15, 30) },
        { desc: "una señora te tiró una moneda sin mirarte", ganancia: randomInt(5, 15) },
        { desc: "alguien te ignoró pero otro se apiadó", ganancia: randomInt(10, 20) },
        { desc: "una persona te ofreció trabajo en vez de dinero pero te negaste... y te dio algo igual", ganancia: randomInt(5, 12) },
        { desc: "nadie pasó por aquí en un rato", ganancia: randomInt(1, 5) },
      ];
      const evento = eventos[randomInt(0, eventos.length - 1)]!;
      await setJobUsed(userId, guildId, "lastBeg");
      await addBalance(userId, guildId, evento.ganancia);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle("🤲 Mendigando...")
            .setDescription(`${evento.desc}. Conseguiste **${evento.ganancia} 🪙**.`)
            .setFooter({ text: "Vuelve en 10 minutos" })
            .setTimestamp(),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName("asaltar")
      .setDescription("Intenta robar monedas (cooldown: 3 horas, arriesgado)") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastRob", 3 * 3600000);
      if (!canUse) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏳ Estás en busca y captura. Espera **${formatCooldown(remainingMs)}** antes de reintentar.`)],
          ephemeral: true,
        });
        return;
      }
      await setJobUsed(userId, guildId, "lastRob");
      const exito = Math.random() < 0.45;
      if (exito) {
        const ganancia = randomInt(80, 200);
        await addBalance(userId, guildId, ganancia);
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x57f287)
              .setTitle("🦹 ¡Asalto exitoso!")
              .setDescription(`Lograste escabullirte con **${ganancia} 🪙** sin ser atrapado.`)
              .setFooter({ text: "Vuelve en 3 horas" })
              .setTimestamp(),
          ],
        });
      } else {
        const perdida = randomInt(30, 100);
        await addBalance(userId, guildId, -perdida);
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xed4245)
              .setTitle("🚓 ¡Te atraparon!")
              .setDescription(`La policía te pilló y tuviste que pagar **${perdida} 🪙** en multas.`)
              .setFooter({ text: "Vuelve en 3 horas" })
              .setTimestamp(),
          ],
        });
      }
    },
  },

  // ───── Phasmophobia ─────
  {
    data: new SlashCommandBuilder()
      .setName("phasmo")
      .setDescription("Inicia el minijuego de Phasmophobia en este canal") as SlashCommandBuilder,
    async execute(interaction, client) {
      const guildId = interaction.guildId!;

      if (isGameActive(guildId)) {
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xed4245)
              .setDescription("👻 Ya hay una partida de Phasmophobia en curso o programada. ¡La próxima llegará sola en menos de 5 horas!"),
          ],
          ephemeral: true,
        });
        return;
      }

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2d31)
            .setDescription("👻 Invocando la presencia... prepárate para las pistas."),
        ],
      });

      await startPhasmoGame(client, guildId, interaction.channelId);
    },
  },

  // ───── Apuestas ─────
  {
    data: new SlashCommandBuilder()
      .setName("tragaperras")
      .setDescription("Juega a la tragaperras apostando monedas")
      .addIntegerOption((opt) =>
        opt
          .setName("apuesta")
          .setDescription("Cantidad de monedas a apostar")
          .setMinValue(10)
          .setRequired(true),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const bet = interaction.options.getInteger("apuesta", true);
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;

      const user = await getOrCreateUser(userId, guildId);
      if (user.balance < bet) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No tienes suficientes monedas. Tu saldo: **${user.balance} 🪙**`)],
          ephemeral: true,
        });
        return;
      }

      await addBalance(userId, guildId, -bet);
      const result = playSlots();
      const winnings = Math.floor(bet * result.multiplier);
      if (winnings > 0) await addBalance(userId, guildId, winnings);

      let reembolso = 0;
      let seguroActivado = false;
      if (winnings === 0) {
        const tieneSeguro = await hasItem(userId, guildId, "seguro");
        if (tieneSeguro) {
          reembolso = Math.floor(bet * 0.5);
          await addBalance(userId, guildId, reembolso);
          await consumeItem(userId, guildId, "seguro");
          seguroActivado = true;
        }
      }

      const net = winnings + reembolso - bet;
      const netStr = net >= 0 ? `+${net}` : `${net}`;
      const newBalance = user.balance - bet + winnings + reembolso;

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(result.multiplier >= 3 ? 0xfee75c : result.multiplier > 0 ? 0x5865f2 : 0xed4245)
            .setTitle("🎰 Tragaperras")
            .setDescription(
              `> ${result.reels[0]}  ${result.reels[1]}  ${result.reels[2]}\n\n**${result.label}**` +
              (seguroActivado ? `\n🎲 *¡Seguro del Apostador activado! Te devolvieron ${reembolso} 🪙.*` : ""),
            )
            .addFields(
              { name: "Apuesta", value: `${bet} 🪙`, inline: true },
              { name: "Premio", value: `${winnings} 🪙`, inline: true },
              { name: "Neto", value: `${netStr} 🪙`, inline: true },
              { name: "Saldo actual", value: `${newBalance} 🪙`, inline: false },
            )
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("blackjack")
      .setDescription("Juega al blackjack contra el crupier (máximo 21)")
      .addIntegerOption((opt) =>
        opt
          .setName("apuesta")
          .setDescription("Cantidad de monedas a apostar")
          .setMinValue(10)
          .setRequired(true),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const bet = interaction.options.getInteger("apuesta", true);
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;

      const user = await getOrCreateUser(userId, guildId);
      if (user.balance < bet) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No tienes suficientes monedas. Tu saldo: **${user.balance} 🪙**`)],
          ephemeral: true,
        });
        return;
      }

      await addBalance(userId, guildId, -bet);

      const deck = createDeck();
      const state: BlackjackState = {
        playerHand: [deck.pop()!, deck.pop()!],
        dealerHand: [deck.pop()!, deck.pop()!],
        deck,
        bet,
        guildId,
        userId,
      };

      const buildEmbed = (state: BlackjackState, hideDealer = true) =>
        new EmbedBuilder()
          .setColor(0x2b2d31)
          .setTitle("🃏 Blackjack")
          .addFields(
            {
              name: `Tu mano (${handValue(state.playerHand)})`,
              value: formatHand(state.playerHand),
              inline: false,
            },
            {
              name: `Crupier (${hideDealer ? "?" : handValue(state.dealerHand)})`,
              value: formatHand(state.dealerHand, hideDealer),
              inline: false,
            },
            { name: "Apuesta", value: `${bet} 🪙`, inline: true },
          );

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("bj_hit").setLabel("🃏 Pedir carta").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId("bj_stand").setLabel("✋ Plantarse").setStyle(ButtonStyle.Secondary),
      );

      await interaction.reply({
        embeds: [buildEmbed(state)],
        components: [row],
      });
      const reply = await interaction.fetchReply();

      // Revisar blackjack natural inmediato
      if (handValue(state.playerHand) === 21) {
        dealerPlay(state);
        const outcome = getOutcome(state);
        const winnings = Math.floor(bet * outcomeMultiplier(outcome));
        if (winnings > 0) await addBalance(userId, guildId, winnings);
        await interaction.editReply({
          embeds: [buildEmbed(state, false).setDescription(`**${outcomeLabel(outcome)}**\nGanaste **${winnings} 🪙**`)],
          components: [],
        });
        return;
      }

      const collector = reply.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 90_000,
        filter: (i) => i.user.id === userId && (i.customId === "bj_hit" || i.customId === "bj_stand"),
      });

      collector.on("collect", async (btn) => {
        await btn.deferUpdate();

        if (btn.customId === "bj_hit") {
          state.playerHand.push(state.deck.pop()!);
          const pVal = handValue(state.playerHand);

          if (pVal > 21) {
            // Bust
            await interaction.editReply({
              embeds: [buildEmbed(state, false).setDescription(`**💸 ¡Te pasaste de 21! Perdiste ${bet} 🪙**`)],
              components: [],
            });
            collector.stop("bust");
            return;
          }

          if (pVal === 21) {
            // Auto-stand en 21
            dealerPlay(state);
            const outcome = getOutcome(state);
            const winnings = Math.floor(bet * outcomeMultiplier(outcome));
            if (winnings > 0) await addBalance(userId, guildId, winnings);
            await interaction.editReply({
              embeds: [buildEmbed(state, false).setDescription(`**${outcomeLabel(outcome)}**\nGanaste **${winnings} 🪙**`)],
              components: [],
            });
            collector.stop("done");
            return;
          }

          await interaction.editReply({ embeds: [buildEmbed(state)], components: [row] });
        }

        if (btn.customId === "bj_stand") {
          dealerPlay(state);
          const outcome = getOutcome(state);
          const winnings = Math.floor(bet * outcomeMultiplier(outcome));
          if (winnings > 0) await addBalance(userId, guildId, winnings);

          const net = winnings - bet;
          const netStr = net >= 0 ? `+${net}` : `${net}`;

          await interaction.editReply({
            embeds: [
              buildEmbed(state, false)
                .setDescription(`**${outcomeLabel(outcome)}**`)
                .addFields({ name: "Resultado neto", value: `${netStr} 🪙`, inline: true }),
            ],
            components: [],
          });
          collector.stop("done");
        }
      });

      collector.on("end", async (_col, reason) => {
        if (reason === "time") {
          // Tiempo agotado → plantarse automáticamente
          dealerPlay(state);
          const outcome = getOutcome(state);
          const winnings = Math.floor(bet * outcomeMultiplier(outcome));
          if (winnings > 0) await addBalance(userId, guildId, winnings);
          await interaction.editReply({
            embeds: [buildEmbed(state, false).setDescription(`⏱️ Tiempo agotado — se plantó automáticamente.\n**${outcomeLabel(outcome)}**`)],
            components: [],
          });
        }
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("duelo")
      .setDescription("Reta a otro jugador a una apuesta 1v1")
      .addUserOption((opt) =>
        opt.setName("rival").setDescription("El jugador al que retas").setRequired(true),
      )
      .addIntegerOption((opt) =>
        opt.setName("apuesta").setDescription("Monedas a apostar").setMinValue(10).setRequired(true),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const rival = interaction.options.getUser("rival", true);
      const bet = interaction.options.getInteger("apuesta", true);
      const guildId = interaction.guildId!;
      const challengerId = interaction.user.id;

      if (rival.bot) {
        await interaction.reply({ content: "No puedes retar a un bot.", ephemeral: true });
        return;
      }
      if (rival.id === challengerId) {
        await interaction.reply({ content: "No puedes retarte a ti mismo.", ephemeral: true });
        return;
      }

      const challenger = await getOrCreateUser(challengerId, guildId);
      if (challenger.balance < bet) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No tienes suficientes monedas. Tu saldo: **${challenger.balance} 🪙**`)],
          ephemeral: true,
        });
        return;
      }

      const rivalUser = await getOrCreateUser(rival.id, guildId);
      if (rivalUser.balance < bet) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ **${rival.displayName}** no tiene suficientes monedas para esta apuesta.`)],
          ephemeral: true,
        });
        return;
      }

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("duel_accept").setLabel("✅ Aceptar").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("duel_decline").setLabel("❌ Rechazar").setStyle(ButtonStyle.Danger),
      );

      await interaction.reply({
        content: `<@${rival.id}>`,
        embeds: [
          new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle("⚔️ ¡Desafío de apuesta!")
            .setDescription(
              `<@${challengerId}> te reta a un duelo de monedas.\n\n**Apuesta:** ${bet} 🪙\n**Ganador:** se lleva ${bet * 2} 🪙\n\nTienes 60 segundos para responder.`,
            ),
        ],
        components: [row],
      });
      const reply = await interaction.fetchReply();

      const collector = reply.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 60_000,
        filter: (i) => i.user.id === rival.id,
        max: 1,
      });

      collector.on("collect", async (btn) => {
        await btn.deferUpdate();

        if (btn.customId === "duel_decline") {
          await interaction.editReply({
            embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`<@${rival.id}> rechazó el duelo. No se movió ninguna moneda.`)],
            components: [],
          });
          return;
        }

        // Aceptado: deducir de ambos y tirar moneda
        await addBalance(challengerId, guildId, -bet);
        await addBalance(rival.id, guildId, -bet);

        const challengerWins = Math.random() < 0.5;
        const winnerId = challengerWins ? challengerId : rival.id;
        const loserId = challengerWins ? rival.id : challengerId;
        const totalPot = bet * 2;

        await addBalance(winnerId, guildId, totalPot);

        // Comprobar si el perdedor tiene Escudo Místico
        const loserHasEscudo = await hasItem(loserId, guildId, "escudo");
        let escudoActivado = false;
        if (loserHasEscudo) {
          await addBalance(loserId, guildId, bet);
          await consumeItem(loserId, guildId, "escudo");
          escudoActivado = true;
        }

        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x57f287)
              .setTitle("⚔️ ¡Resultado del duelo!")
              .setDescription(
                `🎲 Se lanzó la moneda...\n\n` +
                `🏆 <@${winnerId}> **GANA** y se lleva **${totalPot} 🪙**\n` +
                `💸 <@${loserId}> pierde la apuesta` +
                (escudoActivado ? `\n\n🛡️ *¡Escudo Místico activado! <@${loserId}> recuperó sus **${bet} 🪙**.*` : ""),
              )
              .setTimestamp(),
          ],
          components: [],
        });
      });

      collector.on("end", async (_col, reason) => {
        if (reason === "time") {
          await interaction.editReply({
            embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏱️ <@${rival.id}> no respondió a tiempo. Duelo cancelado.`)],
            components: [],
          });
        }
      });
    },
  },

  // ───── Juegos ─────
  {
    data: new SlashCommandBuilder()
      .setName("ppt")
      .setDescription("Juega piedra, papel o tijeras contra el bot o un rival")
      .addUserOption((opt) =>
        opt
          .setName("rival")
          .setDescription("Usuario a desafiar (sin rival = vs bot)")
          .setRequired(false),
      ) as SlashCommandBuilder,

    async execute(interaction) {
      const rival = interaction.options.getUser("rival");
      const challenger = interaction.user;
      const pptEmoji: Record<string, string> = { piedra: "🪨", papel: "📄", tijeras: "✂️" };

      const pptRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("ppt_piedra").setLabel("🪨 Piedra").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ppt_papel").setLabel("📄 Papel").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ppt_tijeras").setLabel("✂️ Tijeras").setStyle(ButtonStyle.Secondary),
      );

      if (!rival || rival.bot) {
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x5865f2)
              .setTitle("🪨📄✂️ Piedra Papel Tijeras — vs Bot")
              .setDescription("¡Elige tu opción! Tienes 30 segundos."),
          ],
          components: [pptRow],
        });
        const reply = await interaction.fetchReply();

        const col = reply.createMessageComponentCollector({
          componentType: ComponentType.Button,
          time: 30_000,
          filter: (i) => i.user.id === challenger.id && i.customId.startsWith("ppt_"),
          max: 1,
        });

        col.on("collect", async (btn) => {
          await btn.deferUpdate();
          const choices = ["piedra", "papel", "tijeras"] as const;
          const botChoice = choices[randomInt(0, 2)]!;
          const userChoice = btn.customId.replace("ppt_", "") as string;
          const result = getPPTResult(userChoice, botChoice);

          await interaction.editReply({
            embeds: [
              new EmbedBuilder()
                .setColor(result === "ganas" ? 0x57f287 : result === "pierdes" ? 0xed4245 : 0xfee75c)
                .setTitle("🪨📄✂️ Resultado")
                .setDescription(
                  `**Tú:** ${pptEmoji[userChoice]} ${userChoice}\n**Bot:** ${pptEmoji[botChoice]} ${botChoice}\n\n${result === "ganas" ? "🎉 ¡Ganaste!" : result === "pierdes" ? "💀 Perdiste." : "🤝 ¡Empate!"}`,
                ),
            ],
            components: [],
          });
        });

        col.on("end", async (_, reason) => {
          if (reason === "time")
            await interaction.editReply({ content: "⏱️ Tiempo agotado.", components: [] });
        });
        return;
      }

      if (rival.id === challenger.id) {
        await interaction.reply({ content: "❌ No puedes desafiarte a ti mismo.", ephemeral: true });
        return;
      }

      await interaction.reply({
        content: `<@${rival.id}>`,
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("🪨📄✂️ Desafío — Piedra Papel Tijeras")
            .setDescription(
              `<@${challenger.id}> te reta.\n\nAmbos deben elegir abajo. Las elecciones se revelan cuando los dos hayan elegido.\n⏱️ 45 segundos.`,
            ),
        ],
        components: [pptRow],
      });
      const reply = await interaction.fetchReply();
      const picks = new Map<string, string>();

      const col = reply.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 45_000,
        filter: (i) =>
          (i.user.id === challenger.id || i.user.id === rival.id) &&
          i.customId.startsWith("ppt_"),
      });

      col.on("collect", async (btn) => {
        if (picks.has(btn.user.id)) {
          await btn.reply({ content: "Ya elegiste, espera al resultado.", ephemeral: true });
          return;
        }
        const choice = btn.customId.replace("ppt_", "");
        picks.set(btn.user.id, choice);
        await btn.reply({ content: `✅ Elegiste **${pptEmoji[choice]} ${choice}**. Esperando al otro...`, ephemeral: true });
        if (picks.size === 2) col.stop("ambos");
      });

      col.on("end", async (_, reason) => {
        if (picks.size < 2) {
          await interaction.editReply({
            embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("⏱️ Tiempo agotado. No todos eligieron.")],
            components: [],
          });
          return;
        }
        const cChoice = picks.get(challenger.id)!;
        const rChoice = picks.get(rival.id)!;
        const result = getPPTResult(cChoice, rChoice);
        const winner =
          result === "ganas"
            ? `🎉 ¡Ganó **${challenger.username}**!`
            : result === "pierdes"
              ? `🎉 ¡Ganó **${rival.username}**!`
              : "🤝 ¡Empate!";

        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(result === "empate" ? 0xfee75c : 0x57f287)
              .setTitle("🪨📄✂️ Resultado")
              .setDescription(
                `**${challenger.username}:** ${pptEmoji[cChoice]} ${cChoice}\n**${rival.username}:** ${pptEmoji[rChoice]} ${rChoice}\n\n${winner}`,
              ),
          ],
          components: [],
        });
      });
    },
  },

  // ───── Info ─────
  {
    data: new SlashCommandBuilder()
      .setName("servidor")
      .setDescription("Muestra información del servidor") as SlashCommandBuilder,

    async execute(interaction) {
      const guild = interaction.guild!;
      await guild.fetch();
      const owner = await guild.fetchOwner();
      const textChannels = guild.channels.cache.filter((c) => c.type === ChannelType.GuildText).size;
      const voiceChannels = guild.channels.cache.filter((c) => c.type === ChannelType.GuildVoice).size;
      const roles = guild.roles.cache.size - 1;
      const boostLevel = guild.premiumTier;
      const boostCount = guild.premiumSubscriptionCount ?? 0;

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`📊 ${guild.name}`)
        .setThumbnail(guild.iconURL() ?? null)
        .addFields(
          { name: "🆔 ID", value: guild.id, inline: true },
          { name: "👑 Dueño", value: owner.user.username, inline: true },
          { name: "📅 Creado", value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true },
          { name: "👥 Miembros", value: `${guild.memberCount}`, inline: true },
          { name: "💬 Canales de texto", value: `${textChannels}`, inline: true },
          { name: "🔊 Canales de voz", value: `${voiceChannels}`, inline: true },
          { name: "🎭 Roles", value: `${roles}`, inline: true },
          { name: "💎 Boosts", value: `Nivel ${boostLevel} (${boostCount} boosts)`, inline: true },
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    },
  },

  // ───── Actos ─────
  {
    data: new SlashCommandBuilder()
      .setName("suplicar")
      .setDescription("Suplica con toda tu alma y gana migajas 🍞 (cooldown: 30 min)")
      .addUserOption((opt) =>
        opt
          .setName("usuario")
          .setDescription("La persona a quien le suplicas (opcional)")
          .setRequired(false),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const userId = interaction.user.id;
      const guildId = interaction.guildId!;
      const target = interaction.options.getUser("usuario");

      // Cooldown: 5 min con Manto, 30 min por defecto
      const mantoActivo = await isEffectActive(userId, guildId, "mgj_manto");
      const cooldownMs = mantoActivo ? 5 * 60000 : 30 * 60000;
      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastSuplica", cooldownMs);
      if (!canUse) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏳ Aún no puedes suplicar. Espera **${formatCooldown(remainingMs)}**.`)],
          ephemeral: true,
        });
        return;
      }

      // Calcular migajas según items activos
      const [cuenco, amuleto, rosario] = await Promise.all([
        isEffectActive(userId, guildId, "mgj_cuenco"),
        isEffectActive(userId, guildId, "mgj_amuleto"),
        isEffectActive(userId, guildId, "mgj_rosario"),
      ]);

      let migajasBase = rosario ? 10 : 1;
      if (cuenco) migajasBase += 1;
      if (amuleto) migajasBase = migajasBase * 3;

      const mascaraActiva = await isEffectActive(userId, guildId, "mgj_mascara");
      const coinsExtra = mascaraActiva ? randomInt(10, 30) : 0;

      await setJobUsed(userId, guildId, "lastSuplica");
      const totalMigajas = await addMigajas(userId, guildId, migajasBase);
      if (coinsExtra > 0) await addBalance(userId, guildId, coinsExtra);

      // Items activos desc
      const activeItems = [
        rosario && "📿 Rosario x10",
        cuenco && "🥣 Cuenco +1",
        amuleto && "🧿 Amuleto x3",
        mascaraActiva && `🎭 Máscara +${coinsExtra}🪙`,
        mantoActivo && "🌙 Manto (cooldown 5m)",
      ].filter(Boolean).join(" · ");

      // Descargar GIF de súplica como binario
      let gifAttachment: import("discord.js").AttachmentBuilder | null = null;
      let gifFilename = "suplica.gif";
      try {
        const apiRes = await fetch("https://nekos.best/api/v2/cry?amount=1");
        if (apiRes.ok) {
          const data = await apiRes.json() as { results: { url: string }[] };
          const gifUrl = data.results[0]?.url;
          if (gifUrl) {
            const imgRes = await fetch(gifUrl);
            if (imgRes.ok) {
              const buf = Buffer.from(await imgRes.arrayBuffer());
              gifFilename = gifUrl.split("/").pop() ?? "suplica.gif";
              gifAttachment = new AttachmentBuilder(buf, { name: gifFilename });
              logger.info({ bytes: buf.length, gifFilename }, "GIF de súplica descargado");
            }
          }
        }
      } catch (err) {
        logger.warn({ err }, "No se pudo descargar el GIF de súplica");
      }

      const suplicaEmbed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle("🙏 ¡Súplica lanzada!")
        .setDescription(
          (target
            ? `<@${userId}> le suplica de rodillas a <@${target.id}>...\n\n`
            : `<@${userId}> suplica con toda su alma...\n\n`) +
          `🍞 **+${migajasBase} migaja${migajasBase !== 1 ? "s" : ""}** recibida${migajasBase !== 1 ? "s" : ""} *(Total: **${totalMigajas}**)*` +
          (coinsExtra > 0 ? `\n🪙 +${coinsExtra} monedas (Máscara)` : "") +
          (activeItems ? `\n\n*Items: ${activeItems}*` : ""),
        )
        .setFooter({ text: mantoActivo ? "Cooldown: 5 minutos (Manto activo)" : "Cooldown: 30 minutos" })
        .setTimestamp();

      if (gifAttachment) suplicaEmbed.setImage(`attachment://${gifFilename}`);

      await interaction.reply({
        embeds: [suplicaEmbed],
        ...(gifAttachment ? { files: [gifAttachment] } : {}),
      });
    },
  },

  // ───── Hierba Gatuna ─────
  {
    data: new SlashCommandBuilder()
      .setName("regalar")
      .setDescription("Regala tu Hierba Gatuna a otro jugador y recibe un abrazo de anime 🌿")
      .addUserOption((opt) =>
        opt
          .setName("jugador")
          .setDescription("El jugador al que le regalas la Hierba Gatuna")
          .setRequired(true),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const target = interaction.options.getUser("jugador", true);

      if (target.bot) {
        await interaction.reply({ content: "❌ No puedes regalarle hierba a un bot.", ephemeral: true });
        return;
      }
      if (target.id === userId) {
        await interaction.reply({ content: "❌ No puedes abrazarte a ti mismo... bueno, puedes intentarlo.", ephemeral: true });
        return;
      }

      const tieneItem = await hasItem(userId, guildId, "hierba_gatuna");
      if (!tieneItem) {
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xed4245)
              .setDescription("❌ No tienes **🌿 Hierba Gatuna** en tu inventario. Cómprala con `/comprar`."),
          ],
          ephemeral: true,
        });
        return;
      }

      await consumeItem(userId, guildId, "hierba_gatuna");

      // Obtener gif de abrazo de anime desde nekos.best
      let gifUrl = "https://media.tenor.com/images/0dc0ca26a892cc9a1d50a89ca7e22e86/tenor.gif";
      try {
        const res = await fetch("https://nekos.best/api/v2/hug");
        if (res.ok) {
          const data = await res.json() as { results: { url: string }[] };
          gifUrl = data.results[0]?.url ?? gifUrl;
        }
      } catch {
        // usar gif de respaldo
      }

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xff69b4)
            .setTitle("🌿 ¡Hierba Gatuna activada!")
            .setDescription(
              `<@${target.id}> le da un abrazo enorme a <@${userId}> 🫂\n\n*La Hierba Gatuna tiene poderes misteriosos...*`,
            )
            .setImage(gifUrl)
            .setTimestamp(),
        ],
      });
    },
  },

  // ───── Tienda ─────
  {
    data: new SlashCommandBuilder()
      .setName("tienda")
      .setDescription("Muestra los artículos disponibles en la tienda") as SlashCommandBuilder,
    async execute(interaction) {
      const fields = SHOP_ITEMS.map((item) => ({
        name: `${item.emoji} ${item.name} — ${item.price} 🪙`,
        value: item.description + (item.type === "timed" ? ` *(temporal)*` : item.type === "instant" ? ` *(instantáneo)*` : ` *(consumible)*`),
        inline: false,
      }));

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle("🛒 Tienda del Servidor")
            .setDescription("Usa `/comprar [artículo]` para comprar y `/usar [artículo]` para activarlo.")
            .addFields(fields)
            .setFooter({ text: "Los artículos consumibles se usan automáticamente o con /usar" })
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("comprar")
      .setDescription("Compra un artículo de la tienda")
      .addStringOption((opt) =>
        opt
          .setName("articulo")
          .setDescription("Artículo a comprar")
          .setRequired(true)
          .addChoices(
            { name: "🍀 Trébol de la Suerte (1.500 🪙)", value: "trebol" },
            { name: "🛡️ Escudo Místico (1.050 🪙)", value: "escudo" },
            { name: "⚡ Cristal de XP (1.200 🪙)", value: "cristal" },
            { name: "🎲 Seguro del Apostador (900 🪙)", value: "seguro" },
            { name: "🎁 Caja Misteriosa (450 🪙)", value: "caja" },
            { name: "🌿 Hierba Gatuna (10.000 🪙)", value: "hierba_gatuna" },
          ),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const itemId = interaction.options.getString("articulo", true);
      const item = getItem(itemId);
      if (!item) {
        await interaction.reply({ content: "❌ Artículo no encontrado.", ephemeral: true });
        return;
      }

      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const user = await getOrCreateUser(userId, guildId);

      if (user.balance < item.price) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No tienes suficientes monedas. Necesitas **${item.price} 🪙** y tienes **${user.balance} 🪙**.`)],
          ephemeral: true,
        });
        return;
      }

      await addBalance(userId, guildId, -item.price);

      // Artículo instantáneo: caja misteriosa
      if (item.type === "instant" && itemId === "caja") {
        const premio = randomInt(100, 1000);
        await addBalance(userId, guildId, premio);
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xfee75c)
              .setTitle("🎁 ¡Caja Misteriosa!")
              .setDescription(`Abriste la caja y encontraste **${premio} 🪙**. ¡Nada mal!`)
              .setTimestamp(),
          ],
        });
        return;
      }

      await addItemToInventory(userId, guildId, itemId);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle("🛒 ¡Compra exitosa!")
            .setDescription(`Compraste **${item.emoji} ${item.name}** por **${item.price} 🪙**.\nÚsalo con \`/usar ${itemId}\`.`)
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("inventario")
      .setDescription("Muestra tus artículos del inventario") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const inventory = await getInventory(userId, guildId);

      if (inventory.length === 0) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0x5865f2).setDescription("🎒 Tu inventario está vacío. Compra algo con `/tienda`.")],
          ephemeral: true,
        });
        return;
      }

      const lines = inventory.map((entry) => {
        const item = getItem(entry.itemId);
        if (!item) return null;
        const now = new Date();
        let status = `x${entry.quantity}`;
        if (entry.activeUntil && entry.activeUntil > now) {
          const mins = Math.ceil((entry.activeUntil.getTime() - now.getTime()) / 60000);
          status = `✅ Activo (${mins}m restantes)`;
        }
        return { name: `${item.emoji} ${item.name}`, value: status, inline: true };
      }).filter(Boolean) as { name: string; value: string; inline: boolean }[];

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle(`🎒 Inventario de ${interaction.user.username}`)
            .addFields(lines)
            .setFooter({ text: "Usa /usar [artículo] para activar un artículo" })
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("usar")
      .setDescription("Activa un artículo de tu inventario")
      .addStringOption((opt) =>
        opt
          .setName("articulo")
          .setDescription("Artículo a usar")
          .setRequired(true)
          .addChoices(
            { name: "🍀 Trébol de la Suerte", value: "trebol" },
            { name: "🛡️ Escudo Místico", value: "escudo" },
            { name: "⚡ Cristal de XP", value: "cristal" },
            { name: "🎲 Seguro del Apostador", value: "seguro" },
          ),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const itemId = interaction.options.getString("articulo", true);
      const item = getItem(itemId);
      if (!item) {
        await interaction.reply({ content: "❌ Artículo no válido.", ephemeral: true });
        return;
      }

      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const tieneItem = await hasItem(userId, guildId, itemId);

      if (!tieneItem) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No tienes **${item.emoji} ${item.name}** en tu inventario. Cómpralo con \`/comprar\`.`)],
          ephemeral: true,
        });
        return;
      }

      if (item.type === "consumable") {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xfee75c).setDescription(`ℹ️ El **${item.emoji} ${item.name}** se activa automáticamente cuando lo necesitas — no hace falta usarlo manualmente.`)],
          ephemeral: true,
        });
        return;
      }

      if (item.type === "timed" && item.durationMs) {
        const yaActivo = await isEffectActive(userId, guildId, itemId);
        if (yaActivo) {
          await interaction.reply({
            embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⚠️ **${item.emoji} ${item.name}** ya está activo. Espera a que expire antes de usar otro.`)],
            ephemeral: true,
          });
          return;
        }
        await activateTimedItem(userId, guildId, itemId, item.durationMs);
        const mins = item.durationMs / 60000;
        const timeStr = mins >= 60 ? `${mins / 60} hora${mins / 60 !== 1 ? "s" : ""}` : `${mins} minutos`;
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x57f287)
              .setTitle(`${item.emoji} ¡${item.name} activado!`)
              .setDescription(`El efecto durará **${timeStr}**. ¡Aprovéchalo!`)
              .setTimestamp(),
          ],
        });
      }
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("perfil")
      .setDescription("Muestra el perfil de economía de un jugador")
      .addUserOption((opt) =>
        opt
          .setName("usuario")
          .setDescription("Usuario a consultar (por defecto tú)")
          .setRequired(false),
      ) as SlashCommandBuilder,

    async execute(interaction) {
      const target = interaction.options.getUser("usuario") ?? interaction.user;
      const guildId = interaction.guildId!;
      const user = await getOrCreateUser(target.id, guildId);
      const leaderboard = await getLeaderboard(guildId);
      const rank = leaderboard.findIndex((u) => u.userId === target.id) + 1;
      const xpNeeded = xpForNextLevel(user.level);
      const xpBar = Math.floor((user.xp / xpNeeded) * 10);
      const bar = "█".repeat(xpBar) + "░".repeat(10 - xpBar);

      const tieneMigajas = user.migajas > 0;
      const tagMigajas = tieneMigajas ? " 🍞" : "";
      const embed = new EmbedBuilder()
        .setColor(tieneMigajas ? 0xd4a017 : 0x5865f2)
        .setTitle(`👤 Perfil de ${target.username}${tagMigajas}`)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: "🪙 Monedas", value: `**${user.balance.toLocaleString()}**`, inline: true },
          { name: "⭐ Nivel", value: `**${user.level}**`, inline: true },
          { name: "🏆 Ranking", value: rank > 0 ? `**#${rank}**` : "Sin datos", inline: true },
          { name: "📊 XP", value: `${user.xp} / ${xpNeeded}\n\`[${bar}]\``, inline: false },
          { name: "💬 Mensajes enviados", value: `${user.messageCount.toLocaleString()}`, inline: true },
          { name: "📅 Registrado", value: `<t:${Math.floor(new Date(user.createdAt).getTime() / 1000)}:D>`, inline: true },
          ...(tieneMigajas ? [{ name: "🍞 Migajas", value: `**${user.migajas.toLocaleString()}**`, inline: true }] : []),
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    },
  },

  // ───── Tienda de Migajas ─────
  {
    data: new SlashCommandBuilder()
      .setName("tienda_migajas")
      .setDescription("Tienda exclusiva de migajas 🍞 — mejoras para /suplicar") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const user = await getOrCreateUser(userId, guildId);

      const fields = MIGAJAS_SHOP_ITEMS.map((item) => ({
        name: `${item.emoji} ${item.name} — ${item.price} 🍞`,
        value: item.description,
        inline: false,
      }));

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xd4a017)
            .setTitle("🍞 Tienda de Migajas")
            .setDescription(
              `Tu saldo: **${user.migajas} 🍞**\n` +
              `Usa \`/comprar_migaja [artículo]\` para comprar.\n` +
              `*Esta tienda no tiene nada que ver con la economía del servidor.*`,
            )
            .addFields(fields)
            .setFooter({ text: "Gana migajas con /suplicar" })
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("comprar_migaja")
      .setDescription("Compra un artículo de la tienda de migajas 🍞")
      .addStringOption((opt) =>
        opt
          .setName("articulo")
          .setDescription("Artículo a comprar")
          .setRequired(true)
          .addChoices(
            { name: "🥣 Cuenco del Mendigo (15 🍞)", value: "mgj_cuenco" },
            { name: "🌙 Manto Harapiento (30 🍞)", value: "mgj_manto" },
            { name: "🧿 Amuleto de la Limosna (60 🍞)", value: "mgj_amuleto" },
            { name: "🎭 Máscara del Pordiosero (100 🍞)", value: "mgj_mascara" },
            { name: "📿 Rosario Sagrado (200 🍞)", value: "mgj_rosario" },
          ),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const itemId = interaction.options.getString("articulo", true);
      const item = getMigajasItem(itemId);
      if (!item) {
        await interaction.reply({ content: "❌ Artículo no encontrado.", ephemeral: true });
        return;
      }

      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const user = await getOrCreateUser(userId, guildId);

      if (user.migajas < item.price) {
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xed4245)
              .setDescription(`❌ No tienes suficientes migajas. Necesitas **${item.price} 🍞** y tienes **${user.migajas} 🍞**.\nUsa \`/suplicar\` para ganar más.`),
          ],
          ephemeral: true,
        });
        return;
      }

      // Descontar migajas
      await addMigajas(userId, guildId, -item.price);
      await addItemToInventory(userId, guildId, itemId);

      const durMins = item.durationMs / 60000;
      const durStr = durMins >= 60 ? `${durMins / 60}h` : `${durMins}m`;

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xd4a017)
            .setTitle("🍞 ¡Compra exitosa!")
            .setDescription(
              `Compraste **${item.emoji} ${item.name}** por **${item.price} 🍞**.\n` +
              `Úsalo con \`/usar ${itemId}\` para activarlo (dura ${durStr}).`,
            )
            .setTimestamp(),
        ],
      });
    },
  },

  // ───── Simulador de Civilización ─────
  {
    data: new SlashCommandBuilder()
      .setName("mundo")
      .setDescription("🌍 Ver el estado actual de la civilización del servidor") as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      await interaction.deferReply();

      const [state, constructions, activeVote] = await Promise.all([
        getWorldState(guildId),
        getConstructions(guildId),
        getActiveVote(guildId),
      ]);

      const climateEmoji = getClimateEmoji(state.climate);
      const eventInfo = getEventInfo(state.activeEvent);

      const bar = (val: number, max = 100) => {
        const filled = Math.round((val / max) * 10);
        return "█".repeat(filled) + "░".repeat(10 - filled);
      };

      const builtBuildings = constructions.filter((c) => c.isBuilt === 1);
      const inProgress = constructions.filter((c) => c.isBuilt === 0);

      const buildingsText = Object.entries(BUILDINGS).map(([id, b]) => {
        const c = constructions.find((x) => x.buildingId === id);
        if (c?.isBuilt) return `${b.emoji} **${b.name}** ✅ Construido`;
        const prog = c?.progress ?? 0;
        return `${b.emoji} **${b.name}** ${prog}/${b.required} \`${bar(prog, b.required)}\``;
      }).join("\n");

      const voteText = activeVote
        ? `📊 **Voto activo:** ${activeVote.question}\n🅰️ ${activeVote.optionA} (${activeVote.votesA}) | 🅱️ ${activeVote.optionB} (${activeVote.votesB})\nUsa \`/votar A\` o \`/votar B\``
        : "No hay votos activos";

      const embed = new EmbedBuilder()
        .setColor(state.activeEvent === "crisis" ? 0xed4245 : state.activeEvent === "bonanza" ? 0xfee75c : 0x5865f2)
        .setTitle(`🌍 Civilización de ${interaction.guild?.name ?? "este servidor"}`)
        .addFields(
          { name: `${climateEmoji} Clima`, value: state.climate.charAt(0).toUpperCase() + state.climate.slice(1), inline: true },
          { name: `${eventInfo.emoji} Evento`, value: `${eventInfo.name}\n*${eventInfo.desc}*`, inline: false },
          { name: "⚡ Energía", value: `${state.energy}/100\n\`${bar(state.energy)}\``, inline: true },
          { name: "🌸 Prosperidad", value: `${state.prosperity}/100\n\`${bar(state.prosperity)}\``, inline: true },
          { name: "😈 Caos", value: `${state.chaos}/100\n\`${bar(state.chaos)}\``, inline: true },
          { name: "📈 Economía", value: `${state.economyLevel}/100\n\`${bar(state.economyLevel)}\``, inline: true },
          { name: "🏗️ Construcciones", value: buildingsText, inline: false },
          { name: "🗳️ Democracia", value: voteText, inline: false },
        )
        .setFooter({ text: "Cada mensaje genera energía · /robar sube el caos · /invertir sube la economía" })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("invertir")
      .setDescription("📈 Invierte monedas para mejorar la economía del servidor (cooldown: 6h)")
      .addIntegerOption((opt) =>
        opt.setName("cantidad").setDescription("Monedas a invertir (mín. 100)").setMinValue(100).setRequired(true),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const amount = interaction.options.getInteger("cantidad", true);

      const { canUse, remainingMs } = await canUseJob(userId, guildId, "lastInvest", 6 * 3600000);
      if (!canUse) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`⏳ Ya invertiste recientemente. Vuelve en **${formatCooldown(remainingMs)}**.`)],
          ephemeral: true,
        });
        return;
      }

      const user = await getOrCreateUser(userId, guildId);
      if (user.balance < amount) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ No tienes suficientes monedas. Tienes **${user.balance} 🪙**.`)],
          ephemeral: true,
        });
        return;
      }

      await setJobUsed(userId, guildId, "lastInvest");
      await addBalance(userId, guildId, -amount);
      const points = await investInEconomy(guildId, amount);

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle("📈 ¡Inversión realizada!")
            .setDescription(
              `Invertiste **${amount} 🪙** en la economía del servidor.\n` +
              `+**${points}** puntos de economía global.\n\n` +
              `*Si el Banco está construido, tus inversiones rinden más.*`,
            )
            .setFooter({ text: "Usa /mundo para ver el estado económico del servidor" })
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("votar")
      .setDescription("🗳️ Participa en las decisiones de gobierno del servidor")
      .addStringOption((opt) =>
        opt
          .setName("opcion")
          .setDescription("Tu voto (A o B)")
          .setRequired(false)
          .addChoices({ name: "🅰️ Opción A", value: "A" }, { name: "🅱️ Opción B", value: "B" }),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const choice = interaction.options.getString("opcion") as "A" | "B" | null;

      const activeVote = await getActiveVote(guildId);

      if (!activeVote) {
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x5865f2)
              .setTitle("🗳️ Sin votación activa")
              .setDescription(
                "No hay ninguna votación en curso ahora mismo.\n\n" +
                "*Las votaciones se generan automáticamente cuando el servidor enfrenta situaciones extremas:\n" +
                "caos elevado, crisis económica o momentos de prosperidad.*",
              )
              .setTimestamp(),
          ],
        });
        return;
      }

      if (!choice) {
        // Mostrar el voto activo
        const timeLeft = Math.ceil((activeVote.endsAt.getTime() - Date.now()) / 60000);
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xfee75c)
              .setTitle("🗳️ Votación en curso")
              .setDescription(`**${activeVote.question}**`)
              .addFields(
                { name: "🅰️ Opción A", value: `${activeVote.optionA}\n*${activeVote.votesA} votos*`, inline: true },
                { name: "🅱️ Opción B", value: `${activeVote.optionB}\n*${activeVote.votesB} votos*`, inline: true },
              )
              .setFooter({ text: `Cierra en ${timeLeft} min · Usa /votar A o /votar B` })
              .setTimestamp(),
          ],
        });
        return;
      }

      const result = await castVote(userId, activeVote.voteId, choice);

      if ("alreadyVoted" in result && result.alreadyVoted) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription("❌ Ya votaste en esta votación.")],
          ephemeral: true,
        });
        return;
      }

      const label = choice === "A" ? activeVote.optionA : activeVote.optionB;
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle("✅ ¡Voto registrado!")
            .setDescription(`Votaste por la opción **${choice}**: *${label}*\n\nResultados actuales: A=${("totalA" in result ? result.totalA : 0)} · B=${("totalB" in result ? result.totalB : 0)}`)
            .setTimestamp(),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName("construir")
      .setDescription("🏗️ Contribuye a construir edificios colectivos del servidor")
      .addStringOption((opt) =>
        opt
          .setName("edificio")
          .setDescription("Edificio al que contribuir (50 🪙 por aportación)")
          .setRequired(false)
          .addChoices(
            { name: "🏦 Banco (500 prog. necesario)", value: "banco" },
            { name: "🏟️ Arena (300 prog. necesario)", value: "arena" },
            { name: "🏪 Mercado (400 prog. necesario)", value: "mercado" },
          ),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      const guildId = interaction.guildId!;
      const userId = interaction.user.id;
      const buildingId = interaction.options.getString("edificio");

      await interaction.deferReply();

      const constructions = await getConstructions(guildId);

      if (!buildingId) {
        // Mostrar estado de construcciones
        const lines = Object.entries(BUILDINGS).map(([id, b]) => {
          const c = constructions.find((x) => x.buildingId === id);
          if (c?.isBuilt) return `${b.emoji} **${b.name}** ✅ *(${b.bonus})*`;
          const prog = c?.progress ?? 0;
          const bar = "█".repeat(Math.floor((prog / b.required) * 10)) + "░".repeat(10 - Math.floor((prog / b.required) * 10));
          return `${b.emoji} **${b.name}** — ${prog}/${b.required}\n\`${bar}\`\n*Bonus al terminar: ${b.bonus}*`;
        });

        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x5865f2)
              .setTitle("🏗️ Construcciones del Servidor")
              .setDescription(lines.join("\n\n"))
              .setFooter({ text: "Usa /construir [edificio] para contribuir · Cuesta 50 🪙 por aportación (+1 progreso)" })
              .setTimestamp(),
          ],
        });
        return;
      }

      const user = await getOrCreateUser(userId, guildId);
      const cost = 50;

      if (user.balance < cost) {
        await interaction.editReply({
          embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ Necesitas **${cost} 🪙** para contribuir. Tienes **${user.balance} 🪙**.`)],
        });
        return;
      }

      await addBalance(userId, guildId, -cost);
      const result = await contributeToBuilding(guildId, buildingId, 1);

      if (!result) {
        await interaction.editReply({ content: "❌ Edificio no válido." });
        return;
      }

      if ("alreadyBuilt" in result && result.alreadyBuilt) {
        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xfee75c)
              .setDescription(`✅ El **${result.building.emoji} ${result.building.name}** ya está construido. ¡Bonus activo!`),
          ],
        });
        return;
      }

      const prog = result.progress ?? 0;
      const req = result.required ?? 100;
      const bar = "█".repeat(Math.floor((prog / req) * 10)) + "░".repeat(10 - Math.floor((prog / req) * 10));

      if (result.isBuilt) {
        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xfee75c)
              .setTitle(`🎉 ¡${result.building.emoji} ${result.building.name} CONSTRUIDO!`)
              .setDescription(
                `¡El servidor completó la construcción del **${result.building.name}**!\n\n` +
                `🎁 Bonus desbloqueado: *${result.building.bonus}*`,
              )
              .setTimestamp(),
          ],
        });
      } else {
        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x57f287)
              .setTitle(`🏗️ Contribuiste al ${result.building.emoji} ${result.building.name}`)
              .setDescription(
                `Donaste **${cost} 🪙** → Progreso: **${prog}/${req}**\n\`${bar}\`\n\n*Bonus al terminar: ${result.building.bonus}*`,
              )
              .setTimestamp(),
          ],
        });
      }
    },
  },
  // ───── Pruebas de anuncios de TikTok (solo administradores) ─────
  {
    data: new SlashCommandBuilder()
      .setName("probar-anuncio")
      .setDescription("Publica un anuncio de prueba de TikTok en el canal configurado")
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addStringOption((opt) =>
        opt
          .setName("tipo")
          .setDescription("Qué anuncio probar")
          .setRequired(true)
          .addChoices(
            { name: "🔴 Live en vivo", value: "live" },
            { name: "⚫ Live finalizado", value: "ended" },
            { name: "🎬 Video nuevo", value: "video" },
          ),
      ) as SlashCommandBuilder,
    async execute(interaction) {
      if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({
          content: "Este comando es solo para administradores del servidor.",
          ephemeral: true,
        });
        return;
      }

      const tipo = interaction.options.getString("tipo", true) as "live" | "ended" | "video";
      const channel = interaction.guild.channels.cache.get("1438720227260108810");
      const textChannel = channel?.isTextBased() ? (channel as TextChannel) : undefined;

      if (!textChannel) {
        await interaction.reply({
          content: "No encontré el canal de anuncios TikTok configurado (1438720227260108810) en este servidor.",
          ephemeral: true,
        });
        return;
      }

      await textChannel.send(tipo === "video" ? buildTestVideoMessage() : buildTestLiveMessage(tipo));
      await interaction.reply({
        content: `✅ Anuncio de prueba (${tipo}) publicado en <#${textChannel.id}>.`,
        ephemeral: true,
      });
    },
  },
  ...socialCommands,
  ...musicCommands,
];
