import { allQuestions, listSets, putQuestions, putSet, putQuestions as pq, getMeta, setMeta } from './db'
import { uid } from './util'
import type { MatchData, QSet, Question } from './types'

/** Перетворює питання зі структури версії 1 / виходу парсера в модель StudySpace. */
export function fromParsed(q: any, setId: string, order: number): Question {
  if (q.mq) return fromMatchStruct(q, setId, order)
  const opts = (q.o || []).map((x: any) => ({ id: uid(), text: String(x.t || ''), image: x.im || undefined, correct: !!x.c }))
  const nc = opts.filter((x: any) => x.correct).length
  const type = opts.length ? (nc > 1 ? 'multi' : 'single') : 'text'
  const answers: string[] = Array.isArray(q.a) ? q.a.map(String) : []
  const bad = opts.length ? opts.length < 2 || nc === 0 : answers.length === 0
  return { id: q.id && typeof q.id === 'string' ? q.id : uid(), setId, type, text: String(q.t || ''), images: Array.isArray(q.im) ? q.im : [], imageOnly: !!q.io, options: opts, answers, explanation: '', topic: '', tags: [], difficulty: 2, flagged: !!q.fl, needsReview: bad || !!q.nr, source: String(q.src || ''), order }
}

/** Одноразова міграція з localStorage версії 1 (працює, якщо обидва сайти на одному домені). */
export async function migrateLegacy(force = false): Promise<number> {
  if (!force && (await getMeta('legacyDone'))) return 0
  let d: any
  try { d = JSON.parse(localStorage.getItem('pdftest.v1') || 'null') } catch { d = null }
  if (!d || !Array.isArray(d.b)) { await setMeta('legacyDone', 1); return 0 }
  const have = new Set((await listSets()).map((s) => s.name))
  let n = 0
  for (const b of d.b) {
    if (!b || !Array.isArray(b.qs)) continue
    const name = have.has(b.name) ? b.name + ' (з версії 1)' : String(b.name || 'Набір')
    const s: QSet = { id: uid(), name, subject: '', description: b.how ? 'Розпізнано за: ' + b.how : '', origin: 'legacy', createdAt: Date.now(), updatedAt: Date.now() }
    await putSet(s); await pq(b.qs.map((q: any, i: number) => fromParsed(q, s.id, i)), false); n += b.qs.length
  }
  // прогрес версії 1 → у проміжному вигляді не переносимо (ідентифікатори питань інші); лише набори
  await setMeta('legacyDone', 1)
  return n
}
export { allQuestions, putQuestions }

const lat: Record<string, string> = { A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х' }
const normLab = (x: string) => { const u = (x || '').toUpperCase(); return lat[u] || u }
/** Структура відповідності з парсера (колонки, ключ) → Question з id-елементами. Пари без ключа не вигадуємо. */
function fromMatchStruct(q: any, setId: string, order: number): Question {
  const mq = q.mq, left = mq.left.map((x: any) => ({ id: uid(), text: String(x.t || ''), image: x.im || undefined, _lab: x.lab })), right = mq.right.map((x: any) => ({ id: uid(), text: String(x.t || ''), image: x.im || undefined, _lab: x.lab }))
  const pairs: { left: string; right: string }[] = []; const notes: string[] = []
  if (mq.key) {
    left.forEach((l: any, k: number) => {
      const letter = mq.key[Number(l._lab) || k + 1], r = letter ? right.find((x: any) => x._lab && normLab(x._lab) === normLab(letter)) : null
      if (r) pairs.push({ left: l.id, right: r.id }); else notes.push('для елемента ' + (k + 1) + ' не знайдено варіант «' + (letter || '?') + '»')
    })
  } else if (mq.rows && left.length === right.length) { left.forEach((l: any, k: number) => pairs.push({ left: l.id, right: right[k].id })); if (mq.rowsUnsure) notes.push('пари визначено лише за рядками таблиці') }
  else notes.push('у документі не вказано правильних пар')
  const clean = (a: any[]) => a.map(({ _lab, ...r }) => r)
  const match: MatchData = { left: clean(left), right: clean(right), pairs }
  return { id: uid(), setId, type: 'match', text: String(q.t || ''), images: [], imageOnly: false, options: [], answers: [], explanation: '', topic: '', tags: [], difficulty: 2, flagged: false, needsReview: notes.length > 0 || !!q.nr, source: String(q.src || ''), order, match, matchNote: notes.length ? 'Структуру відповідності розпізнано, але ' + notes.join('; ') + '. Перевірте й призначте пари.' : undefined }
}
