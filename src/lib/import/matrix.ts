import type { Question } from '../types'

/** Якщо ліворуч матриці-зображення, а праворуч множини R, а правильних пар немає — зіставляє їх програмно (читання матриці → множина пар → порівняння). */
export async function matrixResolve(q: Question): Promise<Question> {
  const m = q.match
  if (q.type !== 'match' || !m || m.pairs.length >= m.left.length || !m.left.length || !m.left.every((l) => l.image) || m.right.some((r) => !r.text)) return q
  const { ocrMatrix, parsePairSet, disposeOcr } = await import('./ocr')
  try {
    const rsets = m.right.map((r) => parsePairSet(r.text))
    if (rsets.some((x) => !x)) return q
    const key = (a: string[]) => [...a].sort().join('|')
    const pairs: { left: string; right: string }[] = []; const bad: string[] = []
    for (let i = 0; i < m.left.length; i++) {
      const mx = await ocrMatrix(m.left[i].image!).catch(() => null)
      if (!mx) { bad.push('матрицю ' + (i + 1) + ' не вдалося прочитати'); continue }
      const hit = m.right.filter((_, k) => key(rsets[k]!) === key(mx.pairs))
      if (hit.length === 1) pairs.push({ left: m.left[i].id, right: hit[0].id }); else bad.push(hit.length ? 'матриці ' + (i + 1) + ' відповідає кілька варіантів' : 'для матриці ' + (i + 1) + ' немає збігу серед варіантів R')
    }
    const injective = new Set(pairs.map((p) => p.right)).size === pairs.length
    if (!bad.length && injective) return { ...q, match: { ...m, pairs }, matchNote: undefined, needsReview: false }
    return { ...q, match: { ...m, pairs: injective ? pairs : [] }, matchNote: 'Матриці й відношення R зіставлено не повністю (' + (bad.join('; ') || 'різні матриці збігаються') + '). Перевірте пари вручну.', needsReview: true }
  } finally { await disposeOcr().catch(() => {}) }
}
