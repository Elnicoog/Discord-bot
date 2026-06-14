export interface MigajasShopItem {
  id: string;
  name: string;
  emoji: string;
  description: string;
  price: number;
  type: "timed";
  durationMs: number;
}

export const MIGAJAS_SHOP_ITEMS: MigajasShopItem[] = [
  {
    id: "mgj_cuenco",
    name: "Cuenco del Mendigo",
    emoji: "🥣",
    description: "Ganas **+1 migaja extra** en cada /suplicar durante 24h",
    price: 15,
    type: "timed",
    durationMs: 24 * 60 * 60 * 1000,
  },
  {
    id: "mgj_manto",
    name: "Manto Harapiento",
    emoji: "🌙",
    description: "Reduce el cooldown de /suplicar a **5 minutos** durante 2h",
    price: 30,
    type: "timed",
    durationMs: 2 * 60 * 60 * 1000,
  },
  {
    id: "mgj_amuleto",
    name: "Amuleto de la Limosna",
    emoji: "🧿",
    description: "**Triplica** las migajas de /suplicar durante 1h",
    price: 60,
    type: "timed",
    durationMs: 60 * 60 * 1000,
  },
  {
    id: "mgj_mascara",
    name: "Máscara del Pordiosero",
    emoji: "🎭",
    description: "Al suplicar también recibes **10–30 🪙** durante 4h",
    price: 100,
    type: "timed",
    durationMs: 4 * 60 * 60 * 1000,
  },
  {
    id: "mgj_rosario",
    name: "Rosario Sagrado",
    emoji: "📿",
    description: "Cada /suplicar da **10 migajas** durante 30 minutos",
    price: 200,
    type: "timed",
    durationMs: 30 * 60 * 1000,
  },
];

export function getMigajasItem(id: string): MigajasShopItem | undefined {
  return MIGAJAS_SHOP_ITEMS.find((i) => i.id === id);
}
