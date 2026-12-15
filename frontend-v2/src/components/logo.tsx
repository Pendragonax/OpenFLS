import { useId } from 'react'
import { cn } from '@/lib/utils'

const ARC = 'M94 82 C118 21 181 0 235 26 C293 53 310 116 285 169 C277 186 264 201 248 211 C287 165 296 112 269 68 C232 8 143 14 99 84 Z'
const PERSON_1 = 'M14 258 V231 C14 195 44 173 81 173 C99 173 115 178 127 188 C107 202 98 220 97 231 C67 237 39 246 14 258Z'
const PERSON_2 = 'M104 228 C108 201 132 194 165 194 C198 194 220 211 222 229 C181 238 143 237 104 228Z'
const GROUND = 'M18 272 C65 238 109 235 156 241 C211 249 259 234 286 193 C270 244 230 265 178 266 C117 265 71 252 18 272Z'
const GROUND_LIGHT = 'M18 272 C65 238 109 235 156 241 C183 245 206 244 226 240 C193 257 160 254 126 253 C81 252 47 263 18 272Z'

/**
 * OpenFLS-Logo (zwei Menschen unter einer Uhr). Farben über `--logo-*` in `index.css`
 * (Hell und Dunkel). `mark` ist die flache Kleinversion ohne Zeiger (Seitenleiste, Menü),
 * `full` die volle Version mit Verlauf und Zeiger (Anmeldung). Dekorativ: der Name
 * steht daneben oder im `aria-label` des umgebenden Links.
 */
export function Logo({ variant = 'mark', className }: { variant?: 'mark' | 'full'; className?: string }) {
  const id = useId()
  const grad = (name: string) => `url(#${id}-${name})`
  const full = variant === 'full'
  return (
    <svg viewBox="0 0 320 290" aria-hidden focusable="false" className={cn('shrink-0', className)}>
      {full && (
        <defs>
          <linearGradient id={`${id}-arc`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--logo-arc-a)" />
            <stop offset="1" stopColor="var(--logo-arc-b)" />
          </linearGradient>
          <linearGradient id={`${id}-p1`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--logo-p1-a)" />
            <stop offset="1" stopColor="var(--logo-p1-b)" />
          </linearGradient>
          <linearGradient id={`${id}-p2`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--logo-p2-a)" />
            <stop offset="1" stopColor="var(--logo-p2-b)" />
          </linearGradient>
        </defs>
      )}
      <path d={ARC} fill={full ? grad('arc') : 'var(--logo-arc-a)'} />
      {full && (
        <>
          <path d="M197 42 V105 L244 109" fill="none" stroke="var(--logo-hand)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="197" cy="105" r="8" fill="var(--logo-hand)" />
          <path d="M263 121 h12" stroke="var(--logo-tick)" strokeWidth="7" strokeLinecap="round" />
        </>
      )}
      <circle cx="85" cy="131" r="34" fill={full ? grad('p1') : 'var(--logo-p1-a)'} />
      <path d={PERSON_1} fill={full ? grad('p1') : 'var(--logo-p1-a)'} />
      <circle cx="165" cy="164" r="33" fill={full ? grad('p2') : 'var(--logo-p2-a)'} />
      <path d={PERSON_2} fill={full ? grad('p2') : 'var(--logo-p2-a)'} />
      <path d={GROUND} fill={full ? grad('arc') : 'var(--logo-arc-a)'} />
      {full && <path d={GROUND_LIGHT} fill="var(--logo-hl)" />}
    </svg>
  )
}
