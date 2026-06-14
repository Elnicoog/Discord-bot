import { db } from "@workspace/db";
import {
  worldStateTable,
  constructionsTable,
  worldVotesTable,
  userWorldVotesTable,
} from "@workspace/db/schema";
import { eq, and, isNull } from "drizzle-orm";

export const BUILDINGS: Record<string, { name: string; required: number; emoji: string; bonus: string }> = {
  banco:   { name: "Banco",   required: 500, emoji: "🏦", bonus: "+10% ganancias en inversiones" },
  arena:   { name: "Arena",   required: 300, emoji: "🏟️", bonus: "Activa eventos de torneos" },
  mercado: { name: "Mercado", required: 400, emoji: "🏪", bonus: "+5% en todos los trabajos" },
};

const CLIMATE_OPTIONS = ["soleado", "nublado", "lluvia", "tormenta"] as const;
export type Climate = (typeof CLIMATE_OPTIONS)[number];

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function getWorldState(guildId: string) {
  const existing = await db
    .select()
    .from(worldStateTable)
    .where(eq(worldStateTable.guildId, guildId))
    .limit(1);
  if (existing[0]) return existing[0];
  const inserted = await db.insert(worldStateTable).values({ guildId }).returning();
  return inserted[0]!;
}

export async function tickWorldState(guildId: string) {
  const state = await getWorldState(guildId);
  const now = new Date();

  let { energy, prosperity, chaos, economyLevel, activeEvent, eventEndsAt, climate } = state;

  // Expire events
  if (activeEvent && eventEndsAt && eventEndsAt < now) {
    activeEvent = null;
    eventEndsAt = null;
  }

  // Natural decay / growth every tick (called ~every 30 min)
  energy      = Math.max(0, Math.min(100, energy      - randomInt(1, 3)));
  chaos       = Math.max(0, Math.min(100, chaos       - randomInt(0, 2)));
  economyLevel= Math.max(0, Math.min(100, economyLevel- randomInt(0, 1)));

  // Prosperity follows energy + economy
  if (energy > 60 && economyLevel > 60) prosperity = Math.min(100, prosperity + 1);
  else if (energy < 30 || economyLevel < 30) prosperity = Math.max(0, prosperity - 1);

  // Random climate change (10% chance per tick)
  if (Math.random() < 0.10) {
    climate = CLIMATE_OPTIONS[randomInt(0, CLIMATE_OPTIONS.length - 1)]!;
  }

  // Trigger new events if none active
  if (!activeEvent) {
    if (chaos > 70) {
      activeEvent = "apagon";
      eventEndsAt = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    } else if (economyLevel < 20) {
      activeEvent = "crisis";
      eventEndsAt = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    } else if (prosperity > 80 && chaos < 30) {
      activeEvent = "bonanza";
      eventEndsAt = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    } else if (prosperity > 65 && chaos < 25 && Math.random() < 0.3) {
      activeEvent = "festival";
      eventEndsAt = new Date(now.getTime() + 60 * 60 * 1000);
    }
  }

  // Resolve expired vote
  const activeVote = await getActiveVote(guildId);
  if (!activeVote) {
    // Auto-create a vote when conditions are extreme
    if (chaos > 55 && Math.random() < 0.4) {
      await createVote(
        guildId,
        "El caos aumenta en el servidor…",
        "Toque de queda (reduce caos -20, economía -5)",
        "Dejar fluir (nada cambia por ahora)",
        "chaos:-20,economy:-5",
        "noop",
      );
    } else if (economyLevel < 30 && Math.random() < 0.4) {
      await createVote(
        guildId,
        "La economía está en crisis…",
        "Plan de rescate (economía +15, todos aportan -20 monedas)",
        "Austeridad (economía +5, sin coste)",
        "economy:+15,tax:20",
        "economy:+5",
      );
    } else if (prosperity > 70 && Math.random() < 0.3) {
      await createVote(
        guildId,
        "¡El servidor prospera! ¿Qué construimos?",
        "Impulsar el Banco (progreso banco +50)",
        "Impulsar la Arena (progreso arena +50)",
        "build:banco:50",
        "build:arena:50",
      );
    }
  }

  await db
    .update(worldStateTable)
    .set({ energy, prosperity, chaos, economyLevel, climate, activeEvent, eventEndsAt, updatedAt: now })
    .where(eq(worldStateTable.guildId, guildId));
}

