/** The loading screen lives in index.html, so it shows before the game has arrived. */
const loader = document.getElementById('loader');
const drop = loader?.querySelector<HTMLElement>('.drop');

/** 0 to 1. The drop grows with it. */
export function loading(done: number): void { drop?.style.setProperty('--grown', String(0.3 + 0.35 * done)); }

/** Move the drop to where the real one waits, and fade into it. */
export async function handOver(x: number, y: number, size: number): Promise<void> {
  if (!loader || !drop) return;
  loader.classList.add('ready');
  drop.style.setProperty('--grown', String(size / drop.offsetWidth));
  drop.style.left = `${x}px`;
  drop.style.top = `${y}px`;
  await new Promise((done) => setTimeout(done, 380));
  loader.classList.add('gone');
  setTimeout(removeLoader, 450);
}

/** Fade out without the falling drop. */
export function fadeLoader(): void {
  loader?.classList.add('gone');
  setTimeout(removeLoader, 450);
}

export function removeLoader(): void { loader?.remove(); }
