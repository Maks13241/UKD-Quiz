/** OCR скриншотів (Tesseract.js, безкоштовно). Мовні дані й рушій лежать у public/ocr — працює без CDN і без реєстрації. */
export interface OcrLine { t: string; n: number; b: number; h: number; g: number; r: number; im: string; gp: number; y: number; hh: number }
type W = { recognize: (img: any) => Promise<any>; terminate: () => Promise<any> }
let worker: Promise<W> | null = null
let onProg: (p: number) => void = () => {}
const url = (p: string) => new URL(import.meta.env.BASE_URL + p, document.baseURI).href.replace(/\/$/, '')

async function getWorker(): Promise<W> {
  return (worker ??= (async () => {
    const { createWorker } = await import('tesseract.js')
    return (await createWorker(['ukr', 'eng'], 1, {
      workerPath: url('ocr/worker.min.js'), corePath: url('ocr/core'), langPath: url('ocr/lang'), gzip: true,
      logger: (m: any) => { if (m.status === 'recognizing text') onProg(Math.round(m.progress * 100)) },
    })) as unknown as W
  })().catch((e) => { worker = null; throw e }))
}
export async function disposeOcr() { if (worker) { const w = await worker; worker = null; await w.terminate() } }

const loadImg = (f: File) => new Promise<HTMLImageElement>((res, rej) => { const u = URL.createObjectURL(f); const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i) }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')) }; i.src = u })

/** Колір «чорнила» в рядку: зелений/червоний текст чи фон, жовте виділення. Працює і для темних скриншотів. */
function inkColors(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const W = ctx.canvas.width, H = ctx.canvas.height
  const X = Math.max(0, Math.floor(x0)), Y = Math.max(0, Math.floor(y0)), w = Math.min(W - X, Math.ceil(x1 - x0)), h = Math.min(H - Y, Math.ceil(y1 - y0))
  if (w < 2 || h < 2) return { g: false, r: false, hl: false }
  const d = ctx.getImageData(X, Y, w, h).data, hist = new Map<number, number>()
  for (let k = 0; k < d.length; k += 4) { const key = (d[k] >> 5) * 64 + (d[k + 1] >> 5) * 8 + (d[k + 2] >> 5); hist.set(key, (hist.get(key) || 0) + 1) }
  let bk = 0, bn = -1; hist.forEach((n, k) => { if (n > bn) { bn = n; bk = k } })
  const br = ((bk >> 6) << 5) + 16, bg = (((bk >> 3) & 7) << 5) + 16, bb = ((bk & 7) << 5) + 16
  let g = 0, r = 0
  for (let k = 0; k < d.length; k += 4) {
    const R = d[k], G = d[k + 1], B = d[k + 2]
    if (Math.abs(R - br) + Math.abs(G - bg) + Math.abs(B - bb) < 110) continue
    if (G > R + 25 && G > B + 25) g++; else if (R > G + 50 && R > B + 50) r++
  }
  const bgG = bg > br + 30 && bg > bb + 30, bgR = br > bg + 50 && br > bb + 50, bgY = br > 180 && bg > 170 && bb < 150
  return { g: bgG || (g >= 12 && g > 2 * r), r: bgR || (r >= 12 && r > 2 * g), hl: bgY }
}

const MARK = /^(?:[✓✔☑√✅]|\+)\s*/
const BULLET_JUNK = /^(?:[(\[]?(?:[OoОо0QG]{1,2}|[©®○●◯◉•°])[)\]]?)\s+(?=\S)/
const QNUM = /^\s*(?:(?:питання|question|завдання)\s*№?\s*\d+\s*[.:)]?|№?\s*\d{1,3}\s*[.)](?!\d))/i
const OPT = /^\s*(?:(?:[(\[]?[A-Ha-hА-Жа-ж](?:[)\]]\s*|\.\s+))|[•○●□■◦▪‣–—-](?:\s+|$)|\*\s+|o(?:\s+|$))/

