import type { AllocationEmployeeRow, AllocationEmployeeStatus, AllocationPlanRow, AllocationShare } from './api'

/** Entwurf eines Zuteilungsstands im Formular; `percent` ist `null`, solange das Feld leer ist. */
export interface DraftShare {
  employeeId: number
  percent: number | null
}

/** Ein Stand im Entwurf: `edit` ändert einen bestehenden Stand (sein Beginn bleibt), `new` legt einen weiteren ab einem Datum an. `base` ist der Ausgangswert für „ungespeichert“. */
export interface Draft {
  mode: 'edit' | 'new'
  validFrom: string
  shares: DraftShare[]
  base: { validFrom: string; shares: DraftShare[] }
}

export interface Stand {
  validFrom: string
  shares: AllocationShare[]
}

/** Alle Stände eines Plans nach Beginn: frühere, der heute geltende und die kommenden. */
export function standsOf(plan: AllocationPlanRow): Stand[] {
  const current: Stand[] = plan.validFrom !== null && plan.shares.length > 0 ? [{ validFrom: plan.validFrom, shares: plan.shares }] : []
  return [...plan.earlier, ...current, ...plan.upcoming].map((s) => ({ validFrom: s.validFrom, shares: s.shares })).sort((a, b) => a.validFrom.localeCompare(b.validFrom))
}

const toShares = (shares: AllocationShare[]): DraftShare[] => shares.map((s) => ({ employeeId: s.employeeId, percent: s.percent }))

/** Entwurf zum Ändern eines bestehenden Stands. */
export function editDraft(stand: Stand): Draft {
  const shares = toShares(stand.shares)
  return { mode: 'edit', validFrom: stand.validFrom, shares, base: { validFrom: stand.validFrom, shares: shares.map((x) => ({ ...x })) } }
}

const addDay = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + 1))
  return next.toISOString().slice(0, 10)
}

/**
 * Entwurf für einen weiteren Stand: Beginn heute (im Plan-Zeitraum, nicht auf einem bestehenden Stand), Anteile vom zuletzt
 * davor geltenden Stand, damit nur die Änderung (z. B. Wechsel von A auf B) einzutragen ist. Der erste Stand beginnt mit dem Plan.
 */
export function newDraft(plan: AllocationPlanRow, today: string): Draft {
  const stands = standsOf(plan)
  if (stands.length === 0) return { mode: 'new', validFrom: plan.start, shares: [], base: { validFrom: plan.start, shares: [] } }
  const taken = new Set(stands.map((s) => s.validFrom))
  let date = today < plan.start ? plan.start : today > plan.end ? plan.end : today
  while (taken.has(date) && date < plan.end) date = addDay(date)
  const before = [...stands].reverse().find((s) => s.validFrom <= date) ?? stands[0]
  const shares = toShares(before.shares)
  return { mode: 'new', validFrom: date, shares, base: { validFrom: date, shares: shares.map((x) => ({ ...x })) } }
}

/** Beim Aufklappen: bestehender Stand von heute (sonst der nächste kommende), ohne Stand der erste Stand. */
export function openDraft(plan: AllocationPlanRow, today: string): Draft {
  const stands = standsOf(plan)
  if (stands.length === 0) return newDraft(plan, today)
  const current = [...stands].reverse().find((s) => s.validFrom <= today) ?? stands[0]
  return editDraft(current)
}

export const sumPercent = (shares: DraftShare[]) => shares.reduce((sum, s) => sum + (s.percent ?? 0), 0)

/** Anteil in Minuten (ganze Minuten). */
export const shareMinutes = (weeklyMinutes: number, percent: number) => Math.round((weeklyMinutes * percent) / 100)

/** Ganze Prozent gleichmäßig auf `count` Personen; ein Rest geht an die ersten Zeilen (3 → 34/33/33). */
export function equalPercents(count: number): number[] {
  if (count <= 0) return []
  const base = Math.floor(100 / count)
  const rest = 100 - base * count
  return Array.from({ length: count }, (_, i) => base + (i < rest ? 1 : 0))
}

/** Setzt die Differenz zu 100 % in die Zeile `index` (mindestens 1, höchstens 100). */
export function fillRest(shares: DraftShare[], index: number): DraftShare[] {
  const others = shares.reduce((sum, s, i) => (i === index ? sum : sum + (s.percent ?? 0)), 0)
  const rest = Math.min(100, Math.max(1, 100 - others))
  return shares.map((s, i) => (i === index ? { ...s, percent: rest } : s))
}

/**
 * Fügt eine Person hinzu. Ist noch etwas zu verteilen, bekommt sie den Rest; sind schon 100 % (oder mehr) verteilt, startet sie mit 1 % und
 * nimmt dieses Prozent der Person mit dem größten Anteil ab, damit die Summe gültig bleibt.
 */