export async function addWorldEnergy(guildId: string, amount: number) {
  const state = await getWorldState(guildId);
  const newMessages = state.messagesSinceUpdate + 1;
  const newEnergy = Math.min(100, state.energy + amount);
  await db
    .update(worldStateTable)
    .set({ energy: newEnergy, messagesSinceUpdate: newMessages })
    .where(eq(worldStateTable.guildId, guildId));
  return newMessages;
}

export async function getWorldMultiplier(guildId: string): Promise<{ multiplier: number; reason: string }> {
  const state = await getWorldState(guildId);
  let multiplier = 1.0;
  const reasons: string[] = [];

  if (state.activeEvent === "bonanza")  { multiplier *= 1.4; reasons.push("🌟 Bonanza +40%"); }
  if (state.activeEvent === "crisis")   { multiplier *= 0.7; reasons.push("📉 Crisis -30%"); }
  if (state.activeEvent === "apagon")   { multiplier *= 0.8; reasons.push("🔌 Apagón -20%"); }
  if (state.activeEvent === "festival") { multiplier *= 1.2; reasons.push("🎉 Festival +20%"); }

  if (state.economyLevel > 70)          { multiplier *= 1.2; reasons.push("📈 Economía fuerte +20%"); }
  else if (state.economyLevel < 30)     { multiplier *= 0.85; reasons.push("📉 Economía débil -15%"); }

  if (state.climate === "lluvia")       { multiplier *= 0.95; reasons.push("🌧️ Lluvia -5%"); }
  if (state.climate === "tormenta")     { multiplier *= 0.9; reasons.push("⛈️ Tormenta -10%"); }

  // Mercado bonus if built
  const mercado = await db.select().from(constructionsTable)
    .where(and(eq(constructionsTable.guildId, guildId), eq(constructionsTable.buildingId, "mercado")))
    .limit(1);
  if (mercado[0]?.isBuilt) { multiplier *= 1.05; reasons.push("🏪 Mercado +5%"); }

  return { multiplier, reason: reasons.join(", ") || "Normal" };
}

export async function addChaos(guildId: string, amount: number) {
  const state = await getWorldState(guildId);
  await db
    .update(worldStateTable)
    .set({ chaos: Math.min(100, state.chaos + amount) })
    .where(eq(worldStateTable.guildId, guildId));
}

export async function investInEconomy(guildId: string, coins: number) {
  const state = await getWorldState(guildId);
  const points = Math.min(5, Math.max(1, Math.floor(coins / 100)));
  const prosperityGain = points >= 3 ? 1 : 0;

  // Banco bonus if built
  const banco = await db.select().from(constructionsTable)
    .where(and(eq(constructionsTable.guildId, guildId), eq(constructionsTable.buildingId, "banco")))
    .limit(1);
  const bonusPoints = banco[0]?.isBuilt ? Math.ceil(points * 1.1) : points;

  await db
    .update(worldStateTable)
    .set({
      economyLevel: Math.min(100, state.economyLevel + bonusPoints),
      prosperity: Math.min(100, state.prosperity + prosperityGain),
    })
    .where(eq(worldStateTable.guildId, guildId));

  return bonusPoints;
}

export async function getConstructions(guildId: string) {
  return db.select().from(constructionsTable).where(eq(constructionsTable.guildId, guildId));
}

export async function contributeToBuilding(guildId: string, buildingId: string, progressAmount: number) {
  const building = BUILDINGS[buildingId];
  if (!building) return null;

  const existing = await db
    .select()
    .from(constructionsTable)
    .where(and(eq(constructionsTable.guildId, guildId), eq(constructionsTable.buildingId, buildingId)))
    .limit(1);

  if (existing[0]?.isBuilt) return { alreadyBuilt: true, building, progress: existing[0].progress };

  const currentProgress = existing[0]?.progress ?? 0;
  const newProgress = currentProgress + progressAmount;
  const isBuilt = newProgress >= building.required ? 1 : 0;

  if (existing[0]) {
    await db
      .update(constructionsTable)
      .set({ progress: newProgress, isBuilt, builtAt: isBuilt ? new Date() : null })
      .where(eq(constructionsTable.id, existing[0].id));
  } else {
    await db.insert(constructionsTable).values({
      guildId,
      buildingId,
      progress: newProgress,
      isBuilt,
      builtAt: isBuilt ? new Date() : null,
    });
  }

  return { alreadyBuilt: false, building, progress: newProgress, isBuilt: isBuilt === 1, required: building.required };
}

