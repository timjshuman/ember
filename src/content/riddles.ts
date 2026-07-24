// Riddle Master content — a small bank of easy multiple-choice riddles. One is
// picked at random when the player agrees to be tested. Solving it pays coins;
// a wrong guess costs a little current HP (see the store's `answerRiddle`).

export interface Riddle {
  id: string;
  prompt: string;
  /** answer options shown as buttons (also selectable with number keys) */
  choices: string[];
  /** index into `choices` of the correct answer */
  answer: number;
}

export const RIDDLES: Riddle[] = [
  {
    id: "candle",
    prompt:
      "The more you take, the more you leave behind. What am I?",
    choices: ["Footsteps", "Coins", "Shadows"],
    answer: 0,
  },
  {
    id: "keyboard",
    prompt: "What has keys but opens no locks?",
    choices: ["A dungeon", "A piano", "A treasure chest"],
    answer: 1,
  },
  {
    id: "candflame",
    prompt:
      "I am tall when I am young, and short when I am old. What am I?",
    choices: ["A tree", "A candle", "A mountain"],
    answer: 1,
  },
  {
    id: "echo",
    prompt:
      "I speak without a mouth and hear without ears. What am I?",
    choices: ["A ghost", "An echo", "The wind"],
    answer: 1,
  },
  {
    id: "map",
    prompt:
      "I have cities but no houses, forests but no trees, and rivers but no water. What am I?",
    choices: ["A dream", "A map", "A painting"],
    answer: 1,
  },
  {
    id: "needle",
    prompt: "What has an eye but cannot see?",
    choices: ["A needle", "A potato", "A storm"],
    answer: 0,
  },
  {
    id: "fire",
    prompt:
      "I am not alive, but I grow; I don't have lungs, but I need air. What am I?",
    choices: ["A river", "Fire", "A crystal"],
    answer: 1,
  },
  {
    id: "clock",
    prompt: "What has hands but cannot clap?",
    choices: ["A statue", "A clock", "A tree"],
    answer: 1,
  },
  {
    id: "coin",
    prompt: "What has a head and a tail but no body?",
    choices: ["A snake", "A coin", "A comet"],
    answer: 1,
  },
  {
    id: "darkness",
    prompt:
      "The more of me there is, the less you see. What am I?",
    choices: ["Fog", "Darkness", "Water"],
    answer: 1,
  },
  {
    id: "towel",
    prompt: "The wetter I get, the more I dry. What am I?",
    choices: ["A sponge", "A towel", "A river"],
    answer: 1,
  },
  {
    id: "sponge",
    prompt: "What has holes all over but still holds water?",
    choices: ["A net", "A sponge", "A basket"],
    answer: 1,
  },
  {
    id: "footsteps",
    prompt: "What goes up but never comes down?",
    choices: ["A kite", "Your age", "The moon"],
    answer: 1,
  },
  {
    id: "book",
    prompt:
      "I have a spine and many pages, but I am not alive. What am I?",
    choices: ["A book", "A snake", "A tree"],
    answer: 0,
  },
  {
    id: "stamp",
    prompt: "What travels the world while stuck in one corner?",
    choices: ["A spider", "A stamp", "A clock"],
    answer: 1,
  },
  {
    id: "bottle",
    prompt: "What has a neck but no head?",
    choices: ["A bottle", "A dragon", "A door"],
    answer: 0,
  },
  {
    id: "comb",
    prompt: "What has teeth but cannot bite?",
    choices: ["A saw", "A comb", "A wolf"],
    answer: 1,
  },
  {
    id: "shoe",
    prompt: "What has a tongue but never speaks?",
    choices: ["A bell", "A shoe", "A frog"],
    answer: 1,
  },
  {
    id: "river",
    prompt: "What runs but never walks, and has a bed but never sleeps?",
    choices: ["A river", "A horse", "A shadow"],
    answer: 0,
  },
  {
    id: "future",
    prompt: "What is always coming but never arrives?",
    choices: ["The dawn", "Tomorrow", "The tide"],
    answer: 1,
  },
];

/** Pick a random riddle from the bank, skipping any already used this run. Once
 * the whole bank has been seen, it falls back to the full set (repeats allowed). */
export function randomRiddle(usedIds: readonly string[] = []): Riddle {
  const pool = RIDDLES.filter((r) => !usedIds.includes(r.id));
  const from = pool.length > 0 ? pool : RIDDLES;
  return from[Math.floor(Math.random() * from.length)];
}