export function addShare(shares: DraftShare[], employeeId: number): DraftShare[] {
  const sum = shares.reduce((total, s) => total + (s.percent ?? 0), 0)
  if (sum < 100) return [...shares, { employeeId, percent: 100 - sum }]
  const overshoot = sum + 1 - 100
  let largest = -1
  shares.forEach((s, i) => {
    if (largest === -1 || (s.percent ?? 0) > (shares[largest].percent ?? 0)) largest = i
  })
  const reduced = shares.map((s, i) => (i === largest ? { ...s, percent: Math.max(1, (s.percent ?? 0) - overshoot) } : s))
  return [...reduced, { employeeId, percent: 1 }]
}

/** Laufende Hilfepläne zuerst, kommende darunter; innerhalb bleibt die gelieferte Reihenfolge (nach Klient:in). */
export const runningFirst = <T extends { phase: string }>(plans: T[]): T[] => [...plans].sort((a, b) => Number(a.phase === 'UPCOMING') - Number(b.phase === 'UPCOMING'))

/** Liest ein Prozentfeld: nur ganze Zahlen von 0 bis 100, sonst `null` (leer). */
export function parsePercent(text: string): number | null {
  const digits = text.replace(/\D/g, '')
  if (digits === '') return null
  return Math.min(100, Number(digits))
}

/** Ungespeicherte Änderungen: Beginn oder Anteile weichen vom Ausgangswert ab. */
export function isDirty(draft: Draft): boolean {
  if (draft.validFrom !== draft.base.validFrom || draft.shares.length !== draft.base.shares.length) return true
  return draft.shares.some((s) => draft.base.shares.find((b) => b.employeeId === s.employeeId)?.percent !== s.percent)
}

export interface Missing {
  key: string
  label: string
  field: string
}

/** Was noch fehlt, damit der Stand gespeichert werden kann; leer = speicherbar. */
export function missingOf(draft: Draft, plan: AllocationPlanRow, eligibleIds: ReadonlySet<number>, fieldPrefix: string): Missing[] {
  const missing: Missing[] = []
  if (draft.validFrom === '' || draft.validFrom < plan.start || draft.validFrom > plan.end) {
    missing.push({ key: 'date', label: 'Gültig ab im Plan-Zeitraum', field: `${fieldPrefix}-date` })
  }
  if (draft.mode === 'new' && standsOf(plan).some((st) => st.validFrom === draft.validFrom)) {
    missing.push({ key: 'duplicate', label: 'Datum ohne bestehenden Stand', field: `${fieldPrefix}-date` })
  }
  if (draft.shares.length === 0) {
    missing.push({ key: 'persons', label: 'Person', field: `${fieldPrefix}-add` })
    return missing
  }
  if (draft.shares.some((s) => (s.percent ?? 0) < 1)) {
    const first = draft.shares.find((s) => (s.percent ?? 0) < 1)
    missing.push({ key: 'percent', label: 'Anteil von mindestens 1 %', field: `${fieldPrefix}-percent-${first?.employeeId}` })
  }
  const sum = sumPercent(draft.shares)
  if (sum !== 100) {
    missing.push({ key: 'sum', label: sum < 100 ? `${100 - sum} % zu verteilen` : `${sum - 100} % zu viel`, field: `${fieldPrefix}-percent-${draft.shares[0].employeeId}` })
  }
  // Beim Ändern eines bestehenden Stands bleiben unveränderte Anteile gültig, auch wenn die Person inzwischen kein Kontingent mehr hat.
  const unchanged = (s: DraftShare) => draft.mode === 'edit' && draft.base.shares.some((b) => b.employeeId === s.employeeId && b.percent === s.percent)
  const ineligible = draft.shares.find((s) => !eligibleIds.has(s.employeeId) && !unchanged(s))
  if (ineligible) {
    missing.push({ key: 'eligible', label: 'Person ohne gültiges Kontingent entfernen', field: `${fieldPrefix}-row-${ineligible.employeeId}` })
  }
  return missing
}

/** Status einer Person aus Differenz und Schwelle (wie im Backend): ab der Schwelle übrig bzw. überschritten. */
export function employeeStatus(difference: number, threshold: number): AllocationEmployeeStatus {
  if (difference > 0 && difference >= threshold) return 'FREE'
  if (difference < 0 && -difference >= threshold) return 'OVER'
  return 'OK'
}

/** Wirkt der Entwurf schon im heutigen Stand? Nur bei laufendem Plan, mit Beginn ab dem geltenden Stand und höchstens heute. */
export function takesEffectToday(draft: Draft, plan: AllocationPlanRow, today: string): boolean {
  return plan.phase === 'ACTIVE' && draft.validFrom <= today && (plan.validFrom === null || draft.validFrom >= plan.validFrom)
}

export interface LiveEmployeeRow extends AllocationEmployeeRow {
  /** Die Zahlen enthalten ungespeicherte Änderungen. */
  hasDraft: boolean
}

