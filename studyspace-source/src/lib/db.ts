import { openDB, type IDBPDatabase } from 'idb'
import { useEffect, useState } from 'react'
import type { Attempt, Progress, QSet, Question } from './types'

let dbp: Promise<IDBPDatabase> | null = null
const open = () => (dbp ??= openDB('studyspace', 1, {
  upgrade(d) {
    d.createObjectStore('sets', { keyPath: 'id' })
    d.createObjectStore('questions', { keyPath: 'id' }).createIndex('setId', 'setId')
    d.createObjectStore('attempts', { keyPath: 'id' })
    d.createObjectStore('progress', { keyPath: 'qid' })
    d.createObjectStore('meta')
  },
}))

const subs = new Set<() => void>()
export const emit = () => subs.forEach((f) => f())
/** Реактивне читання з IndexedDB: оновлюється після кожного запису. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [v, s] = useState<T>()
  useEffect(() => {
    let live = true
    const run = () => fn().then((x) => { if (live) s(x) })
    run(); subs.add(run)
    return () => { live = false; subs.delete(run) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return v
}

export const listSets = async () => ((await (await open()).getAll('sets')) as QSet[]).sort((a, b) => b.updatedAt - a.updatedAt)
export const getSet = async (id: string) => (await (await open()).get('sets', id)) as QSet | undefined
export const putSet = async (s: QSet) => { await (await open()).put('sets', s); emit() }
export const allQuestions = async () => (await (await open()).getAll('questions')) as Question[]
export const setQuestions = async (setId: string) => ((await (await open()).getAllFromIndex('questions', 'setId', setId)) as Question[]).sort((a, b) => a.order - b.order)
export const getQuestion = async (id: string) => (await (await open()).get('questions', id)) as Question | undefined
export async function putQuestions(qs: Question[], notify = true) {
  const d = await open(); const tx = d.transaction('questions', 'readwrite')
  await Promise.all(qs.map((q) => tx.store.put(q))); await tx.done
  if (notify) emit()
}
export const putQuestion = (q: Question) => putQuestions([q])
export async function deleteQuestion(id: string) { const d = await open(); await d.delete('questions', id); await d.delete('progress', id); emit() }
export async function deleteSet(id: string) {
  const d = await open(); const qs = await setQuestions(id)
  const tx = d.transaction(['questions', 'progress', 'sets'], 'readwrite')
  for (const q of qs) { tx.objectStore('questions').delete(q.id); tx.objectStore('progress').delete(q.id) }
  tx.objectStore('sets').delete(id); await tx.done; emit()
}
export const listAttempts = async () => ((await (await open()).getAll('attempts')) as Attempt[]).sort((a, b) => b.finishedAt - a.finishedAt)
export const getAttempt = async (id: string) => (await (await open()).get('attempts', id)) as Attempt | undefined
export const allProgress = async () => (await (await open()).getAll('progress')) as Progress[]
export async function saveAttempt(a: Attempt, prog: Progress[]) {
  const d = await open(); const tx = d.transaction(['attempts', 'progress'], 'readwrite')
  tx.objectStore('attempts').put(a); for (const p of prog) tx.objectStore('progress').put(p)
  await tx.done; emit()
}
export const getMeta = async <T,>(k: string) => (await (await open()).get('meta', k)) as T | undefined
export const setMeta = async (k: string, v: unknown) => { const d = await open(); if (v === undefined) await d.delete('meta', k); else await d.put('meta', v, k); emit() }

export async function exportAll() {
  const d = await open()
  return { app: 'studyspace', version: 1, exportedAt: Date.now(), sets: await d.getAll('sets'), questions: await d.getAll('questions'), attempts: await d.getAll('attempts'), progress: await d.getAll('progress') }
}
/** Відновлення з резервної копії: об'єднує за id (нічого не видаляє). */
export async function importAll(j: any): Promise<{ sets: number; questions: number }> {
  if (!j || j.app !== 'studyspace' || !Array.isArray(j.sets) || !Array.isArray(j.questions)) throw new Error('Це не резервна копія StudySpace')
  const d = await open(); const tx = d.transaction(['sets', 'questions', 'attempts', 'progress'], 'readwrite')
  for (const s of j.sets) tx.objectStore('sets').put(s)
  for (const q of j.questions) tx.objectStore('questions').put(q)
  for (const a of j.attempts || []) tx.objectStore('attempts').put(a)
  for (const p of j.progress || []) tx.objectStore('progress').put(p)
  await tx.done; emit(); return { sets: j.sets.length, questions: j.questions.length }
}
export async function wipeAll() {
  const d = await open()
  for (const n of ['sets', 'questions', 'attempts', 'progress', 'meta']) await d.clear(n)
  emit()
}
