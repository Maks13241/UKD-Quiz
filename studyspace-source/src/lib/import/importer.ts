import { fromParsed } from '../legacy'
import type { Question } from '../types'
// @ts-ignore — JS-модуль
import { parsePdf, parseDocx } from './legacyParser.js'

export interface ImportedFile { file: string; questions: Question[]; how: string; gaps: number[]; error?: string }
export async function importFile(f: File, onProgress: (p: number, n: number) => void): Promise<ImportedFile> {
  const name = f.name.replace(/\.(pdf|docx)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
  try {
    if (/\.doc$/i.test(f.name)) return { file: name, questions: [], how: '', gaps: [], error: 'Старий формат .doc не читається. Відкрийте у Word і збережіть як .docx (Google Docs: Файл → Завантажити → .docx).' }
    const r = /\.docx$/i.test(f.name) ? await parseDocx(f, onProgress) : await parsePdf(f, onProgress)
    if (!r.qs.length) return { file: name, questions: [], how: '', gaps: [], error: 'Питань не знайдено. Потрібен файл із текстом і нумерацією питань (1. 2. 3.). Скани без тексту поки не підтримуються (OCR — етап 3).' }
    return { file: name, questions: r.qs.map((q: any, i: number) => fromParsed({ ...q, id: undefined }, '', i)), how: r.how, gaps: r.gaps || [] }
  } catch (e: any) {
    return { file: name, questions: [], how: '', gaps: [], error: e && e.name === 'PasswordException' ? 'Файл захищено паролем.' : 'Файл пошкоджено або це не PDF/DOCX.' }
  }
}
