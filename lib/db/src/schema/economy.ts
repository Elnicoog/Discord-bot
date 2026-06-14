import { pgTable, text, integer, serial, timestamp, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const economyTable = pgTable(
  "economy",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    guildId: text("guild_id").notNull(),
    balance: integer("balance").notNull().default(0),
    xp: integer("xp").notNull().default(0),
    level: integer("level").notNull().default(1),
    messageCount: integer("message_count").notNull().default(0),
    lastWork: timestamp("last_work"),
    lastFish: timestamp("last_fish"),
    lastMine: timestamp("last_mine"),
    lastBeg: timestamp("last_beg"),
    lastRob: timestamp("last_rob"),
    lastSuplica: timestamp("last_suplica"),
    lastSteal: timestamp("last_steal"),
    lastInvest: timestamp("last_invest"),
    migajas: integer("migajas").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("economy_user_guild").on(t.userId, t.guildId)],
);

export const phasmoGamesTable = pgTable("phasmo_games", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  channelId: text("channel_id").notNull(),
  ghostType: text("ghost_type").notNull(),
  clueSet: integer("clue_set").notNull().default(0),
  isActive: integer("is_active").notNull().default(1),
  winnerId: text("winner_id"),
  reward: integer("reward"),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
});

export const phasmoGuessesTable = pgTable("phasmo_guesses", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull(),
  userId: text("user_id").notNull(),
  guessedGhost: text("guessed_ghost").notNull(),
  isCorrect: integer("is_correct").notNull().default(0),
  guessedAt: timestamp("guessed_at").defaultNow().notNull(),
});

export const botSettingsTable = pgTable("bot_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const userInventoryTable = pgTable(
  "user_inventory",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    guildId: text("guild_id").notNull(),
    itemId: text("item_id").notNull(),
    quantity: integer("quantity").notNull().default(1),
    activeUntil: timestamp("active_until"),
  },
  (t) => [unique("inventory_user_guild_item").on(t.userId, t.guildId, t.itemId)],
);

export const worldStateTable = pgTable("world_state", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull().unique(),
  energy: integer("energy").notNull().default(50),
  prosperity: integer("prosperity").notNull().default(50),
  chaos: integer("chaos").notNull().default(10),
  economyLevel: integer("economy_level").notNull().default(50),
  climate: text("climate").notNull().default("soleado"),
  activeEvent: text("active_event"),
  eventEndsAt: timestamp("event_ends_at"),
  messagesSinceUpdate: integer("messages_since_update").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const constructionsTable = pgTable(
  "constructions",
  {
    id: serial("id").primaryKey(),
    guildId: text("guild_id").notNull(),
    buildingId: text("building_id").notNull(),
    progress: integer("progress").notNull().default(0),
    isBuilt: integer("is_built").notNull().default(0),
    builtAt: timestamp("built_at"),
  },
  (t) => [unique("construction_guild_building").on(t.guildId, t.buildingId)],
);

export const worldVotesTable = pgTable("world_votes", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  voteId: text("vote_id").notNull().unique(),
  question: text("question").notNull(),
  optionA: text("option_a").notNull(),
  optionB: text("option_b").notNull(),
  effectA: text("effect_a").notNull(),
  effectB: text("effect_b").notNull(),
  votesA: integer("votes_a").notNull().default(0),
  votesB: integer("votes_b").notNull().default(0),
  endsAt: timestamp("ends_at").notNull(),
  result: text("result"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const userWorldVotesTable = pgTable(
  "user_world_votes",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    voteId: text("vote_id").notNull(),
    choice: text("choice").notNull(),
  },
  (t) => [unique("user_world_vote_unique").on(t.userId, t.voteId)],
);

export const insertEconomySchema = createInsertSchema(economyTable).omit({ id: true });
export type Economy = typeof economyTable.$inferSelect;
export type InsertEconomy = z.infer<typeof insertEconomySchema>;

export const insertPhasmoGameSchema = createInsertSchema(phasmoGamesTable).omit({ id: true });
export type PhasmoGame = typeof phasmoGamesTable.$inferSelect;

export const insertPhasmoGuessSchema = createInsertSchema(phasmoGuessesTable).omit({ id: true });
export type PhasmoGuess = typeof phasmoGuessesTable.$inferSelect;

export type WorldState = typeof worldStateTable.$inferSelect;
export type Construction = typeof constructionsTable.$inferSelect;
export type WorldVote = typeof worldVotesTable.$inferSelect;
