import { describe, it, expect } from 'vitest';
import { mainContent } from '../../src/lib/reader';

const story = [
  'Es war einmal ein kleines Mädchen, das lebte mit seiner Mutter in einem Haus am Rande des großen Waldes. Jeden Morgen ging es hinaus und sammelte Beeren für das Frühstück.',
  'Eines Tages begegnete ihm ein Wolf, der freundlich tat und fragte, wohin es denn so früh gehen wolle. Das Mädchen antwortete, dass es seine Großmutter besuchen wolle.',
  'Am Ende kam alles gut, und die Familie saß am Abend zusammen am Tisch und lachte über das Abenteuer, das sie erlebt hatten.',
];

describe('mainContent', () => {
  it('drops copyright, contents and a preface; keeps the story', () => {
    const txt = ['Das Märchen', '© 2020 Beispiel Verlag. Alle Rechte vorbehalten. ISBN 123-4-5678-9', 'Inhalt', 'Kapitel 1', 'Vorwort',
      'Dieses Vorwort erklärt, wie das Buch entstanden ist und wem es gewidmet wurde, und es ist eine ziemlich lange Einleitung ohne Handlung. Sie hat mehrere Sätze.',
      'Erstes Kapitel', ...story, 'Nachwort', 'Das Nachwort spricht über die Geschichte des Märchens und seine Verbreitung, und es ist ebenfalls lang genug, um wie Fließtext auszusehen. Zweiter Satz.'].join('\n\n');
    const r = mainContent(txt);
    expect(r.text).toContain('Es war einmal');
    expect(r.text).toContain('Am Ende kam alles gut');
    expect(r.text).not.toMatch(/ISBN|Verlag|Vorwort|Nachwort|Inhalt/);
    expect(r.skipped).toBeGreaterThan(3);
  });

  it('cuts a Project Gutenberg book at its markers', () => {
    const txt = `The Project Gutenberg eBook of Märchen\n\nThis ebook is for the use of anyone anywhere.\n\n*** START OF THE PROJECT GUTENBERG EBOOK MAERCHEN ***\n\n${story.join('\n\n')}\n\n*** END OF THE PROJECT GUTENBERG EBOOK MAERCHEN ***\n\nLicense text that goes on and on.`;
    const r = mainContent(txt);
    expect(r.text).not.toMatch(/Gutenberg|License/);
    expect(r.text.startsWith('Es war einmal')).toBe(true);
  });

  it('leaves a plain text with no front matter alone', () => {
    const txt = story.join('\n\n');
    expect(mainContent(txt)).toEqual({ text: txt, skipped: 0 });
  });

  it('does not guess when it would throw most of the book away', () => {
    const txt = ['Vorwort', 'Kurz.', 'Nachwort', 'Auch kurz.'].join('\n\n');
    expect(mainContent(txt).skipped).toBe(0);
  });
});
