import type { Question, Pair, MatchData, MatchItem } from './types'
export const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))
export const shuffle = <T,>(a: T[]): T[] => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }
export const norm = (s: string) => s.toLowerCase().replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '').trim()
export const dayKey = (t: number) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export const pl = (n: number, one: string, few: string, many: string) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many }
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
export const fmtDate = (t: number) => new Date(t).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
export const fmtDur = (s: number) => (s >= 3600 ? Math.floor(s / 3600) + ' год ' : '') + Math.floor((s % 3600) / 60) + ' хв ' + (s % 60) + ' с'
/** Пропуски в реченні позначаються як {{слово}} або {{слово|інший варіант написання}}. */
export interface Blank { start: number; end: number; answers: string[] }
export function parseBlanks(text: string): Blank[] {
  const out: Blank[] = []; const re = /\{\{([^{}]*)\}\}/g; let m: RegExpExecArray | null
  while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length, answers: m[1].split('|').map((x) => x.trim()).filter(Boolean) })
  return out
}
/** Розбиває речення на частини: текст і номери пропусків. */
export function clozeParts(text: string): (string | number)[] {
  const parts: (string | number)[] = []; let last = 0; parseBlanks(text).forEach((b, i) => { parts.push(text.slice(last, b.start), i); last = b.end }); parts.push(text.slice(last)); return parts
}
export const clozeAnswers = (q: Question) => parseBlanks(q.text).map((b) => b.answers)
export const blankMarker = (answers: string[]) => '{{' + answers.join(' | ') + '}}'
/** Підміна i-го пропуску новими варіантами написання. */
export function setBlankAnswers(text: string, i: number, answers: string[]): string {
  const b = parseBlanks(text)[i]; return b ? text.slice(0, b.start) + blankMarker(answers) + text.slice(b.end) : text
}
const clean = (s: string) => s.replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '').trim()
/** Порівняння відповіді в пропуску: зайві пробіли ігноруються, регістр — за налаштуванням питання. */
export const sameWord = (a: string, b: string, cs: boolean) => { const x = clean(a), y = clean(b); return !!x && (cs ? x === y : x.toLowerCase() === y.toLowerCase()) }
/** Питання придатне для проходження: є що вибирати / є правильна відповідь. */
export const isValid = (q: Question) => {
  if (q.type === 'cloze') { const b = parseBlanks(q.text); return b.length > 0 && b.every((x) => x.answers.length > 0) }
  if (q.type === 'match') return !q.matchNote && matchOk(getMatch(q))
  return q.type === 'text' ? q.answers.some((a) => a.trim()) : q.options.length > 1 && q.options.some((o) => o.correct) && (q.type !== 'single' || q.options.filter((o) => o.correct).length >= 1)
}
export const emptyQuestion = (setId: string, order: number): Question => ({ id: uid(), setId, type: 'single', text: '', images: [], imageOnly: false, options: [0, 1, 2, 3].map(() => ({ id: uid(), text: '', correct: false })), answers: [], explanation: '', topic: '', tags: [], difficulty: 2, flagged: false, needsReview: true, source: '', order })
/** Нормалізує стару модель (pairs) і нову (match) до одного вигляду; id похідні від id пари — стабільні. */
export function getMatch(q: Question): MatchData {
  if (q.match) return q.match
  const ps = q.pairs || []
  return { left: ps.map((p) => ({ id: p.id + ':l', text: p.left })), right: ps.map((p) => ({ id: p.id + ':r', text: p.right })), pairs: ps.map((p) => ({ left: p.id + ':l', right: p.id + ':r' })) }
}
const hasContent = (i: MatchItem) => !!(i.text.trim() || i.image)
export const sameItem = (a: MatchItem, b: MatchItem) => (!!a.image || !!b.image ? a.image === b.image && norm(a.text) === norm(b.text) : !!norm(a.text) && norm(a.text) === norm(b.text))
export const matchOk = (m: MatchData) => m.left.length >= 2 && m.right.length >= 2 && m.left.every(hasContent) && m.right.every(hasContent) && m.left.every((l) => { const p = m.pairs.find((x) => x.left === l.id); return !!p && m.right.some((r) => r.id === p.right) })
export const newItem = (): MatchItem => ({ id: uid(), text: '' })
export const matchLabel = (i: MatchItem, k: number) => i.text.trim() || (i.image ? 'Зображення ' + (k + 1) : '(порожньо)')
export const newPair = (): Pair => ({ id: uid(), left: '', right: '' })
export interface Resp { sel: string[]; txt: string; blanks: string[]; match: Record<string, string> }
export interface Grade { score: number; ok: boolean }
/** Єдина перевірка відповіді для всіх типів. score — частка правильного (0…1), ok — повністю правильно. */
export function grade(q: Question, r: Resp): Grade {
  if (q.type === 'cloze') {
    const bl = clozeAnswers(q); if (!bl.length) return { score: 0, ok: false }
    const c = bl.filter((vars, i) => vars.some((v) => sameWord(v, r.blanks[i] || '', !!q.caseSensitive))).length
    return { score: c / bl.length, ok: c === bl.length }
  }
  if (q.type === 'match') {
    const m = getMatch(q); if (!m.left.length) return { score: 0, ok: false }
    const c = m.left.filter((l) => { const p = m.pairs.find((x) => x.left === l.id), chosen = r.match[l.id]; if (!p || !chosen) return false; if (chosen === p.right) return true; const a = m.right.find((x) => x.id === chosen), b = m.right.find((x) => x.id === p.right); return !!a && !!b && sameItem(a, b) }).length
    return { score: c / m.left.length, ok: c === m.left.length }
  }
  const ok = check(q, r.sel, r.txt); return { score: ok ? 1 : 0, ok }
}
export function check(q: Question, sel: string[], txt: string): boolean {
  if (q.type === 'text') { const v = norm(txt); return !!v && q.answers.some((a) => norm(a) === v) }
  const c = q.options.filter((o) => o.correct).map((o) => o.id).sort().join('|')
  return c !== '' && c === [...sel].sort().join('|')
}
export const guardAll = /(усі|всі|жодн|все вище|обидва|all of the above|none of the above|both)/i