/**
 * Mitarbeiterzeilen des Panels mit den ungespeicherten Entwürfen: je Entwurf, der heute schon gelten würde, wird der
 * Anteil gegenüber dem gespeicherten Stand zu- oder abgezogen. Status mit Schwelle und Vergleichsbasis wie im Backend.
 */
export function withDrafts(
  rows: AllocationEmployeeRow[],
  plans: AllocationPlanRow[],
  drafts: ReadonlyMap<number, Draft>,
  today: string,
  factorApplied: boolean,
  threshold: number,
  nameOf: (employeeId: number) => { firstName: string; lastName: string } | undefined,
): LiveEmployeeRow[] {
  const approved = new Map<number, number>()
  const planned = new Map<number, number>()
  const touched = new Set<number>()
  for (const plan of plans) {
    const draft = drafts.get(plan.assistancePlanId)
    if (!draft || !isDirty(draft) || !takesEffectToday(draft, plan, today)) continue
    const saved = new Map<number, number>(plan.shares.map((s: AllocationShare) => [s.employeeId, s.percent]))
    const ids = new Set<number>([...saved.keys(), ...draft.shares.map((s) => s.employeeId)])
    for (const id of ids) {
      const now = draft.shares.find((s) => s.employeeId === id)?.percent ?? 0
      const delta = now - (saved.get(id) ?? 0)
      if (delta === 0) continue
      touched.add(id)
      approved.set(id, (approved.get(id) ?? 0) + (plan.approvedWeeklyMinutes * delta) / 100)
      planned.set(id, (planned.get(id) ?? 0) + (plan.plannedWeeklyMinutes * delta) / 100)
    }
  }
  const byId = new Map(rows.map((r) => [r.employeeId, r]))
  for (const id of touched) {
    if (byId.has(id)) continue
    const name = nameOf(id)
    byId.set(id, {
      employeeId: id,
      firstName: name?.firstName ?? '',
      lastName: name?.lastName ?? '',
      archived: false,
      contingentWeeklyMinutes: 0,
      allocatedApprovedWeeklyMinutes: 0,
      allocatedPlannedWeeklyMinutes: 0,
      differenceWeeklyMinutes: 0,
      status: 'OK',
    })
  }
  return [...byId.values()]
    .map((row): LiveEmployeeRow => {
      if (!touched.has(row.employeeId)) return { ...row, hasDraft: false }
      const allocatedApproved = Math.max(0, row.allocatedApprovedWeeklyMinutes + Math.round(approved.get(row.employeeId) ?? 0))
      const allocatedPlanned = Math.max(0, row.allocatedPlannedWeeklyMinutes + Math.round(planned.get(row.employeeId) ?? 0))
      const difference = row.contingentWeeklyMinutes - (factorApplied ? allocatedPlanned : allocatedApproved)
      return {
        ...row,
        allocatedApprovedWeeklyMinutes: allocatedApproved,
        allocatedPlannedWeeklyMinutes: allocatedPlanned,
        differenceWeeklyMinutes: difference,
        status: employeeStatus(difference, threshold),
        hasDraft: true,
      }
    })
    .sort((a, b) => a.lastName.localeCompare(b.lastName, 'de') || a.firstName.localeCompare(b.firstName, 'de'))
}

const monthLong = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const monthShort = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

function isoWeekOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d))
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7))
  return Math.ceil(((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
}

/** Beschriftung eines Zeitraums: „KW 51“, „Dezember 2026“ (kurz „Dez“), „Q4 2026“ oder „2026“. `start` ist der erste Tag des Zeitraums. */
export function periodLabel(start: string, granularity: 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR', short = false): string {
  const [y, m] = start.split('-').map(Number)
  if (granularity === 'YEAR') return String(y)
  if (granularity === 'WEEK') return `KW ${isoWeekOf(start)}`
  if (granularity === 'QUARTER') return `Q${Math.floor((m - 1) / 3) + 1} ${y}`
  return short ? monthShort[m - 1] : `${monthLong[m - 1]} ${y}`
}

/** Liegt `today` im Zeitraum? */
export const isCurrentPeriod = (p: { start: string; end: string }, today: string) => p.start <= today && today <= p.end

/** Beginn des Zeitraums, der `n` Zeiträume nach (oder vor) dem Zeitraum mit Beginn `start` liegt. */
export function shiftPeriods(start: string, granularity: 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR', n: number): string {
  const [y, m, d] = start.split('-').map(Number)
  const date = granularity === 'YEAR' ? new Date(Date.UTC(y + n, 0, 1)) : granularity === 'WEEK' ? new Date(Date.UTC(y, m - 1, d + 7 * n)) : new Date(Date.UTC(y, m - 1 + (granularity === 'MONTH' ? n : 3 * n), 1))
  return date.toISOString().slice(0, 10)
}
