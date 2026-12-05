import { exportAll } from './db'
export async function downloadBackup() {
  const j = await exportAll()
  const blob = new Blob([JSON.stringify(j)], { type: 'application/json' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
  a.download = 'studyspace-backup-' + new Date().toISOString().slice(0, 10) + '.json'
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
