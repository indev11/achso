// When a card comes back. A right answer pushes it further out (1 day, 3 days, then 2.2 times as long); a miss brings it back today.
// Days are whole days since 1970 in the learner's own time zone (see today() in study.ts).
export interface Rec { ok: number; no: number; last: 0 | 1; due?: number; ivl?: number }
export const KNOWN_DAYS = 21, MAX_DAYS = 365;

/** Gap in days after the latest answer. Progress saved before dates existed has none: guess it from the counts. */
export const ivlOf = (r: Rec) => r.ivl ?? (r.last ? (r.ok >= 2 ? 7 : 1) : 0);
const spread = (id: string) => [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 7;
/** Day a card is due. Old progress with no date is spread over the next week so it does not all arrive at once. */
export const dueOf = (id: string, r: Rec, t: number) => r.due ?? (r.last ? t + 1 + spread(id) : t);
/** Known means: right last time, and remembered across at least three weeks. */
export const isKnown = (r: Rec) => r.last === 1 && ivlOf(r) >= KNOWN_DAYS;

/** Record one answer. Practising a card before it is due changes nothing when you get it right, so extra rounds cannot inflate it. */
export function grade(r: Rec, ok: boolean, t: number) {
  if (ok && r.due !== undefined && r.due > t) return;
  const i = ivlOf(r);
  r.ivl = ok ? Math.min(MAX_DAYS, i < 1 ? 1 : i < 3 ? 3 : Math.round(i * 2.2)) : 0;
  r.due = t + r.ivl;
}
