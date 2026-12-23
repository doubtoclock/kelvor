/** What the opening screen and the preloader tell each other. */
let finish = () => {};
export const opening = {
  /** The 3D engine has arrived. */
  engine: false,
  /** The playable board has been drawn at least once. */
  drawn: false,
  /** Resolves when the preloader has pulled back, or at once if it never ran. */
  done: new Promise<void>((r) => (finish = r)),
  finish: () => finish(),
};
