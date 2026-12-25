const v = (n) => `rgb(var(--${n}) / <alpha-value>)`
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: { extend: {
    colors: { bg: v('bg'), card: v('card'), tx: v('tx'), mu: v('mu'), bd: v('bd'), pr: v('pr'), prt: v('prt'), ok: v('ok'), okb: v('okb'), er: v('er'), erb: v('erb'), wa: v('wa'), wab: v('wab') },
    fontFamily: { sans: ['"Onest Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
    keyframes: { up: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } } },
    animation: { up: 'up .18s ease-out' },
  } },
  plugins: [],
}
