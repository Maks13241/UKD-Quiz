export type QType = 'single' | 'multi' | 'text' | 'cloze' | 'match'
export type Mode = 'study' | 'exam' | 'mistakes' | 'srs'
export interface Option { id: string; text: string; image?: string; correct: boolean }
export interface Pair { id: string; left: string; right: string }
/** Елемент відповідності: текст і/або зображення, стабільний id. */
export interface MatchItem { id: string; text: string; image?: string; page?: number }
/** Ліва й права колонки та правильні пари за id (не за позицією). Права колонка може мати зайві елементи. */
export interface MatchData { left: MatchItem[]; right: MatchItem[]; pairs: { left: string; right: string }[] }
export interface Question {
  id: string; setId: string; type: QType; text: string; images: string[]; imageOnly: boolean
  options: Option[]; answers: string[]; explanation: string; topic: string; tags: string[]
  difficulty: 1 | 2 | 3; flagged: boolean; needsReview: boolean; source: string; order: number
  /** «Встановити відповідність» (стара модель: пари «ліво — право»; читається через getMatch). */ pairs?: Pair[]
  /** «Встановити відповідність»: колонки й правильні пари за id. */ match?: MatchData
  /** Якщо заповнено — структуру/пари визначено неоднозначно, потрібна перевірка автором. */ matchNote?: string
  /** «Пропущене слово»: враховувати регістр (за замовчуванням ні). */ caseSensitive?: boolean
}
export interface QSet { id: string; name: string; subject: string; description: string; origin: 'manual' | 'import' | 'legacy'; createdAt: number; updatedAt: number }
export interface AttemptItem { qid: string; t: string; ok: boolean; sel: string[]; txt: string; score?: number; blanks?: string[]; match?: Record<string, string> }
export interface Attempt { id: string; mode: Mode; setIds: string[]; startedAt: number; finishedAt: number; total: number; correct: number; points?: number; durationSec: number; items: AttemptItem[] }
export interface Progress { qid: string; ease: number; interval: number; due: number; reps: number; lapses: number; seen: number; right: number; wrong: number; last: number; lastOk: boolean }
export interface QuizCfg { mode: Mode; setIds: string[]; ids?: string[]; count: number; shuf: boolean; shufo: boolean; limitMin: number }
export interface RunQ extends Question { /** порядок колонок у питанні на відповідність (id елементів) */ rorder?: string[]; lorder?: string[] }
export interface Run { cfg: QuizCfg; qs: RunQ[]; i: number; items: Record<number, AttemptItem>; startedAt: number; done: boolean }
