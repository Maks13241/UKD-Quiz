import type { Progress } from './types'
/** Спрощений SM-2: правильна відповідь збільшує інтервал, помилка повертає питання майже одразу. */
export function nextProgress(p: Progress | undefined, qid: string, ok: boolean, now = Date.now()): Progress {
  const b: Progress = p || { qid, ease: 2.3, interval: 0, due: 0, reps: 0, lapses: 0, seen: 0, right: 0, wrong: 0, last: 0, lastOk: true }
  const n: Progress = { ...b, seen: b.seen + 1, last: now, lastOk: ok }
  if (ok) { n.right++; n.reps++; n.interval = n.reps === 1 ? 1 : n.reps === 2 ? 3 : Math.round(b.interval * b.ease); n.ease = Math.min(2.8, b.ease + 0.05); n.due = now + n.interval * 864e5 }
  else { n.wrong++; n.lapses++; n.reps = 0; n.interval = 0; n.ease = Math.max(1.3, b.ease - 0.2); n.due = now + 10 * 6e4 }
  return n
}
export const isMastered = (p?: Progress) => !!p && p.reps >= 3 && p.right > p.wrong * 2
export const isDifficult = (p?: Progress) => !!p && p.wrong >= 2 && p.wrong >= p.right
