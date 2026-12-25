import { useRef, useState } from 'react'
import { exportAll, getMeta, importAll, setMeta, useQuery, wipeAll } from '../lib/db'
import { downloadBackup } from '../lib/backup'
import { migrateLegacy } from '../lib/legacy'
import { applyTheme } from '../components/Layout'
import { ConfirmBtn, PageTitle, toast } from '../components/UI'
import SupportCard from '../components/SupportCard'

export default function Settings() {
  const [theme, setTheme] = useState(() => localStorage.getItem('ss.theme') || 'system')
  const goal = useQuery(async () => (await getMeta<number>('goal')) || 20)
  const fi = useRef<HTMLInputElement>(null)
  const pick = (t: string) => { setTheme(t); localStorage.setItem('ss.theme', t); applyTheme(t) }
  return (
    <div className="animate-up">
      <PageTitle title="Налаштування" />
      <div className="mb-3" id="support"><SupportCard /></div>
      <div className="card"><b className="text-sm">Тема</b><div className="flex gap-2 mt-2">{[['system', 'Системна'], ['light', 'Світла'], ['dark', 'Темна']].map(([k, l]) => <button key={k} className={`btn btn-sm ${theme === k ? 'btn-p' : ''}`} onClick={() => pick(k)}>{l}</button>)}</div></div>
      <div className="card mt-3 flex items-center gap-3"><label htmlFor="goal" className="text-sm flex-1"><b>Щоденна ціль</b><div className="text-xs text-mu">питань на день</div></label><input id="goal" type="number" min={1} max={500} className="inp !w-24" key={goal} defaultValue={goal} onChange={(e) => setMeta('goal', Math.max(1, Number(e.target.value) || 20))} /></div>
      <div className="card mt-3 space-y-3"><b className="text-sm">Резервна копія</b>
        <p className="text-xs text-mu">Усі ваші дані зберігаються в цьому браузері. Робіть копію перед очищенням браузера чи переходом на інший пристрій.</p>
        <div className="flex gap-2 flex-wrap"><button className="btn btn-sm" onClick={async () => { await downloadBackup(); toast('Копію збережено у завантаження') }}>Зберегти копію</button>
          <input ref={fi} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const r = await importAll(JSON.parse(await f.text())); toast(`Відновлено: ${r.sets} наборів, ${r.questions} питань`) } catch (er: any) { toast(er?.message || 'Не вдалося прочитати файл') } }} />
          <button className="btn btn-sm" onClick={() => fi.current?.click()}>Відновити з копії</button></div>
        <p className="text-xs text-mu">Відновлення додає дані до наявних і нічого не видаляє.</p></div>
      <div className="card mt-3 space-y-2"><b className="text-sm">Дані зі старої версії</b><p className="text-xs text-mu">Якщо ви користувалися попередньою версією на цьому самому домені, її набори можна перенести (вони з’являться як нові набори).</p>
        <button className="btn btn-sm" onClick={async () => { const n = await migrateLegacy(true); toast(n ? `Перенесено питань: ${n}` : 'Старих даних не знайдено') }}>Перенести набори</button></div>
      <div className="card mt-3 space-y-2 !border-er/40"><b className="text-sm text-er">Небезпечна зона</b><p className="text-xs text-mu">Видалить усі набори, питання та статистику з цього пристрою. Спершу збережіть резервну копію.</p>
        <ConfirmBtn label="Видалити всі дані" confirmLabel="Так, видалити все" onConfirm={async () => { await wipeAll(); toast('Дані видалено') }} /></div>
      <p className="text-xs text-mu mt-6 text-center">StudySpace 0.1 · безкоштовно, без реєстрації · дані зберігаються лише на вашому пристрої</p>
    </div>
  )
}