export async function getActiveVote(guildId: string) {
  const votes = await db
    .select()
    .from(worldVotesTable)
    .where(and(eq(worldVotesTable.guildId, guildId), isNull(worldVotesTable.result)));
  return votes.find((v) => v.endsAt > new Date()) ?? null;
}

export async function createVote(
  guildId: string,
  question: string,
  optionA: string,
  optionB: string,
  effectA: string,
  effectB: string,
) {
  const voteId = `vote_${guildId}_${Date.now()}`;
  const endsAt = new Date(Date.now() + 60 * 60 * 1000);
  await db.insert(worldVotesTable).values({ guildId, voteId, question, optionA, optionB, effectA, effectB, endsAt });
  return voteId;
}

export async function castVote(userId: string, voteId: string, choice: "A" | "B") {
  const existing = await db
    .select()
    .from(userWorldVotesTable)
    .where(and(eq(userWorldVotesTable.userId, userId), eq(userWorldVotesTable.voteId, voteId)))
    .limit(1);
  if (existing[0]) return { alreadyVoted: true };

  await db.insert(userWorldVotesTable).values({ userId, voteId, choice });

  const vote = await db
    .select()
    .from(worldVotesTable)
    .where(eq(worldVotesTable.voteId, voteId))
    .limit(1);
  if (!vote[0]) return { error: true };

  if (choice === "A") {
    await db.update(worldVotesTable).set({ votesA: vote[0].votesA + 1 }).where(eq(worldVotesTable.voteId, voteId));
  } else {
    await db.update(worldVotesTable).set({ votesB: vote[0].votesB + 1 }).where(eq(worldVotesTable.voteId, voteId));
  }

  return { success: true, totalA: choice === "A" ? vote[0].votesA + 1 : vote[0].votesA, totalB: choice === "B" ? vote[0].votesB + 1 : vote[0].votesB };
}

export async function resolveVote(guildId: string, voteId: string) {
  const vote = await db
    .select()
    .from(worldVotesTable)
    .where(eq(worldVotesTable.voteId, voteId))
    .limit(1);
  if (!vote[0]) return null;

  const winner = vote[0].votesA >= vote[0].votesB ? "A" : "B";
  const effect = winner === "A" ? vote[0].effectA : vote[0].effectB;

  await db.update(worldVotesTable).set({ result: winner }).where(eq(worldVotesTable.voteId, voteId));

  // Apply effect
  await applyVoteEffect(guildId, effect);

  return { winner, effect, vote: vote[0] };
}

async function applyVoteEffect(guildId: string, effect: string) {
  if (effect === "noop") return;
  const state = await getWorldState(guildId);
  const updates: Partial<typeof state> = {};

  const parts = effect.split(",");
  for (const part of parts) {
    const [key, val] = part.split(":");
    if (!key || !val) continue;
    if (key === "chaos") updates.chaos = Math.max(0, Math.min(100, state.chaos + parseInt(val)));
    if (key === "economy") updates.economyLevel = Math.max(0, Math.min(100, state.economyLevel + parseInt(val)));
    if (key === "prosperity") updates.prosperity = Math.max(0, Math.min(100, state.prosperity + parseInt(val)));
    if (key === "build") {
      const [buildingId, amount] = val.split("_");
      if (buildingId && amount) await contributeToBuilding(guildId, buildingId, parseInt(amount));
    }
  }

  if (Object.keys(updates).length > 0) {
    await db.update(worldStateTable).set(updates).where(eq(worldStateTable.guildId, guildId));
  }
}

export function getClimateEmoji(climate: string): string {
  const map: Record<string, string> = {
    soleado: "☀️",
    nublado: "☁️",
    lluvia:  "🌧️",
    tormenta:"⛈️",
  };
  return map[climate] ?? "🌍";
}

export function getEventInfo(event: string | null): { emoji: string; name: string; desc: string } {
  if (!event) return { emoji: "✅", name: "Sin eventos", desc: "El mundo está en calma" };
  const map: Record<string, { emoji: string; name: string; desc: string }> = {
    crisis:   { emoji: "📉", name: "Crisis Económica", desc: "-30% en recompensas de trabajo" },
    bonanza:  { emoji: "🌟", name: "Bonanza", desc: "+40% en todas las recompensas" },
    apagon:   { emoji: "🔌", name: "Apagón", desc: "-20% en recompensas + caos elevado" },
    festival: { emoji: "🎉", name: "Festival del Servidor", desc: "+20% en todo + XP extra" },
  };
  return map[event] ?? { emoji: "❓", name: event, desc: "" };
}
