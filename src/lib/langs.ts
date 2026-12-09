// Languages the app can teach. To add one: put its words in src/data/<code>/, add an entry here, generate its audio.
export interface Lang {
  code: string;                       // folder name in public/audio and src/data
  name: string;                       // English name, for menus
  native: string;                     // what the language calls itself, for column headers
  greeting: (hour: number) => string;
  ready: boolean;                     // has content
}
export const LANGS: Lang[] = [
  { code: 'de', name: 'German', native: 'Deutsch', ready: true, greeting: h => (h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend') },
];
export const langOf = (code: string): Lang => LANGS.find(l => l.code === code) ?? LANGS[0];
