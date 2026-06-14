// ── Slot machine ──

const SLOT_SYMBOLS = ["🍒", "🍊", "🍇", "🔔", "💎", "7️⃣"] as const;

// Pesos: los más comunes primero
const WEIGHTS = [35, 25, 20, 12, 5, 3];

function weightedRandom(): string {
  const total = WEIGHTS.reduce((a, b) => a + b, 0);
  let rand = Math.random() * total;
  for (let i = 0; i < WEIGHTS.length; i++) {
    rand -= WEIGHTS[i]!;
    if (rand <= 0) return SLOT_SYMBOLS[i]!;
  }
  return SLOT_SYMBOLS[0]!;
}

export interface SlotsResult {
  reels: [string, string, string];
  multiplier: number;
  label: string;
}

export function playSlots(): SlotsResult {
  const reels: [string, string, string] = [
    weightedRandom(),
    weightedRandom(),
    weightedRandom(),
  ];
  const [a, b, c] = reels;

  if (a === b && b === c) {
    if (a === "7️⃣") return { reels, multiplier: 10, label: "🎰 ¡JACKPOT MÁXIMO!" };
    if (a === "💎") return { reels, multiplier: 8, label: "💎 ¡Tres diamantes!" };
    if (a === "🔔") return { reels, multiplier: 5, label: "🔔 ¡Triple campana!" };
    return { reels, multiplier: 3, label: "🎉 ¡Triple símbolo!" };
  }
  if (a === b || b === c || a === c) {
    return { reels, multiplier: 0.5, label: "😐 Par — recuperas la mitad" };
  }
  return { reels, multiplier: 0, label: "❌ Sin suerte" };
}

// ── Blackjack ──

type Suit = "♠" | "♥" | "♦" | "♣";
type Rank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

export interface Card {
  rank: Rank;
  suit: Suit;
}

function cardValue(card: Card): number {
  if (["J", "Q", "K"].includes(card.rank)) return 10;
  if (card.rank === "A") return 11;
  return parseInt(card.rank, 10);
}

export function handValue(hand: Card[]): number {
  let total = hand.reduce((sum, c) => sum + cardValue(c), 0);
  let aces = hand.filter((c) => c.rank === "A").length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

export function formatHand(hand: Card[], hideSecond = false): string {
  return hand
    .map((c, i) => (hideSecond && i === 1 ? "🂠" : `${c.rank}${c.suit}`))
    .join("  ");
}

export function createDeck(): Card[] {
  const suits: Suit[] = ["♠", "♥", "♦", "♣"];
  const ranks: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      deck.push({ rank, suit });
    }
  }
  // Shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}

export interface BlackjackState {
  playerHand: Card[];
  dealerHand: Card[];
  deck: Card[];
  bet: number;
  guildId: string;
  userId: string;
}

export function dealerPlay(state: BlackjackState): BlackjackState {
  while (handValue(state.dealerHand) < 17) {
    state.dealerHand.push(state.deck.pop()!);
  }
  return state;
}

export type BlackjackOutcome = "player_bust" | "dealer_bust" | "player_wins" | "dealer_wins" | "push" | "blackjack";

export function getOutcome(state: BlackjackState): BlackjackOutcome {
  const pVal = handValue(state.playerHand);
  const dVal = handValue(state.dealerHand);

  if (pVal > 21) return "player_bust";
  if (pVal === 21 && state.playerHand.length === 2) return "blackjack";
  if (dVal > 21) return "dealer_bust";
  if (pVal > dVal) return "player_wins";
  if (dVal > pVal) return "dealer_wins";
  return "push";
}

export function outcomeMultiplier(outcome: BlackjackOutcome): number {
  switch (outcome) {
    case "blackjack": return 2.5;
    case "player_wins":
    case "dealer_bust": return 2;
    case "push": return 1;
    default: return 0;
  }
}

export function outcomeLabel(outcome: BlackjackOutcome): string {
  switch (outcome) {
    case "blackjack": return "🃏 ¡BLACKJACK! Ganas x2.5";
    case "player_wins": return "🎉 ¡Ganaste!";
    case "dealer_bust": return "💥 ¡El crupier se pasó de 21!";
    case "push": return "🤝 Empate — te devolvemos la apuesta";
    case "player_bust": return "💸 ¡Te pasaste de 21! Perdiste";
    case "dealer_wins": return "😔 El crupier gana";
  }
}
