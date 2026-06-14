import { db } from "@workspace/db";
import { economyTable } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import type { Economy } from "@workspace/db/schema";
import { isEffectActive } from "./shop.js";

export function xpForNextLevel(level: number): number {
  return level * 100;
}

export async function getOrCreateUser(
  userId: string,
  guildId: string,
): Promise<Economy> {
  const existing = await db
    .select()
    .from(economyTable)
    .where(
      and(eq(economyTable.userId, userId), eq(economyTable.guildId, guildId)),
    )
    .limit(1);

  if (existing[0]) return existing[0];

  const inserted = await db
    .insert(economyTable)
    .values({ userId, guildId })
    .returning();

  return inserted[0]!;
}

export async function addBalance(
  userId: string,
  guildId: string,
  amount: number,
): Promise<Economy> {
  const user = await getOrCreateUser(userId, guildId);
  const newBalance = Math.max(0, user.balance + amount);
  const updated = await db
    .update(economyTable)
    .set({ balance: newBalance })
    .where(
      and(eq(economyTable.userId, userId), eq(economyTable.guildId, guildId)),
    )
    .returning();
  return updated[0]!;
}

export interface LevelUpResult {
  leveledUp: boolean;
  newLevel: number;
}

export async function addXPAndMessage(
  userId: string,
  guildId: string,
  xpGain: number,
  coinsGain: number,
): Promise<LevelUpResult> {
  const user = await getOrCreateUser(userId, guildId);
  const xpBoost = await isEffectActive(userId, guildId, "cristal");
  const effectiveXp = xpBoost ? xpGain * 2 : xpGain;
  let newXp = user.xp + effectiveXp;
  let newLevel = user.level;
  let leveledUp = false;

  while (newXp >= xpForNextLevel(newLevel)) {
    newXp -= xpForNextLevel(newLevel);
    newLevel++;
    leveledUp = true;
  }

  await db
    .update(economyTable)
    .set({
      xp: newXp,
      level: newLevel,
      messageCount: user.messageCount + 1,
      balance: user.balance + coinsGain,
    })
    .where(
      and(eq(economyTable.userId, userId), eq(economyTable.guildId, guildId)),
    );

  return { leveledUp, newLevel };
}

export async function getLeaderboard(
  guildId: string,
  type: "balance" | "messages" = "balance",
  limit = 10,
): Promise<Economy[]> {
  const orderCol =
    type === "balance" ? economyTable.balance : economyTable.messageCount;
  return db
    .select()
    .from(economyTable)
    .where(eq(economyTable.guildId, guildId))
    .orderBy(desc(orderCol))
    .limit(limit);
}

type JobKey = "lastWork" | "lastFish" | "lastMine" | "lastBeg" | "lastRob" | "lastSuplica" | "lastSteal" | "lastInvest";

export async function canUseJob(
  userId: string,
  guildId: string,
  jobKey: JobKey,
  cooldownMs: number,
): Promise<{ canUse: boolean; remainingMs: number }> {
  const user = await getOrCreateUser(userId, guildId);
  const lastUsed = user[jobKey];
  if (!lastUsed) return { canUse: true, remainingMs: 0 };
  const remaining = cooldownMs - (Date.now() - lastUsed.getTime());
  if (remaining <= 0) return { canUse: true, remainingMs: 0 };
  return { canUse: false, remainingMs: remaining };
}

export async function setJobUsed(
  userId: string,
  guildId: string,
  jobKey: JobKey,
): Promise<void> {
  await db
    .update(economyTable)
    .set({ [jobKey]: new Date() })
    .where(
      and(eq(economyTable.userId, userId), eq(economyTable.guildId, guildId)),
    );
}

export async function addMigajas(
  userId: string,
  guildId: string,
  amount: number,
): Promise<number> {
  const user = await getOrCreateUser(userId, guildId);
  const newMigajas = Math.max(0, user.migajas + amount);
  await db
    .update(economyTable)
    .set({ migajas: newMigajas })
    .where(and(eq(economyTable.userId, userId), eq(economyTable.guildId, guildId)));
  return newMigajas;
}

export function formatCooldown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 && h === 0) parts.push(`${s}s`);
  return parts.join(" ") || "0s";
}
