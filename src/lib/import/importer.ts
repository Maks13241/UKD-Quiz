import { fromParsed } from '../legacy'
import { matrixResolve } from './matrix'
import type { Question } from '../types'
import { blankMarker, parseBlanks, uid } from '../util'
// @ts-ignore — JS-модуль
import { parsePdf, parseDocx } from './legacyParser.js'

export interface ImportedFile { file: string; questions: Question[]; how: string; gaps: number[]; error?: string; previews?: string[]; notes?: string[] }
export async function importFile(f: File, onProgress: (p: number, n: number) => void): Promise<ImportedFile> {
  const name = f.name.replace(/\.(pdf|docx)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
  try {
    if (/\.doc$/i.test(f.name)) return { file: name, questions: [], how: '', gaps: [], error: 'Старий формат .doc не читається. Відкрийте у Word і збережіть як .docx (Google Docs: Файл → Завантажити → .docx).' }
    const r = /\.docx$/i.test(f.name) ? await parseDocx(f, onProgress) : await parsePdf(f, onProgress)
    if (!r.qs.length) return { file: name, questions: [], how: '', gaps: [], error: 'Питань не знайдено. Потрібен файл із текстом і нумерацією питань (1. 2. 3.). Скани без тексту поки не підтримуються (OCR — етап 3).' }
    const questions: Question[] = []; for (let i = 0; i < r.qs.length; i++) questions.push(await matrixResolve(upgrade(fromParsed({ ...r.qs[i], id: undefined }, '', i))))
    return { file: name, questions, how: r.how, gaps: r.gaps || [] }
  } catch (e: any) {
    return { file: name, questions: [], how: '', gaps: [], error: e && e.name === 'PasswordException' ? 'Файл захищено паролем.' : 'Файл пошкоджено або це не PDF/DOCX.' }
  }
}

const BLANK = /_{3,}|…{1,}|\.{4,}/g
const SEP = /^(.+?)\s*(?:—|–|->|→|=>|=|\s-\s|:\s)\s*(.+)$/
/** Розпізнані «питання з варіантами» стають питаннями на відповідність або з пропущеним словом, якщо це видно з тексту. */
export function upgrade(q: Question): Question {
  if (q.options.length >= 2 && q.options.every((o) => o.text.includes('‖'))) {
    const ps = q.options.map((o) => o.text.split('‖').map((x) => x.trim()))
    const real = ps.filter((p) => p[0] && p[1])
    if (real.length >= 2) { const left = real.map((p) => ({ id: uid(), text: p[0] })), right = real.map((p) => ({ id: uid(), text: p[1] })); return { ...q, type: 'match', options: [], answers: [], match: { left, right, pairs: left.map((l, i) => ({ left: l.id, right: right[i].id })) }, needsReview: q.needsReview && ps.some((p) => !p[1]) } }
  }
  if (!q.options.length && parseBlanks(q.text).length) return { ...q, type: 'cloze', answers: [], needsReview: false }
  if (q.options.length && /\{\{[^{}]*\}\}/.test(q.text)) q = { ...q, text: q.text.replace(/\{\{([^{}]*)\}\}/g, '$1') }
  if (q.options.length >= 2 && /(відповідн|зіставт|співстав|співвіднес|встановіть|match)/i.test(q.text)) {
    const ps = q.options.map((o) => SEP.exec(o.text.trim()))
    if (ps.every(Boolean)) return { ...q, type: 'match', options: [], answers: [], pairs: ps.map((m) => ({ id: uid(), left: m![1].trim(), right: m![2].trim() })), needsReview: false }
  }
  if (!q.options.length && q.answers.some((a) => a.trim())) {
    const k = (q.text.match(BLANK) || []).length, ans = q.answers.map((a) => a.trim()).filter(Boolean)
    if (k === 1) return { ...q, type: 'cloze', text: q.text.replace(BLANK, blankMarker(ans)), answers: [], needsReview: false }
    if (k > 1 && ans.length === k) { let i = 0; return { ...q, type: 'cloze', text: q.text.replace(BLANK, () => blankMarker([ans[i++]])), answers: [], needsReview: false } }
  }
  return q
}

const IMG = /\.(png|jpe?g|webp)$/i
export const isImageFile = (f: File) => IMG.test(f.name) || /^image\/(png|jpeg|webp)$/.test(f.type)
/** Кілька скриншотів → один набір питань (порядок — за порядком файлів). */
export async function importImages(files: File[], onProgress: (msg: string) => void): Promise<ImportedFile> {
  const { ocrImage, disposeOcr } = await import('./ocr')
  // @ts-ignore — JS-модуль
  const { parsePdf } = await import('./legacyParser.js')
  const qs: Question[] = [], previews: string[] = [], notes: string[] = [], hows = new Set<string>(); const gaps: number[] = []
  let pend: any[] = []
  // Сторінки документа йдуть підряд як один документ (варіанти питання можуть переходити на наступний знімок); телефонні скриншоти — окремо.
  const flush = async (tag: string) => {
    if (!pend.length) return
    const lines = pend; pend = []
    const r = await parsePdf(null, () => {}, lines)
    if (!r.qs.length) { notes.push(`${tag}: питань не знайдено`); return }
    r.qs.forEach((q: any) => qs.push(upgrade(fromParsed({ ...q, id: undefined }, '', qs.length)))); hows.add(r.how)
  }
  try {
    for (let i = 0; i < files.length; i++) {
      const tag = `Скриншот ${i + 1} із ${files.length}`
      onProgress(`${tag}: завантаження мовних даних і розпізнавання…`)
      try {
        const o = await ocrImage(files[i], (p) => onProgress(`${tag}: розпізнаю текст — ${p}%`))
        previews.push(o.preview)
        if (!o.doc) await flush(tag)
        pend.push(...o.lines)
        if (o.synthetic) notes.push(`${tag}: варіанти визначено за розташуванням рядків — перевірте їх`)
        if (!o.doc) await flush(tag)
      } catch (e) { notes.push(`${tag} («${files[i].name}»): не вдалося розпізнати`) }
    }
    await flush('Скриншоти')
  } finally { await disposeOcr().catch(() => {}) }
  if (!qs.length) return { file: 'Скриншоти', questions: [], how: '', gaps, previews, notes, error: 'Питань на скриншотах не знайдено. Спробуйте чіткіший знімок із повним текстом питання та варіантів.' }
  return { file: 'Скриншоти', questions: qs, how: 'OCR · ' + ([...hows].join('; ') || 'позначок правильних не знайдено'), gaps, previews, notes }
}
