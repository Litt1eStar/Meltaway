/** Our own rounded lettering, drawn as single strokes. Baseline at 14, small letters start at 5. */
const O = 'A4 4.5 0 1 1 0 9.5 4 4.5 0 0 1 8 9.5';
const ARCH = 'M0 9C0 6.5 1.5 5 3.7 5S7.2 6.5 7.2 9V14';
const SHAPES: Record<string, [width: number, path: string]> = {
  0: [8, 'M4 0C1.3 0 0 3 0 7s1.3 7 4 7 4-3 4-7-1.3-7-4-7Z'],
  1: [3.6, 'M0 3 3.6 0V14'],
  2: [8, 'M.3 3.6C.6 1.4 2 0 4.1 0 6.4 0 7.8 1.5 7.8 3.7 7.8 7 2.5 9.5 0 14H8'],
  3: [8, 'M.6 2C1.4.7 2.6 0 4 0 6.2 0 7.6 1.3 7.6 3.3S6.1 6.6 3.6 6.6C6.4 6.6 8 8 8 10.2 8 12.5 6.3 14 4 14 2.2 14 .8 13.2 0 11.7'],
  4: [8, 'M6 14V0L0 9.8H8'],
  5: [8, 'M7.3 0H1.3L.8 6.2C1.7 5.5 2.8 5.2 4 5.2 6.5 5.2 8 7 8 9.5S6.3 14 3.9 14C2.2 14 .9 13.3 0 12'],
  6: [8, 'M6.6.3C3 1.5 0 5 0 9.5 0 12.3 1.6 14 4 14S8 12.2 8 9.7 6.4 5.4 4 5.4.3 7 0 9.5'],
  7: [8, 'M0 0H8L2.8 14'],
  8: [8, 'M4 6.5C2 6.5.6 5.2.6 3.2S2 0 4 0 7.4 1.3 7.4 3.2 6 6.5 4 6.5ZM4 6.5C1.5 6.5 0 8 0 10.2S1.5 14 4 14 8 12.5 8 10.2 6.5 6.5 4 6.5Z'],
  9: [8, 'M1.4 13.7C5 12.5 8 9 8 4.5 8 1.7 6.4 0 4 0S0 1.8 0 4.3 1.6 8.6 4 8.6 7.7 7 8 4.5'],
  '+': [6, 'M3 6V12M0 9H6'],
  '×': [5, 'M0 6.5 5 11.5M5 6.5 0 11.5'],
  ',': [1, 'M1 13.5 0 16.5'],
  '.': [0, 'M0 13.9V14'],
  a: [8, `M8 5V14M8 9.5${O}`], b: [8, `M0 0V14M8 9.5${O}`], c: [7.6, 'M7.6 6.7A4 4.5 0 1 0 7.6 12.3'],
  d: [8, `M8 0V14M8 9.5${O}`], e: [8, 'M0 9.3H8A4 4.5 0 1 0 7 12.7'], f: [5, 'M5.5 0C3.2 0 2 1.2 2 3.5V14M0 5.5H5'],
  g: [8, `M8 5V14.5C8 17 6.5 18 4 18 2.5 18 1.3 17.6.5 16.7M8 9.5${O}`], h: [7.2, `M0 0V14${ARCH}`], i: [0, 'M0 5V14M0 1V1.1'],
  j: [2.5, 'M2.5 5V15C2.5 17 1.6 18 0 18M2.5 1V1.1'],
  k: [7, 'M0 0V14M6.5 5 0 11M2.6 9 7 14'], l: [0, 'M0 0V14'],
  m: [12, 'M0 5V14M0 8.5C0 6.3 1.2 5 3 5S6 6.3 6 8.5V14M6 8.5C6 6.3 7.2 5 9 5S12 6.3 12 8.5V14'],
  n: [7.2, `M0 5V14${ARCH}`], o: [8, `M8 9.5${O}`], p: [8, `M0 5V18M8 9.5${O}`], q: [8, `M8 5V18M8 9.5${O}`], r: [3.8, 'M0 5V14M0 9C0 6.5 1.3 5 3.8 5'],
  s: [7, 'M6.5 6.4C5.8 5.5 4.7 5 3.5 5 1.7 5 .5 5.9 .5 7.3 .5 10.5 7 8.5 7 11.6 7 13.1 5.6 14 3.6 14 2 14 .7 13.4 0 12.3'],
  t: [5, 'M2 1.5V11C2 13 3 14 5 14M0 5H5'], u: [7.2, 'M0 5V10C0 12.5 1.3 14 3.5 14S7.2 12.5 7.2 10M7.2 5V14'],
  v: [7.4, 'M0 5 3.7 14 7.4 5'], w: [12, 'M0 5 3 14 6 5 9 14 12 5'], x: [7, 'M0 5 7 14M7 5 0 14'], y: [7.6, 'M0 5 3.8 14M7.6 5 3.5 15C2.7 17 1.8 18 0 18'],
  z: [6.8, 'M.3 5H6.8L0 14H7'],
};

const LETTERS_CACHE = new Map<string, string>();

/** Text as a small picture. `weight` is the stroke thickness for a letter height of 14. */
export function letters(text: string, weight = 1.7, gap = 3): string {
  const cacheable = text.length <= 16;
  const key = cacheable ? `${weight}|${gap}|${text}` : '';
  if (cacheable) {
    const hit = LETTERS_CACHE.get(key);
    if (hit !== undefined) return hit;
  }
  let x = weight / 2, shapes = '';
  for (const ch of text) {
    if (ch === ' ') { x += 5; continue; }
    const [width, path] = SHAPES[ch];
    shapes += `<path d="${path}" transform="translate(${x.toFixed(1)})"/>`;
    x += width + gap;
  }
  const w = x - gap + weight / 2;
  const svg = `<svg viewBox="0 ${-weight / 2} ${w.toFixed(1)} ${18 + weight}" style="aspect-ratio:${w.toFixed(1)}/${18 + weight}" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;
  if (cacheable && LETTERS_CACHE.size < 256) LETTERS_CACHE.set(key, svg);
  return svg;
}
