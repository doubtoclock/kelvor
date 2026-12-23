import { body, type Body, type Kind } from "./physics";

/**
 * The shot told in the Process section. It was found by simulation: the striker cuts
 * the queen into the far left pocket, touches nothing else first and does not follow it in.
 */
const LAYOUT: [Kind, number, number][] = [
  ["queen", 367, 199],
  ["white", 91, 136], ["white", 683, 282], ["black", 664, 402],
  ["black", 478, 160], ["black", 719, 130], ["white", 632, 222],
  ["white", 483, 294], ["white", 108, 267], ["black", 60, 500],
  ["black", 458, 415], ["black", 555, 471], ["white", 345, 418],
  ["white", 331, 289], ["white", 704, 254], ["black", 81, 229],
  ["black", 255, 316], ["black", 256, 53], ["white", 17, 82],
];
export const SHOT = { x: 404, vx: -18, vy: -1500, contact: [399.5, 215.7] as const, pocket: [23, 23] as const };

export function queenShot(): Body[] {
  const s = body("striker", SHOT.x, 622.6);
  s.vx = SHOT.vx;
  s.vy = SHOT.vy;
  return [...LAYOUT.map(([k, x, y]) => body(k, x, y)), s];
}
