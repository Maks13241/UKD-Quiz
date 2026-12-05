import type { Question } from './types'
export const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))
export const shuffle = <T,>(a: T[]): T[] => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }
export const norm = (s: string) => s.toLowerCase().replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '').trim()
export const dayKey = (t: number) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const pl = (n: number, one: string, few: string, many: string) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many }
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
export const fmtDate = (t: number) => new Date(t).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
export const fmtDur = (s: number) => (s >= 3600 ? Math.floor(s / 3600) + ' год ' : '') + Math.floor((s % 3600) / 60) + ' хв ' + (s % 60) + ' с'
/** Питання придатне для проходження: є що вибирати / є правильна відповідь. */
export const isValid = (q: Question) => (q.type === 'text' ? q.answers.some((a) => a.trim()) : q.options.length > 1 && q.options.some((o) => o.correct) && (q.type !== 'single' || q.options.filter((o) => o.correct).length >= 1))
export const emptyQuestion = (setId: string, order: number): Question => ({ id: uid(), setId, type: 'single', text: '', images: [], imageOnly: false, options: [0, 1, 2, 3].map(() => ({ id: uid(), text: '', correct: false })), answers: [], explanation: '', topic: '', tags: [], difficulty: 2, flagged: false, needsReview: true, source: '', order })
export function check(q: Question, sel: string[], txt: string): boolean {
  if (q.type === 'text') { const v = norm(txt); return !!v && q.answers.some((a) => norm(a) === v) }
  const c = q.options.filter((o) => o.correct).map((o) => o.id).sort().join('|')
  return c !== '' && c === [...sel].sort().join('|')
}
export const guardAll = /(усі|всі|жодн|все вище|обидва|all of the above|none of the above|both)/i
