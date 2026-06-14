import { db } from "@workspace/db";
import { userInventoryTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

export interface InventoryEntry {
  itemId: string;
  quantity: number;
  activeUntil: Date | null;
}

export async function getInventory(
  userId: string,
  guildId: string,
): Promise<InventoryEntry[]> {
  const rows = await db
    .select()
    .from(userInventoryTable)
    .where(
      and(
        eq(userInventoryTable.userId, userId),
        eq(userInventoryTable.guildId, guildId),
      ),
    );
  return rows
    .filter((r) => r.quantity > 0)
    .map((r) => ({ itemId: r.itemId, quantity: r.quantity, activeUntil: r.activeUntil }));
}

export async function addItemToInventory(
  userId: string,
  guildId: string,
  itemId: string,
  quantity = 1,
): Promise<void> {
  const existing = await db
    .select()
    .from(userInventoryTable)
    .where(
      and(
        eq(userInventoryTable.userId, userId),
        eq(userInventoryTable.guildId, guildId),
        eq(userInventoryTable.itemId, itemId),
      ),
    )
    .limit(1);

  if (existing[0]) {
    await db
      .update(userInventoryTable)
      .set({ quantity: existing[0].quantity + quantity })
      .where(eq(userInventoryTable.id, existing[0].id));
  } else {
    await db
      .insert(userInventoryTable)
      .values({ userId, guildId, itemId, quantity });
  }
}

export async function hasItem(
  userId: string,
  guildId: string,
  itemId: string,
): Promise<boolean> {
  const row = await db
    .select()
    .from(userInventoryTable)
    .where(
      and(
        eq(userInventoryTable.userId, userId),
        eq(userInventoryTable.guildId, guildId),
        eq(userInventoryTable.itemId, itemId),
      ),
    )
    .limit(1);
  return (row[0]?.quantity ?? 0) > 0;
}

export async function isEffectActive(
  userId: string,
  guildId: string,
  itemId: string,
): Promise<boolean> {
  const row = await db
    .select()
    .from(userInventoryTable)
    .where(
      and(
        eq(userInventoryTable.userId, userId),
        eq(userInventoryTable.guildId, guildId),
        eq(userInventoryTable.itemId, itemId),
      ),
    )
    .limit(1);
  if (!row[0] || row[0].quantity <= 0) return false;
  if (!row[0].activeUntil) return false;
  return row[0].activeUntil > new Date();
}

export async function activateTimedItem(
  userId: string,
  guildId: string,
  itemId: string,
  durationMs: number,
): Promise<void> {
  const row = await db
    .select()
    .from(userInventoryTable)
    .where(
      and(
        eq(userInventoryTable.userId, userId),
        eq(userInventoryTable.guildId, guildId),
        eq(userInventoryTable.itemId, itemId),
      ),
    )
    .limit(1);

  if (!row[0] || row[0].quantity <= 0) return;

  const activeUntil = new Date(Date.now() + durationMs);
  await db
    .update(userInventoryTable)
    .set({ quantity: row[0].quantity - 1, activeUntil })
    .where(eq(userInventoryTable.id, row[0].id));
}

export async function consumeItem(
  userId: string,
  guildId: string,
  itemId: string,
): Promise<boolean> {
  const row = await db
    .select()
    .from(userInventoryTable)
    .where(
      and(
        eq(userInventoryTable.userId, userId),
        eq(userInventoryTable.guildId, guildId),
        eq(userInventoryTable.itemId, itemId),
      ),
    )
    .limit(1);

  if (!row[0] || row[0].quantity <= 0) return false;

  await db
    .update(userInventoryTable)
    .set({ quantity: row[0].quantity - 1 })
    .where(eq(userInventoryTable.id, row[0].id));

  return true;
}
