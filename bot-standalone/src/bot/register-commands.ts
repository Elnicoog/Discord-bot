import { REST, Routes, Client } from "discord.js";
import { commands } from "./commands.js";
import { logger } from "../lib/logger.js";

export async function registerCommands(
  clientId: string,
  token: string,
  client: Client,
) {
  const rest = new REST({ version: "10" }).setToken(token);
  const commandsData = commands.map((cmd) => cmd.data.toJSON());
  const guilds = [...client.guilds.cache.values()];

  // Limpiar comandos globales (quedan vacíos para evitar duplicados)
  await rest
    .put(Routes.applicationCommands(clientId), { body: [] })
    .catch(() => {});

  // Registrar comandos POR SERVIDOR para propagación inmediata
  logger.info(
    { count: commandsData.length, guilds: guilds.length },
    "Registrando comandos en cada servidor",
  );

  await Promise.all(
    guilds.map((guild) =>
      rest
        .put(Routes.applicationGuildCommands(clientId, guild.id), {
          body: commandsData,
        })
        .then(() =>
          logger.info({ guild: guild.name }, "Comandos registrados en servidor"),
        )
        .catch((err) =>
          logger.warn({ err, guild: guild.name }, "Error al registrar comandos en servidor"),
        ),
    ),
  );

  logger.info(
    { commands: commandsData.map((c) => `/${c.name}`) },
    "Registro de comandos completado",
  );
}
