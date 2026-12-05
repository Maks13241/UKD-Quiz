export type QType = 'single' | 'multi' | 'text'
export type Mode = 'study' | 'exam' | 'mistakes' | 'srs'
export interface Option { id: string; text: string; image?: string; correct: boolean }
export interface Question {
  id: string; setId: string; type: QType; text: string; images: string[]; imageOnly: boolean
  options: Option[]; answers: string[]; explanation: string; topic: string; tags: string[]
  difficulty: 1 | 2 | 3; flagged: boolean; needsReview: boolean; source: string; order: number
}
export interface QSet { id: string; name: string; subject: string; description: string; origin: 'manual' | 'import' | 'legacy'; createdAt: number; updatedAt: number }
export interface AttemptItem { qid: string; t: string; ok: boolean; sel: string[]; txt: string }
export interface Attempt { id: string; mode: Mode; setIds: string[]; startedAt: number; finishedAt: number; total: number; correct: number; durationSec: number; items: AttemptItem[] }
export interface Progress { qid: string; ease: number; interval: number; due: number; reps: number; lapses: number; seen: number; right: number; wrong: number; last: number; lastOk: boolean }
export interface QuizCfg { mode: Mode; setIds: string[]; ids?: string[]; count: number; shuf: boolean; shufo: boolean; limitMin: number }
export interface RunQ extends Question { }
export interface Run { cfg: QuizCfg; qs: RunQ[]; i: number; items: Record<number, AttemptItem>; startedAt: number; done: boolean }