/** Один скриншот → рядки у форматі, який розуміє парсер документів. */
export async function ocrImage(f: File, progress: (p: number) => void): Promise<{ lines: OcrLine[]; preview: string; synthetic: boolean; doc: boolean }> {
  const img = await loadImg(f)
  let k = 1; const m = Math.max(img.width, img.height); if (m < 1400) k = Math.min(2.5, 1400 / m); else if (m > 2600) k = 2600 / m
  const orig = document.createElement('canvas'); orig.width = Math.round(img.width * k); orig.height = Math.round(img.height * k)
  const oc = orig.getContext('2d', { willReadFrequently: true })!; oc.fillStyle = '#fff'; oc.fillRect(0, 0, orig.width, orig.height); oc.drawImage(img, 0, 0, orig.width, orig.height)
  // темна тема → інвертуємо копію для OCR
  const px = oc.getImageData(0, 0, orig.width, orig.height).data; let lum = 0, cnt = 0
  for (let i = 0; i < px.length; i += 64) { lum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; cnt++ }
  const dark = lum / cnt < 115
  // Підготовка для OCR: канал «яскравості» береться так, щоб кольоровий текст (зелений/червоний) лишався контрастним; темна тема інвертується.
  const prep = document.createElement('canvas'); prep.width = orig.width; prep.height = orig.height
  const pc = prep.getContext('2d', { willReadFrequently: true })!, pi = oc.getImageData(0, 0, orig.width, orig.height), pd = pi.data
  for (let i = 0; i < pd.length; i += 4) { const v = dark ? 255 - Math.max(pd[i], pd[i + 1], pd[i + 2]) : Math.min(pd[i], pd[i + 1], pd[i + 2]); pd[i] = pd[i + 1] = pd[i + 2] = v }
  let lo = 255, hi = 0; for (let i = 0; i < pd.length; i += 16) { if (pd[i] < lo) lo = pd[i]; if (pd[i] > hi) hi = pd[i] }
  const sc = hi > lo ? 255 / (hi - lo) : 1; for (let i = 0; i < pd.length; i += 4) { const v = Math.max(0, Math.min(255, (pd[i] - lo) * sc)); pd[i] = pd[i + 1] = pd[i + 2] = v }
  pc.putImageData(pi, 0, 0)
  const pv = document.createElement('canvas'); const pk = Math.min(1, 700 / orig.width); pv.width = Math.round(orig.width * pk); pv.height = Math.round(orig.height * pk); pv.getContext('2d')!.drawImage(orig, 0, 0, pv.width, pv.height)
  onProg = progress
  const { data } = await (await getWorker()).recognize(prep)
  const W = orig.width
  interface RL { t: string; x0: number; y0: number; x1: number; y1: number; conf: number; mark: boolean }
  const rl: RL[] = ((data.lines || []) as any[]).map((l) => {
    let t = String(l.text || '').replace(/\s+/g, ' ').trim().replace(/(?<=[а-яіїє])\s6\s(?=[а-яіїє])/gi, ' б ').replace(/(?<=[а-яіїє])\s3\s(?=[а-яіїє]{2,})/gi, ' з '), mark = false
    const mm = MARK.exec(t); if (mm && t.length > mm[0].length) { mark = true; t = t.slice(mm[0].length) }
    if (!OPT.test(t) && !QNUM.test(t)) { const j = BULLET_JUNK.exec(t); if (j) t = 'o ' + t.slice(j[0].length) }
    return { t, x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1, conf: l.confidence ?? 0, mark }
  }).filter((l) => l.t.length > 0)
  const hOf = (l: RL) => Math.max(1, l.y1 - l.y0)
  const cwOf = (l: RL) => (l.x1 - l.x0) / Math.max(1, l.t.length)
  if (import.meta.env.DEV || (globalThis as any).__ocrDebugOn) (globalThis as any).__ocrDebug = rl.map((l) => ({ t: l.t, y0: Math.round(l.y0), y1: Math.round(l.y1), x0: Math.round(l.x0), x1: Math.round(l.x1), cw: +((l.x1 - l.x0) / Math.max(1, l.t.length)).toFixed(1), c: Math.round(l.conf) }))

  /** Вирізка смуги зі скриншота (без кольору — щоб не підказувати відповідь), завжди «темне на світлому». */
  const crop = (x0: number, y0: number, x1: number, y1: number): string => {
    const X = Math.max(0, Math.floor(x0)), Y = Math.max(0, Math.floor(y0)), w = Math.min(prep.width - X, Math.ceil(x1 - x0)), h = Math.min(prep.height - Y, Math.ceil(y1 - y0))
    if (w < 6 || h < 6) return ''
    const pcx = prep.getContext('2d', { willReadFrequently: true })!, id = pcx.getImageData(X, Y, w, h), d = id.data
    let lo = 255, hi = 0, x2 = -1, y2 = -1, xa = w, ya = h
    for (let i = 0; i < d.length; i += 4) { const v = d[i]; if (v < lo) lo = v; if (v > hi) hi = v }
    if (hi - lo < 40) return ''
    const thr = (lo + hi) / 2
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { if (d[(yy * w + xx) * 4] < thr) { if (xx < xa) xa = xx; if (xx > x2) x2 = xx; if (yy < ya) ya = yy; if (yy > y2) y2 = yy } }
    if (x2 < 0) return ''
    const cw = x2 - xa + 1 + 12, ch = y2 - ya + 1 + 12, c = document.createElement('canvas'); c.width = cw; c.height = ch
    const cx = c.getContext('2d')!; cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); cx.putImageData(id, 6 - xa, 6 - ya, xa, ya, x2 - xa + 1, y2 - ya + 1)
    return c.toDataURL(cw * ch < 90000 ? 'image/png' : 'image/jpeg', 0.85)
  }

  // ---------- 1. Якорі варіантів: маркери (o, •, А), Б)…) або «бейджі» А Б В Г ----------
  let anchors = rl.map((l, i) => (OPT.test(l.t) && !QNUM.test(l.t) ? i : -1)).filter((i) => i >= 0)
  if (anchors.length < 2) {
    const cyr = rl.some((l) => /^[(\[©®]?\s*[БГДбгд][)\].:]?(\s|$)/.test(l.t))
    const LET = cyr ? 'АБВГДЕ' : 'ABCDEF', fix = (c: string) => { c = c.toUpperCase(); return (cyr ? ({ A: 'А', B: 'В', E: 'Е', R: 'Г', T: 'Г', '6': 'Б' } as Record<string, string>) : ({ 'А': 'A', 'В': 'B', 'Е': 'E', 'С': 'C' } as Record<string, string>))[c] || c }
    let want = 0; const found: number[] = []
    rl.forEach((l, i) => {
      if (want >= LET.length) return
      const m = /^[(\[©®]?\s*([A-Za-zА-Яа-яІіЇї])[)\].:]?(?:\s+(.*))?$/.exec(l.t); if (!m) return
      const li = LET.indexOf(fix(m[1])); if (li < want || li > want + 1) return; want = li
      if (m[2] && /^[a-zа-яіїє]/.test(m[2]) && want === 0 && QNUM.test(rl[i - 1]?.t || '')) return
      l.t = LET[want] + ') ' + (m[2] || ''); found.push(i); want++
    })
    if (found.length >= 2) anchors = found
  }
  const lines: OcrLine[] = []; let synthetic = false
  const colorOf = (l: RL, h: number) => inkColors(oc, Math.max(0, l.x0 - 8), l.y0 - h * 0.25, W, l.y1 + h * 0.25)
  const mk = (t: string, c: { g: boolean; r: boolean; hl: boolean }, l: RL | null, mark = false, im = '', gp = 0): OcrLine => {
    const n = Math.max(1, t.replace(/\s/g, '').length)
    return { t, n, b: 0, h: c.hl ? n : 0, g: mark || c.g ? n : 0, r: c.r ? n : 0, im, gp, y: l ? l.y0 : 0, hh: l ? hOf(l) : 0 }
  }
  const hasQ = rl.filter((l) => QNUM.test(l.t)).length >= 2
  if (hasQ) {
    // Скриншот сторінки документа з кількома питаннями: питання — крупніший/жирніший шрифт, варіанти — решта рядків блоку.
    const none = { g: false, r: false, hl: false }, qi = rl.map((l, i) => (QNUM.test(l.t) ? i : -1)).filter((i) => i >= 0)
    const addOpts = (opts: RL[]) => {
      const gaps = opts.slice(1).map((l, i) => l.y0 - opts[i].y1), M = [...gaps].sort((x, y) => x - y)[Math.floor(gaps.length / 2)] || 0
      let lastEnd = -1
      opts.forEach((l, i) => {
        const plain = l.t.replace(/^o(\s+|$)/, '')
        if (i > 0 && M > 0 && gaps[i - 1] < 0.55 * M && !/^o(\s|$)/.test(l.t) && lastEnd >= 0) { lines[lastEnd].t += ' ' + plain; lines[lastEnd].n += plain.replace(/\s/g, '').length; return }
        const h = hOf(l), c = inkColors(oc, Math.max(0, l.x0 - 40 * (h / 14)), l.y0 - h * 0.25, W, l.y1 + h * 0.25)
        const wordy = /[A-Za-zА-Яа-яІіЇїЄєҐґ]{4,}/.test(plain) && plain.length > 3 && l.conf >= 65
        lines.push(mk('o ' + plain, c, l, l.mark, wordy ? '' : crop(l.x0 + (/^o\s/.test(l.t) ? 34 * (h / 14) : 0), l.y0 - h * 0.45, W, l.y1 + h * 0.45)))
        lastEnd = lines.length - 1
      })
    }
    // рядки-варіанти на початку знімка належать останньому питанню попередньої сторінки
    const pre = rl.slice(0, qi[0])
    if (pre.length && (/^o(\s|$)/.test(pre[0].t) || pre[0].x0 >= rl[qi[0]].x0)) addOpts(pre.filter((l) => l.t.length > 1 || /^o$/.test(l.t)))
    qi.forEach((st, bi) => {
      const end = bi + 1 < qi.length ? qi[bi + 1] : rl.length, first = rl[st]; let e = st
      while (e + 1 < end) { const x = rl[e], y = rl[e + 1]; if (cwOf(y) >= 0.82 * cwOf(first) && cwOf(y) <= 1.3 * cwOf(first) && y.y0 - x.y1 <= 1.2 * Math.max(hOf(x), hOf(y), 20) && !/^o(\s|$)/.test(y.t)) e++; else break }
      const ql = rl.slice(st, e + 1), susp = ql.some((l) => l.conf < 85 || /[^A-Za-zА-Яа-яІіЇїЄєҐґ0-9\s.,;:!?()\[\]{}'"«»—–\-+=%/*<>_…’№°]/.test(l.t))
      ql.forEach((l, k) => {
        let im = ''
        if (susp) { const m = QNUM.exec(l.t), fr = k === 0 && m ? Math.min(0.5, m[0].length / l.t.length) : 0; im = crop(l.x0 + fr * (l.x1 - l.x0) - 4, l.y0 - hOf(l) * 0.35, l.x1 + 6, l.y1 + hOf(l) * 0.35) }
        lines.push(mk(l.t, none, l, false, im, susp ? 1 : 0))
      })
      addOpts(rl.slice(e + 1, end))
    })
  } else
  if (anchors.length >= 2) {
    const used: number[] = [], tight = (a: RL, b: RL) => b.y0 - a.y1 <= 0.95 * Math.max(hOf(a), hOf(b), 28) && cwOf(b) / cwOf(a) > 0.72 && cwOf(b) / cwOf(a) < 1.4
    let start = 0
    if (!hasQ) {                                     // один скриншот = одне питання: шукаємо блок питання над першим варіантом
      let q0 = Math.max(0, anchors[0] - 1); while (q0 > 0 && tight(rl[q0 - 1], rl[q0])) q0--
      start = q0
    }
    const endOf0 = (ai: number) => { // кінець варіанта: лише тісно розташовані рядки-продовження
      let e = anchors[ai]; const lim = ai + 1 < anchors.length ? anchors[ai + 1] : rl.length
      while (e + 1 < lim && tight(rl[e], rl[e + 1]) && !QNUM.test(rl[e + 1].t)) e++
      return e
    }
    {
      const cov = new Set<number>(); anchors.forEach((a0, k0) => { let e = a0; cov.add(e); const lim = k0 + 1 < anchors.length ? anchors[k0 + 1] : rl.length; while (e + 1 < lim && tight(rl[e], rl[e + 1]) && !QNUM.test(rl[e + 1].t)) { e++; cov.add(e) } })
      const extra: number[] = []; for (let i = anchors[0] + 1; i < anchors[anchors.length - 1]; i++) if (!cov.has(i)) extra.push(i)
      extra.forEach((i) => { rl[i].t = 'o ' + rl[i].t.replace(/^o\s+/, '') }); anchors = [...anchors, ...extra].sort((a, b) => a - b)
    }
    const endOf = (ai: number) => { // кінець варіанта: лише тісно розташовані рядки-продовження
      let e = anchors[ai]; const lim = ai + 1 < anchors.length ? anchors[ai + 1] : rl.length
      while (e + 1 < lim && tight(rl[e], rl[e + 1]) && !QNUM.test(rl[e + 1].t)) e++
      return e
    }
    void endOf0
    const qLines = !hasQ ? rl.slice(start, anchors[0]) : []
    const suspicious = qLines.some((l) => l.conf < 85 || /[^A-Za-zА-Яа-яІіЇїЄєҐґ0-9\s.,;:!?()\[\]{}'"«»—–\-+=%/*<>_…’№°]/.test(l.t))
    if (!hasQ) {
      if (!qLines.length) lines.push(mk('1. (питання на скриншоті — перевірте)', { g: false, r: false, hl: false }, null))
      qLines.forEach((l, k) => { const base = QNUM.test(l.t) ? l.t.replace(QNUM, '').replace(/^\s*[.)]?\s*/, '') : l.t, t = k === 0 ? '1. ' + base : base; lines.push(mk(t, { g: false, r: false, hl: false }, l, false, suspicious ? crop(l.x0 - 4, l.y0 - hOf(l) * 0.35, l.x1 + 6, l.y1 + hOf(l) * 0.35) : '', suspicious ? 1 : 0)) })
    } else rl.slice(0, anchors[0]).forEach((l) => { lines.push(mk(l.t, { g: false, r: false, hl: false }, l)); used.push(0) })
    anchors.forEach((ai, k) => {
      const a = rl[ai], e = endOf(k), h = hOf(a), rest = a.t.replace(OPT, '').trim()
      const next = k + 1 < anchors.length ? rl[anchors[k + 1]] : null
      const wordy = /[A-Za-zА-Яа-яІіЇїЄєҐґ]{4,}/.test(rest) && rest.length > 3 && Math.min(...rl.slice(ai, e + 1).map((x) => x.conf)) >= 65
      const top = k === 0 ? a.y0 - h * 1.2 : rl[endOf(k - 1)].y1 + 2, bot = next ? Math.min(next.y0 - 2, rl[e].y1 + h * 0.9) : rl[e].y1 + h * 0.6
      const band = { x0: Math.max(0, a.x1 + (rest ? 0 : 4)), y0: Math.max(top, a.y0 - h * 0.6), x1: W, y1: Math.max(bot, a.y1 + h * 0.3) }
      const c = inkColors(oc, Math.max(0, a.x0 - 8), a.y0 - h * 0.3, W, Math.max(rl[e].y1 + h * 0.3, a.y1 + h * 0.3))
      lines.push(mk(a.t, c, a, a.mark, wordy ? '' : crop(band.x0, band.y0, band.x1, band.y1)))
      for (let j = ai + 1; j <= e; j++) lines.push(mk(rl[j].t, { g: false, r: false, hl: false }, rl[j]))
    })
    if (hasQ) { const last = endOf(anchors.length - 1); rl.slice(last + 1).forEach((l) => lines.push(mk(l.t, { g: false, r: false, hl: false }, l))) }
  } else {
    // Позначок варіантів не знайдено → визначаємо варіанти за відступами між рядками (потребує перевірки).
    rl.forEach((l) => lines.push(mk(l.t, inkColors(oc, l.x0, l.y0, l.x1, l.y1), l, l.mark)))
    if (lines.length >= 3) {
      const gaps = rl.slice(1).map((l, i) => l.y0 - rl[i].y1), med = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] || 1
      let qEnd = 0; while (qEnd + 1 < lines.length - 1 && gaps[qEnd] <= Math.max(med, hOf(rl[qEnd]) * 0.45) && rl[qEnd + 1] && hOf(rl[qEnd + 1]) >= hOf(rl[qEnd]) * 0.9 && qEnd < 3) qEnd++
      if (lines.length - qEnd - 1 >= 2) { for (let i = qEnd + 1; i < lines.length; i++) lines[i].t = 'o ' + lines[i].t; synthetic = true }
    }
    if (lines.length && !lines.some((l) => QNUM.test(l.t))) lines[0].t = '1. ' + lines[0].t
  }
  return { lines, preview: pv.toDataURL('image/jpeg', 0.7), synthetic, doc: hasQ }
}
