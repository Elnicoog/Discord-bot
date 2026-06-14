export interface ShopItem {
  id: string;
  name: string;
  emoji: string;
  description: string;
  price: number;
  type: "timed" | "consumable" | "instant" | "gift";
  durationMs?: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: "trebol",
    name: "Trébol de la Suerte",
    emoji: "🍀",
    description: "Duplica las monedas que ganas al trabajar, pescar y minar durante **1 hora**",
    price: 1500,
    type: "timed",
    durationMs: 60 * 60 * 1000,
  },
  {
    id: "escudo",
    name: "Escudo Místico",
    emoji: "🛡️",
    description: "Absorbe la próxima derrota en un **duelo** — no pierdes monedas esa vez",
    price: 1050,
    type: "consumable",
  },
  {
    id: "cristal",
    name: "Cristal de XP",
    emoji: "⚡",
    description: "Duplica el XP que ganas por mensajes durante **2 horas**",
    price: 1200,
    type: "timed",
    durationMs: 2 * 60 * 60 * 1000,
  },
  {
    id: "seguro",
    name: "Seguro del Apostador",
    emoji: "🎲",
    description: "Si pierdes en las **tragaperras**, te devuelve el 50% de tu apuesta una vez",
    price: 900,
    type: "consumable",
  },
  {
    id: "caja",
    name: "Caja Misteriosa",
    emoji: "🎁",
    description: "Ábrela al instante para recibir entre **100 y 1000 🪙** de forma aleatoria",
    price: 450,
    type: "instant",
  },
  {
    id: "hierba_gatuna",
    name: "Hierba Gatuna",
    emoji: "🌿",
    description: "Objeto misterioso. Dáselo a alguien y llévate una sorpresa 👀",
    price: 10000,
    type: "gift",
  },
];

export function getItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}
