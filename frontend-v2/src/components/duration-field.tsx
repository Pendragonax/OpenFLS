/* eslint-disable jsx-a11y/role-supports-aria-props, jsx-a11y/no-noninteractive-element-interactions --
   Die Segmente setzen `role="spinbutton"` über das gemeinsame `common`-Objekt (das Lint sieht die Rolle nicht); die Gruppe fängt
   nur den Mausklick neben die Segmente ab, Tastatur läuft über die Segmente selbst. */
import * as React from 'react'
import { MAX_DURATION_MINUTES, clampDuration, splitDuration } from '@/lib/duration'
import { cn } from '@/lib/utils'

interface DurationFieldProps {
  /** `id` des Stunden-Segments; das `<label htmlFor>` des Formularfelds fokussiert es. */
  id: string
  /** Beschriftung fuer Screenreader, z. B. „Wochenzeit von“; die Segmente heissen „… Stunden“ / „… Minuten“. */
  label: string
  /** Gesamtminuten oder `null`, solange nichts eingegeben ist. */
  value: number | null
  onChange: (minutes: number | null) => void
  onBlur?: () => void
  /** Hoechstwert in Minuten. */
  max?: number
  invalid?: boolean
  disabled?: boolean
  /** Einheit hinter dem Feld; `h` fuer Dauern, `Uhr` fuer Uhrzeiten (zusammen mit `max={1439}`). */
  unit?: string
  'aria-describedby'?: string
  className?: string
}

const digitsOnly = (text: string) => text.replace(/\D/g, '')

function toTexts(value: number | null): { h: string; m: string } {
  if (value === null) return { h: '', m: '' }
  const { hours, minutes } = splitDuration(value)
  return { h: String(hours), m: String(minutes).padStart(2, '0') }
}

function toMinutes(h: string, m: string): number | null {
  if (h === '' && m === '') return null
  return Number(h || 0) * 60 + Number(m || 0)
}

/**
 * Dauer als zwei Segmente (`10 : 30 h`) in einem kompakten Feld, nach dem Muster der Zeitfelder von React Aria
 * und der Optik des Zeitfelds von shadcn (so breit wie der Inhalt, gemeinsamer Rand und Fokusring).
 * - Ein Klick irgendwo ins Feld fokussiert ein Segment (links von „Min.“ die Stunden, sonst die Minuten).
 * - Nur Ziffern; alles andere wird verworfen (auch beim Einfuegen). Mobil oeffnet sich die Zifferntastatur.
 * - Tab und Pfeil rechts/links wechseln das Segment; `:` `,` `.` Leertaste springen von Stunden zu Minuten;
 *   `2:30` (getippt oder eingefuegt) fuellt beide Segmente.
 * - Minuten springen bei 6–9 als erster Ziffer sofort auf zweistellig (`7` -> `07`), > 59 wird verworfen.
 * - Pfeil hoch/runter: Stunden ±1 h, Minuten ±1 min mit Uebertrag; Bild hoch/runter: ±10 h bzw. ±15 min;
 *   Pos1/Ende: Minimum/Maximum. Beim Verlassen wird normalisiert (`5` Minuten -> `05`).
 * - Jedes Segment ist ein `spinbutton` mit Wertebereich; Fehler: `invalid` + `aria-describedby`.
 */
