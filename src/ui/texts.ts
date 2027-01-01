/** Name of each material and one line about it. Index 0 is unused. Only small letters: see lettering.ts. */
export const MATERIALS: { name: string; line: string }[] = [
  { name: '', line: '' },
  { name: 'water', line: 'where everything begins' },
  { name: 'honey', line: 'slow, heavy and sticky' },
  { name: 'liquid metal', line: 'when made, pulls the nearest metal closer' },
  { name: 'jade', line: 'cool, smooth and firm' },
  { name: 'pearl', line: 'soft shine and a high bounce' },
  { name: 'ink', line: 'drinks the water and honey around it' },
  { name: 'opal', line: 'a thousand colours locked inside' },
  { name: 'lava', line: 'melts the smaller blobs around it' },
  { name: 'storm', line: 'its lightning lifts two blobs one step up' },
  { name: 'aurora', line: 'the whole night sky in one drop' },
];

export const SCREEN = { discovered: 'new material', goOn: 'tap to go on', pick: 'tap one to learn more', locked: 'make it once to unlock it', volume: 'volume' };
/** Words during play. */
export const PLAY = { keep: 'tap the blob on top to keep it for later', cleared: 'the chain clears small blobs', record: 'new best', start: 'tap to start', wake: 'tap for sound' };
export const chainOf = (many: number): string => `chain ${many}`;
export const ENDING = { record: 'new best', chain: 'longest chain', again: 'tap to play again' };
export const missing = (merges: number, name: string): string => (merges === 1 ? `one merge away from ${name}` : `${merges} merges away from ${name}`);
