/** Копіювання тексту: сучасний API, а за його відсутності (або заборони) — запасний варіант через textarea. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true } } catch { /* пробуємо запасний шлях */ }
  try {
    const a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'
    document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok
  } catch { return false }
}