export function DurationField({ id, label, value, onChange, onBlur, max = MAX_DURATION_MINUTES, invalid, disabled, unit = 'h', className, ...rest }: DurationFieldProps) {
  const [text, setText] = React.useState(() => toTexts(value))
  const [prevValue, setPrevValue] = React.useState(value)
  // Wert von aussen (z. B. Reset, Pfeiltasten): Anzeige angleichen, aber nicht waehrend der Eingabe ueberschreiben.
  if (value !== prevValue) {
    setPrevValue(value)
    if (toMinutes(text.h, text.m) !== value) setText(toTexts(value))
  }

  const hoursRef = React.useRef<HTMLInputElement>(null)
  const minutesRef = React.useRef<HTMLInputElement>(null)
  const maxHours = Math.floor(max / 60)

  function commit(h: string, m: string) {
    setText({ h, m })
    const total = toMinutes(h, m)
    const next = total === null ? null : clampDuration(total, max)
    setPrevValue(next)
    onChange(next)
  }

  function step(delta: number) {
    const next = clampDuration((toMinutes(text.h, text.m) ?? 0) + delta, max)
    const t = toTexts(next)
    commit(t.h, t.m)
  }

  /** Minuten-Text aus Ziffern: 6–9 als erste Ziffer -> `0d`, mehr als zwei Ziffern oder > 59 werden gekuerzt/verworfen. */
  function minutesText(digits: string): string {
    let value = digits
    if (value.length > 2) value = value.slice(-2)
    if (value.length === 1 && Number(value) > 5) return `0${value}`
    if (value.length === 2 && Number(value) > 59) return value.slice(-1)
    return value
  }

  function hoursText(digits: string): string {
    const trimmed = digits.slice(0, 4).replace(/^0+(?=\d)/, '')
    return trimmed !== '' && Number(trimmed) > maxHours ? String(maxHours) : trimmed
  }

  function onHoursChange(raw: string) {
    // Mit Trenner (`2:30` getippt oder eingefuegt): links Stunden, rechts Minuten.
    const separator = raw.search(/[:,.\s]/)
    if (separator >= 0) {
      const rest = digitsOnly(raw.slice(separator + 1))
      commit(hoursText(digitsOnly(raw.slice(0, separator))), rest === '' ? text.m : minutesText(rest))
      minutesRef.current?.focus()
      return
    }
    const digits = digitsOnly(raw)
    commit(hoursText(digits), text.m)
    if (digits.length >= 4) minutesRef.current?.focus()
  }

  function onMinutesChange(raw: string) {
    const separator = raw.search(/[:,.\s]/)
    if (separator >= 0 && digitsOnly(raw.slice(0, separator)) !== '') {
      commit(hoursText(digitsOnly(raw.slice(0, separator))), minutesText(digitsOnly(raw.slice(separator + 1))))
      return
    }
    commit(text.h, minutesText(digitsOnly(raw)))
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>, segment: 'h' | 'm') {
    const input = event.currentTarget
    const stepSize = segment === 'h' ? 60 : 1
    const page = segment === 'h' ? 600 : 15
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault()
        return step(stepSize)
      case 'ArrowDown':
        event.preventDefault()
        return step(-stepSize)
      case 'PageUp':
        event.preventDefault()
        return step(page)
      case 'PageDown':
        event.preventDefault()
        return step(-page)
      case 'Home':
        event.preventDefault()
        return segment === 'h' ? commit('0', text.m) : commit(text.h, '00')
      case 'End':
        event.preventDefault()
        return segment === 'h' ? commit(String(maxHours), text.m) : commit(text.h, '59')
      case 'ArrowRight':
        if (segment === 'h' && input.selectionEnd === input.value.length) {
          event.preventDefault()
          minutesRef.current?.focus()
        }
        return
      case 'ArrowLeft':
        if (segment === 'm' && input.selectionStart === 0) {
          event.preventDefault()
          hoursRef.current?.focus()
        }
        return
      case 'Backspace':
        if (segment === 'm' && input.value === '') hoursRef.current?.focus()
    }
  }

  function normalize() {
    const h = text.h.replace(/^0+(?=\d)/, '')
    const m = text.m === '' ? (h === '' ? '' : '00') : text.m.padStart(2, '0')
    if (h !== text.h || m !== text.m) commit(h, m)
  }

  const total = toMinutes(text.h, text.m)
  const common = {
    type: 'text',
    role: 'spinbutton',
    inputMode: 'numeric',
    autoComplete: 'off',
    disabled,
    'aria-invalid': invalid || undefined,
    'aria-describedby': rest['aria-describedby'],
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.currentTarget.select(),
    onClick: (e: React.MouseEvent<HTMLInputElement>) => e.currentTarget.select(),
    className:
      'h-7 min-w-0 rounded-sm bg-transparent text-center text-base tabular-nums outline-none placeholder:text-muted-foreground focus:bg-primary/10 md:h-6 md:text-sm',
  } as const

  // Klick irgendwo in die Flaeche (auch auf Doppelpunkt, „h“ oder den Rand) fokussiert das naechste Segment.
  function focusFromClick(event: React.MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).tagName === 'INPUT' || disabled) return
    event.preventDefault()
    const minutesLeft = minutesRef.current?.getBoundingClientRect().left ?? 0
    ;(event.clientX > minutesLeft ? minutesRef : hoursRef).current?.focus()
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        // So breit wie der Inhalt (wie das Zeitfeld bei shadcn), Fokusring am ganzen Feld.
        'inline-flex h-11 w-fit cursor-text items-center gap-0.5 rounded-md border border-input bg-card px-2.5 shadow-xs md:h-9',
        'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
        invalid && 'border-destructive ring-destructive/20',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      onMouseDown={focusFromClick}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          normalize()
          onBlur?.()
        }
      }}
    >
      <input
        {...common}
        id={id}
        ref={hoursRef}
        value={text.h}
        placeholder="––"
        aria-label={`${label} Stunden`}
        aria-valuemin={0}
        aria-valuemax={maxHours}
        aria-valuenow={text.h === '' ? undefined : Number(text.h)}
        aria-valuetext={text.h === '' ? 'leer' : `${Number(text.h)} Stunden`}
        style={{ width: `${Math.max(2, text.h.length) + 0.5}ch` }}
        onChange={(e) => onHoursChange(e.target.value)}
        onKeyDown={(e) => onKeyDown(e, 'h')}
      />
      <span className="text-muted-foreground" aria-hidden>
        :
      </span>
      <input
        {...common}
        ref={minutesRef}
        value={text.m}
        placeholder="––"
        aria-label={`${label} Minuten`}
        aria-valuemin={0}
        aria-valuemax={59}
        aria-valuenow={text.m === '' ? undefined : Number(text.m)}
        aria-valuetext={text.m === '' ? 'leer' : `${Number(text.m)} Minuten`}
        style={{ width: '2.5ch' }}
        onChange={(e) => onMinutesChange(e.target.value)}
        onKeyDown={(e) => onKeyDown(e, 'm')}
      />
      <span className="pl-1 text-sm text-muted-foreground" aria-hidden>
        {unit}
      </span>
      {/* Gesamtwert fuer Screenreader, nicht sichtbar */}
      <span className="sr-only" aria-live="polite">
        {total === null ? '' : `${Math.floor(total / 60)} Stunden ${total % 60} Minuten`}
      </span>
    </div>
  )
}
