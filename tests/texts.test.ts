import { expect, test } from 'vitest';
import { letters } from '../src/ui/lettering';
import { chainOf, ENDING, MATERIALS, missing, PLAY, SCREEN } from '../src/ui/texts';

test('every text can be drawn with our own letters', () => {
  const all = [...MATERIALS.flatMap((m) => [m.name, m.line]), ...Object.values(SCREEN), ...Object.values(ENDING), ...Object.values(PLAY), chainOf(1234567890), '10 of 10', 'best 1234567890', 'collection', 'music', 'sounds'];
  for (const { name } of MATERIALS) all.push(missing(1, name), missing(3, name));
  for (const words of all) expect(() => letters(words), words).not.toThrow();
});
