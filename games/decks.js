import "./cards-data.js";

// Online decks come from the shared card library (games/cards-data.js), so new cards appear everywhere.
const { bank } = globalThis.GAME_NIGHT_CARDS;
export const decks = bank;
