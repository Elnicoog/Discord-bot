import { Router } from "express";
import { TextChannel } from "discord.js";
import { botClient } from "../bot/index";
import { startPhasmoGame, isGameActive } from "../bot/phasmo-game";

const router = Router();

router.get("/admin/channels", async (_req, res) => {
  if (!botClient) { res.status(503).json({ error: "Bot no listo" }); return; }
  const result: Record<string, string[]> = {};
  for (const [, guild] of botClient.guilds.cache) {
    result[guild.name] = guild.channels.cache
      .filter((c) => c.isTextBased())
      .map((c) => c.name);
  }
  res.json(result);
});

router.post("/admin/phasmo", async (req, res) => {
  const { channelName } = req.body as { channelName?: string };

  if (!botClient) {
    res.status(503).json({ error: "Bot no está listo todavía" });
    return;
  }

  for (const [, guild] of botClient.guilds.cache) {
    const channel = guild.channels.cache.find(
      (c) => c.name === (channelName ?? "chat") && c.isTextBased(),
    ) as TextChannel | undefined;

    if (!channel) continue;

    if (isGameActive(guild.id)) {
      res.json({ ok: false, message: "Ya hay una partida activa en este servidor" });
      return;
    }

    await startPhasmoGame(botClient, guild.id, channel.id);
    res.json({ ok: true, guild: guild.name, channel: channel.name });
    return;
  }

  res.status(404).json({ error: `Canal "${channelName ?? "chat"}" no encontrado en ningún servidor` });
});

export default router;
