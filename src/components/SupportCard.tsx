import { ExternalLink, Heart, PiggyBank } from 'lucide-react'
import { SUPPORT_JAR_NUMBER, SUPPORT_JAR_URL } from '../lib/support'
import { copyToClipboard } from '../lib/clipboard'
import { toast } from './UI'

/** Добровільна підтримка через банку Monobank. Жодних платіжних форм: перехід за посиланням Monobank у новій вкладці. */
export default function SupportCard({ compact = false }: { compact?: boolean }) {
  const copy = async () => { toast((await copyToClipboard(SUPPORT_JAR_NUMBER)) ? 'Номер банки скопійовано' : 'Не вдалося скопіювати — виділіть номер вручну') }
  return (
    <section aria-labelledby={compact ? 'support-title-c' : 'support-title'} className={`rounded-2xl border border-bd bg-card ${compact ? 'p-3' : 'p-5'}`} data-testid={compact ? 'support-compact' : 'support-card'}>
      <a href={SUPPORT_JAR_URL} target="_blank" rel="noopener noreferrer" data-testid={compact ? 'support-jar-link-c' : 'support-jar-link'} aria-label="Відкрити банку Monobank у новій вкладці"
        className="group flex items-center gap-3 rounded-xl p-1 -m-1 transition hover:bg-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-pr">
        <span className={`grid shrink-0 place-items-center rounded-xl bg-pr/10 text-pr transition group-hover:scale-105 ${compact ? 'h-9 w-9' : 'h-12 w-12'}`}><PiggyBank size={compact ? 18 : 24} aria-hidden /></span>
        <span className="min-w-0">
          <span id={compact ? 'support-title-c' : 'support-title'} className={`block font-bold leading-tight ${compact ? 'text-sm' : 'text-base'}`}>Підтримати StudySpace</span>
          {!compact && <span className="block text-sm text-mu mt-0.5">Якщо StudySpace допомагає тобі навчатися, ти можеш підтримати його подальший розвиток.</span>}
        </span>
      </a>
      {!compact && (
        <>
          <p className="mt-3 text-xs text-mu">Дякуємо! Підтримка добровільна: оплата відбувається на сторінці Monobank, StudySpace не збирає платіжних даних.</p>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-bg px-3 py-2.5"><span className="text-xs font-semibold text-mu">Номер банки</span><span className="ml-auto font-bold tabular-nums tracking-wide" data-testid="support-number">{SUPPORT_JAR_NUMBER}</span></div>
        </>
      )}
      <div className={`flex gap-2 flex-wrap ${compact ? 'mt-2' : 'mt-3'}`}>
        <a className="btn btn-p btn-sm flex-1" href={SUPPORT_JAR_URL} target="_blank" rel="noopener noreferrer" data-testid={compact ? 'support-btn-c' : 'support-btn'}>
          <Heart size={14} aria-hidden />Підтримати через Monobank<ExternalLink size={12} aria-hidden />
        </a>
        <button className="btn btn-sm" onClick={copy} data-testid={compact ? 'support-copy-c' : 'support-copy'}>Скопіювати номер</button>
      </div>
    </section>
  )
}
