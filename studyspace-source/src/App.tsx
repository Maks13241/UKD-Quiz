import { HashRouter, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import Layout from './components/Layout'
import Home from './pages/Home'
import Library from './pages/Library'
import SetPage from './pages/SetPage'
import ImportPage from './pages/ImportPage'
import QuizSetup from './pages/QuizSetup'
import QuizRun from './pages/QuizRun'
import Results from './pages/Results'
import Study from './pages/Study'
import Stats from './pages/Stats'
import Settings from './pages/Settings'
import { migrateLegacy } from './lib/legacy'
import { toast } from './components/UI'

export default function App() {
  useEffect(() => { migrateLegacy().then((n) => n && toast(`Перенесено ${n} питань зі старої версії`)).catch(() => {}) }, [])
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="library" element={<Library />} />
          <Route path="set/:id" element={<SetPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="quiz" element={<QuizSetup />} />
          <Route path="quiz/run" element={<QuizRun />} />
          <Route path="results/:id" element={<Results />} />
          <Route path="study" element={<Study />} />
          <Route path="stats" element={<Stats />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<div className="card">Сторінку не знайдено.</div>} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
