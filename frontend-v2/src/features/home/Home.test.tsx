import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { server } from '@/test/server'
import type { ClientTaskItem } from '@/features/clients/taskApi'
import type { InstitutionDashboard } from '@/features/institutions/api'
import type { ServiceListItem } from '@/features/services/api'
import { toDateString } from '@/lib/time'
import type { CalendarPeriod, ClientFavorite, FavoritePlan } from './api'
import type { EmployeeAllocationInstitution, EmployeeCoverageInstitution } from '@/features/allocations/api'
import { MyAllocationsPanel } from '@/features/allocations/MyAllocationsPanel'
import { buildFavoriteRows } from './favorites'
import { HomePage } from './HomePage'
import { summarize } from './hours'
import { dueTasks, dueText } from './today'

const inDays = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return toDateString(d)
}

const task = (over: Partial<ClientTaskItem>): ClientTaskItem => ({
  id: 1,
  clientId: 5,
  title: 'Aufgabe',
  description: '',
  dueDate: inDays(0),
  createdAt: '2026-01-01T10:00:00',
  createdByName: 'X',
  done: false,
  overdue: false,
  completedByName: null,
  completedOn: null,
  completedAt: null,
  completionComment: null,
  ...over,
})

const service = (id: number, start: string): ServiceListItem => ({
  id,
  start,
  end: start,
  minutes: 90,
  title: 'Titel',
  content: 'Inhalt',
  groupService: false,
  unfinished: false,
  archivedService: false,
  institution: { id: 1, name: 'Wohngruppe' },
  employee: { id: 7, firstname: 'Erika', lastname: 'Muster' },
  client: { id: 5, firstName: 'Max', lastName: 'Klient', archived: false },
})

const period = (executed: number, target: number, pct: number): CalendarPeriod => ({
  executedPercentage: pct,
  warningPercent: 95,
  executedHours: Math.trunc(executed / 60),
  executedMinutes: executed % 60,
  contingentHours: Math.trunc(target / 60),
  contingentMinutes: target % 60,
  differenceHours: Math.trunc((executed - target) / 60),
  differenceMinutes: (executed - target) % 60,
})

const favClient = (over: Partial<ClientFavorite> = {}): ClientFavorite => ({
  clientId: 5,
  firstName: 'Max',
  lastName: 'Klient',
  archived: false,
  institutionId: 1,
  institutionName: 'Wohngruppe',
  hasActiveAssistancePlan: true,
  assistancePlanEnd: '2026-12-31',
  openTaskCount: 3,
  overdueTaskCount: 1,
  ...over,
})

const favPlan = (over: Partial<FavoritePlan> = {}): FavoritePlan =>
  ({
    id: 20,
    clientId: 8,
    clientFirstname: 'Lea',
    clientLastname: 'Adler',
    clientArchived: false,
    institutionId: 2,
    isFavorite: true,
    start: '2026-01-01',
    end: '2026-12-31',
    sponsorName: 'LWV',
    institutionName: 'Nord',
    isActive: true,
    phase: 'ACTIVE',
    daysUntilStart: null,
    daysUntilEnd: 22,
    endWarning: 'NONE',
    hasIllegalHours: false,
    hourMode: 'EXACT',
    approvedHoursFrom: 0,
    approvedHoursTo: 0,
    approvedHoursPerWeek: 3,
    approvedHoursThisYearFrom: 0,
    approvedHoursThisYearTill: 0,
    approvedHoursThisYear: 150,
    executedHoursThisYear: 120,
    approvedHoursThisAssistancePlanFrom: 0,
    approvedHoursThisAssistancePlanTill: 0,
    approvedHoursThisAssistancePlan: 150,
    executedHoursThisAssistancePlan: 120,
    approvedHoursLeftThisYear: 30,
    approvedHoursLeftThisAssistancePlan: 30,
    hoursStatusThisYear: 'OK',
    hoursStatusThisAssistancePlan: 'OK',
    ...over,
  }) as FavoritePlan

let favorites: ClientFavorite[]
let plans: FavoritePlan[]
let calendar: { thisWeek: CalendarPeriod; thisMonth: CalendarPeriod }
let permissions: { institutionId: number; writeEntries: boolean; readEntries: boolean; changeInstitution?: boolean }[]
let tasks: Record<number, ClientTaskItem[]>
let services: ServiceListItem[]
let dashboards: Record<number, Partial<InstitutionDashboard>>
let myAllocations: EmployeeAllocationInstitution[]
let myCoverage: EmployeeCoverageInstitution[]

beforeEach(() => {
  localStorage.clear()
  favorites = [favClient()]
  plans = [favPlan()]
  calendar = { thisWeek: period(750, 1170, 64.1), thisMonth: period(4800, 4680, 102.56) }
  permissions = [{ institutionId: 1, writeEntries: true, readEntries: true }]
  tasks = {}
  services = []
  dashboards = {}
  myAllocations = []
  myCoverage = []
  server.use(
    http.get('*/api/user', () => HttpResponse.json({ id: 7, firstName: 'Erika', lastName: 'Muster', access: { role: 3 }, permissions })),
    http.get('*/api/contingents/evaluations/employee/7/:end', () => HttpResponse.json({ employeeId: 7, days: [], today: period(0, 0, 1), ...calendar })),
    http.get('*/api/allocations/me', () => HttpResponse.json(myAllocations)),
    http.get('*/api/allocations/me/coverage', () => HttpResponse.json(myCoverage)),
    http.get('*/api/client_dashboards/favorites', () => HttpResponse.json(favorites)),
    http.get('*/api/assistance_plans/favorites/preview', () => HttpResponse.json(plans)),
    http.get('*/api/client_tasks/client/:id', ({ params }) => HttpResponse.json(tasks[Number(params.id)] ?? [])),
    http.get('*/api/services/employee/7/:from/:to', () => HttpResponse.json(services)),
    http.get('*/api/planned_services/calendar/me/:date', () =>
      HttpResponse.json({
        weekStart: '', weekEnd: '', plannedServices: [],
        services: services.map((s) => ({
          id: s.id, start: s.start, end: s.end, title: s.title, clientId: s.client.id, clientName: `${s.client.lastName}, ${s.client.firstName}`, assistancePlanId: 20,
          institutionId: s.institution.id, employeeId: s.employee.id, employeeName: `${s.employee.firstname} ${s.employee.lastname}`, plannedServiceId: null,
        })),
      }),
    ),
    http.get('*/api/institution_dashboards/institution/:id', ({ params }) =>
      dashboards[Number(params.id)]
        ? HttpResponse.json({ attentionItems: [], documentationErrorCount: 0, ...dashboards[Number(params.id)] })
        : new HttpResponse(null, { status: 403 }),
    ),
    http.get('*/api/clients', () =>
      HttpResponse.json([
        { id: 5, firstName: 'Max', lastName: 'Klient', archived: false, institution: { id: 1, name: 'Wohngruppe' } },
        { id: 6, firstName: 'Alt', lastName: 'Archiv', archived: true, institution: { id: 1, name: 'Wohngruppe' } },
        { id: 8, firstName: 'Lea', lastName: 'Adler', archived: false, institution: { id: 2, name: 'Nord' } },
      ]),
    ),
  )
})

const renderAllocations = () => renderRoute([{ path: '/', element: <MyAllocationsPanel /> }], '/')
const renderHome = () => renderRoute([{ path: '/', element: <HomePage /> }, { path: '*', element: <p>Ziel</p> }], '/')

describe('Home', () => {
  it('bietet Leistung erfassen ohne Begrüßung und ohne Schnellwahl', async () => {
    renderHome()
    expect(await screen.findByRole('link', { name: /Leistung erfassen$/ })).toHaveAttribute('href', '/services/new?von=home')
    expect(screen.queryByRole('heading', { name: /Guten Tag/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Erfassen für')).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Leistung erfassen für Max Klient' })).toBeInTheDocument()
  })

  it('zeigt ohne Schreibrecht kein Erfassen', async () => {
    permissions = [{ institutionId: 1, writeEntries: false, readEntries: true }]
    renderHome()
    await screen.findByRole('link', { name: 'Max Klient' })
    expect(screen.queryByRole('link', { name: /Leistung erfassen/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Leistungen von Max Klient' })).toBeInTheDocument()
  })

  it('zeigt Meine Stunden mit Soll bis heute, Rückstand und Überschuss mit Text', async () => {
    renderHome()
    const panel = await screen.findByRole('region', { name: 'Meine Stunden' })
    expect(await within(panel).findByText('noch 7:00 h')).toBeInTheDocument()
    expect(within(panel).getByText('2:00 h über Soll')).toBeInTheDocument()
    expect(within(panel).getByText('Soll jeweils bis heute, Abwesenheiten abgezogen.')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Auslastung' })).toHaveAttribute('href', '/utilisation')
  })

  it('zeigt ohne Kontingent nur geleistete Stunden', async () => {
    calendar = { thisWeek: period(90, 0, 1), thisMonth: period(300, 0, 1) }
    renderHome()
    const panel = await screen.findByRole('region', { name: 'Meine Stunden' })
    expect(await within(panel).findByText('Kein Kontingent hinterlegt.')).toBeInTheDocument()
    expect(within(panel).getByText('1:30 h')).toBeInTheDocument()
    expect(within(panel).queryByRole('progressbar')).not.toBeInTheDocument()
    expect(within(panel).queryByRole('link', { name: 'Auslastung' })).not.toBeInTheDocument()
  })

  it('zeigt favorisierte Hilfepläne mit Balken und Klient:innen ohne Plan-Favorit schlank darunter', async () => {
    plans = [favPlan(), favPlan({ id: 21, clientId: 5, clientFirstname: 'Max', clientLastname: 'Klient', institutionId: 1 })]
    favorites = [favClient(), favClient({ clientId: 6, firstName: 'Jo', lastName: 'Berg', hasActiveAssistancePlan: false, assistancePlanEnd: null, overdueTaskCount: 0 })]
    renderHome()
    const planList = await screen.findByRole('list', { name: 'Favorisierte Hilfepläne' })
    const rows = within(planList).getAllByRole('listitem')
    expect(rows.map((r) => within(r).getAllByRole('link')[0].textContent)).toEqual(['Lea Adler', 'Max Klient'])

    const max = rows[1]
    expect(within(max).getByRole('link', { name: 'Hilfeplan 01.01.2026 – 31.12.2026' })).toHaveAttribute('href', '/assistance_plans/21')
    expect(within(max).getByText('endet in 22 Tagen')).toBeInTheDocument()
    // Aufgaben stehen nur im Panel „Fällige Aufgaben“, nicht doppelt bei den Favoriten.
    expect(within(max).queryByText(/überfällig/)).not.toBeInTheDocument()
    expect(within(max).getByRole('progressbar')).toBeInTheDocument()
    expect(within(max).getByRole('link', { name: 'Leistungen von Max Klient' })).toHaveAttribute('href', '/services?view=all&klient=5')
    expect(within(max).getByRole('link', { name: 'Leistung erfassen für Max Klient' })).toHaveAttribute('href', '/services/new?klient=5&von=home')

    // Bereich ohne Rechte: Balken ja, Aktionen nein.
    expect(within(rows[0]).getByRole('progressbar')).toBeInTheDocument()
    expect(within(rows[0]).queryByRole('link', { name: /Leistungen von/ })).not.toBeInTheDocument()

    const others = screen.getByRole('list', { name: 'Klient:innen ohne Hilfeplan-Favorit' })
    const jo = within(others).getByRole('listitem')
    expect(within(jo).getByText('Kein laufender Hilfeplan')).toBeInTheDocument()
    expect(within(jo).queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('zeigt eine Klient:in mit mehreren Plan-Favoriten nur einmal, mit Balken je Plan', async () => {
    const max = { clientId: 5, clientFirstname: 'Max', clientLastname: 'Klient', institutionId: 1 }
    plans = [favPlan({ id: 21, ...max }), favPlan({ id: 22, ...max, start: '2027-01-01', end: '2027-12-31', phase: 'UPCOMING', daysUntilStart: 23, daysUntilEnd: null })]
    renderHome()
    const list = await screen.findByRole('list', { name: 'Favorisierte Hilfepläne' })
    const [row] = within(list).getAllByRole('listitem')
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(within(row).getAllByRole('link', { name: 'Max Klient' })).toHaveLength(1)
    expect(within(row).getByRole('link', { name: 'Hilfeplan 01.01.2026 – 31.12.2026' })).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Hilfeplan 01.01.2027 – 31.12.2027' })).toBeInTheDocument()
    expect(within(row).getByText('Noch nicht begonnen')).toBeInTheDocument()
    expect(within(row).getAllByRole('link', { name: 'Leistung erfassen für Max Klient' })).toHaveLength(1)
  })

  it('zeigt ohne Favoriten einen Leerzustand', async () => {
    plans = []
    favorites = []
    renderHome()
    expect(await screen.findByText('Noch keine Favoriten')).toBeInTheDocument()
  })
})

describe('Home: Aufgaben, Leistungen, Bereiche', () => {
  it('zeigt überfällige und bald fällige Aufgaben der Favoriten, früheste zuerst, ohne erledigte und späte', async () => {
    tasks = {
      5: [
        task({ id: 1, title: 'Arzttermin', dueDate: inDays(0) }),
        task({ id: 2, title: 'Antrag', dueDate: inDays(-2), overdue: true }),
        task({ id: 3, title: 'Später', dueDate: inDays(10) }),
        task({ id: 4, title: 'Erledigt', dueDate: inDays(-1), done: true }),
      ],
    }
    renderHome()
    const list = await screen.findByRole('list', { name: 'Fällige Aufgaben' })
    const rows = within(list).getAllByRole('link')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Antrag')
    expect(rows[0]).toHaveTextContent('seit 2 Tagen überfällig')
    expect(rows[0]).toHaveTextContent('Max Klient')
    expect(rows[0]).toHaveAttribute('href', '/clients/5/tasks')
    expect(rows[1]).toHaveTextContent('Arzttermin')
    expect(rows[1]).toHaveTextContent('heute fällig')
    expect(screen.getByRole('heading', { name: 'Fällige Aufgaben (2)' })).toBeInTheDocument()
  })

  it('sagt ohne fällige Aufgaben, dass nichts ansteht', async () => {
    renderHome()
    expect(await screen.findByText('Bei den Favoriten ist in den nächsten 7 Tagen nichts fällig.')).toBeInTheDocument()
  })

  it('zeigt statt „Letzte Leistungen“ die Woche mit den eigenen Leistungen, ohne Inhalt; Eintrag führt zur Leistung', async () => {
    services = [service(1, `${inDays(0)}T09:00:00`)]
    renderHome()
    expect(await screen.findByText(/^Diese Woche · KW \d+$/)).toBeInTheDocument()
    const entries = await screen.findAllByRole('button', { name: /Klient, Max/ })
    expect(entries[0]).toHaveTextContent('Titel')
    expect(entries[0]).not.toHaveTextContent('Inhalt')
    await userEvent.click(entries[0])
    expect(await screen.findByRole('menuitem', { name: 'Leistung ansehen' })).toHaveAttribute('href', '/services/1')
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('link', { name: 'Kalender' })).toHaveAttribute('href', '/planned-services')
    expect(screen.getByRole('link', { name: 'Meine Leistungen' })).toHaveAttribute('href', '/services')
    await userEvent.click(screen.getByRole('button', { name: 'Vorherige Woche' }))
    expect(await screen.findByText(/^KW \d+ · /)).toBeInTheDocument()
  })

  it('wechselt im Wochenpanel per Umschalter auf den Monat und zurück', async () => {
    renderHome()
    await screen.findByText(/^Diese Woche · KW \d+$/)
    await userEvent.click(screen.getByRole('button', { name: 'Monat' }))
    expect(await screen.findByRole('table', { name: /^Tage im / })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Monat' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/^[A-Za-zä]+ \d{4}$/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Woche' }))
    expect(await screen.findByText(/^Diese Woche · KW \d+$/)).toBeInTheDocument()
  })

  it('zeigt der Leitung je geleitetem Bereich die offenen Punkte oder „Alles im Soll“', async () => {
    permissions = [
      { institutionId: 1, writeEntries: true, readEntries: true, changeInstitution: true },
      { institutionId: 3, writeEntries: false, readEntries: true, changeInstitution: true },
      { institutionId: 4, writeEntries: true, readEntries: true },
    ]
    const item = { clientId: 5, clientFirstName: 'Max', clientLastName: 'Klient', reasons: ['PLAN_ENDING'], daysUntilEnd: 10, daysSinceLastService: null }
    dashboards = {
      1: {
        institutionName: 'Wohngruppe',
        attentionItems: [
          { ...item, assistancePlanId: 1, critical: true },
          { ...item, assistancePlanId: 2, critical: false },
        ] as InstitutionDashboard['attentionItems'],
        documentationErrorCount: 1,
      },
      3: { institutionName: 'Ambulant' },
    }
    renderHome()
    const list = await screen.findByRole('list', { name: 'Meine Bereiche' })
    const wohngruppe = await within(list).findByRole('link', { name: /Wohngruppe/ })
    expect(wohngruppe).toHaveAttribute('href', '/institutions/1')
    expect(wohngruppe).toHaveTextContent('2 Hilfepläne mit Handlungsbedarf')
    expect(wohngruppe).toHaveTextContent('1 Dokumentationsfehler')
    expect(await within(list).findByRole('link', { name: /Ambulant/ })).toHaveTextContent('Alles im Soll')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })

  it('zeigt „Meine Bereiche“ nur mit Leitungsrecht', async () => {
    renderHome()
    await screen.findByRole('heading', { name: 'Favoriten' })
    expect(screen.queryByRole('heading', { name: 'Meine Bereiche' })).not.toBeInTheDocument()
  })
})

describe('Meine Zuteilungen (Details unter „Meine Auslastung“)', () => {
  const mine = (factorApplied: boolean): EmployeeAllocationInstitution => ({
    institutionId: 1,
    institutionName: 'Nord',
    factor: { applied: factorApplied, year: 2026, factor: 1.2, workdays: 253, plannedAbsenceDays: 45 },
    contingentWeeklyMinutes: 1500,
    allocatedApprovedWeeklyMinutes: 600,
    allocatedPlannedWeeklyMinutes: 720,
    differenceWeeklyMinutes: 780,
    status: 'FREE',
    plans: [{ assistancePlanId: 5, clientId: 1, clientFirstname: 'Anna', clientLastname: 'Becker', start: '2026-01-01', end: '2099-12-31', phase: 'ACTIVE', percent: 60, validFrom: '2026-01-01', approvedWeeklyMinutes: 600, plannedWeeklyMinutes: 720 }],
  })

  it('zeigt je Bereich den Stand und die zu planenden Stunden je Hilfeplan (mit Faktor „zu planen“, daneben genehmigt)', async () => {
    myAllocations = [mine(true)]
    renderAllocations()
    const panel = (await screen.findByRole('heading', { name: 'Zuteilung (geplant)' })).closest('section')!
    expect(within(panel).getByText('13:00 h übrig')).toBeInTheDocument()
    const plans = within(panel).getByRole('list', { name: 'Meine Hilfepläne in Nord' })
    expect(within(plans).getByText('12:00 h pro Woche')).toBeInTheDocument()
    expect(within(plans).getByText('10:00 h genehmigt')).toBeInTheDocument()
    expect(await within(plans).findByRole('link', { name: 'Becker, Anna' })).toHaveAttribute('href', '/clients/1')
    expect(within(plans).getByRole('link', { name: /^Hilfeplan 01\.01\.2026/ })).toHaveAttribute('href', '/assistance_plans/5')
  })

  it('zeigt je Hilfeplan die Wochenplanung mit Status in Text und Balken, Termine ohne Uhrzeit als Hinweis', async () => {
    myAllocations = [mine(false)]
    myCoverage = [
      {
        institutionId: 1, institutionName: 'Nord', weekStart: '2026-03-09', weekEnd: '2026-03-15', thresholdMinutes: 30,
        plans: [{ assistancePlanId: 5, clientId: 1, clientFirstname: 'Anna', clientLastname: 'Becker', start: '2026-01-01', end: '2099-12-31', percent: 60, targetMinutes: 360, doneMinutes: 120, openMinutes: 60, openWithoutTimeCount: 1, differenceMinutes: -180, status: 'UNDER' }],
      },
    ]
    renderAllocations()
    const panel = (await screen.findByRole('heading', { name: 'Zuteilung (geplant)' })).closest('section')!
    expect(await within(panel).findByText('3:00 h zu wenig geplant')).toBeInTheDocument()
    expect(within(panel).getByRole('progressbar', { name: 'Planung der Woche: Anna Becker' })).toHaveAttribute('aria-valuetext', expect.stringContaining('Soll 6:00 h'))
    expect(within(panel).getByText(/1 Termin ohne Uhrzeit, nicht mitgezählt/)).toBeInTheDocument()
  })

  it('bleibt ohne Wochenplanung (Fehler) bei den Zuteilungen', async () => {
    myAllocations = [mine(false)]
    server.use(http.get('*/api/allocations/me/coverage', () => new HttpResponse('x', { status: 500 })))
    renderAllocations()
    const panel = (await screen.findByRole('heading', { name: 'Zuteilung (geplant)' })).closest('section')!
    expect(within(panel).getByText('10:00 h pro Woche')).toBeInTheDocument()
    expect(within(panel).queryByText(/zu (wenig|viel) geplant/)).not.toBeInTheDocument()
  })

  it('sortiert laufende Hilfepläne nach oben und kommende darunter', async () => {
    const base = mine(false)
    myAllocations = [{ ...base, plans: [{ ...base.plans[0], assistancePlanId: 6, clientLastname: 'Anders', phase: 'UPCOMING' }, base.plans[0]] }]
    renderAllocations()
    const plans = await screen.findByRole('list', { name: 'Meine Hilfepläne in Nord' })
    expect(within(plans).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Becker'), expect.stringContaining('Anders')])
  })

  it('zeigt ohne Faktor die genehmigten Stunden und bleibt ohne Zuteilung leer', async () => {
    myAllocations = [mine(false)]
    renderAllocations()
    const panel = (await screen.findByRole('heading', { name: 'Zuteilung (geplant)' })).closest('section')!
    expect(within(panel).getByText('10:00 h pro Woche')).toBeInTheDocument()
  })

  it('lässt das Panel ohne Zuteilung und Kontingent weg', async () => {
    renderAllocations()
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Zuteilung (geplant)' })).not.toBeInTheDocument())
  })
})


describe('Planung diese Woche (Start)', () => {
  const alloc = (over: Partial<EmployeeAllocationInstitution> = {}): EmployeeAllocationInstitution => ({
    institutionId: 1,
    institutionName: 'Nord',
    factor: { applied: false, year: 2026, factor: 1, workdays: 253, plannedAbsenceDays: 0 },
    contingentWeeklyMinutes: 1500,
    allocatedApprovedWeeklyMinutes: 600,
    allocatedPlannedWeeklyMinutes: 600,
    differenceWeeklyMinutes: 900,
    status: 'FREE',
    plans: [
      { assistancePlanId: 5, clientId: 1, clientFirstname: 'Anna', clientLastname: 'Becker', start: '2026-01-01', end: '2099-12-31', phase: 'ACTIVE', percent: 60, validFrom: '2026-01-01', approvedWeeklyMinutes: 360, plannedWeeklyMinutes: 360 },
      { assistancePlanId: 6, clientId: 2, clientFirstname: 'Carl', clientLastname: 'Arndt', start: '2026-01-01', end: '2099-12-31', phase: 'ACTIVE', percent: 100, validFrom: '2026-01-01', approvedWeeklyMinutes: 240, plannedWeeklyMinutes: 240 },
      { assistancePlanId: 7, clientId: 3, clientFirstname: 'Dora', clientLastname: 'Zorn', start: '2099-01-01', end: '2099-12-31', phase: 'UPCOMING', percent: 100, validFrom: '2099-01-01', approvedWeeklyMinutes: 60, plannedWeeklyMinutes: 60 },
    ],
    ...over,
  })
  const coverage = (id: number, clientId: number, first: string, last: string, status: 'OK' | 'UNDER' | 'OVER', done: number, open: number, target: number) => ({
    assistancePlanId: id, clientId, clientFirstname: first, clientLastname: last, start: '2026-01-01', end: '2099-12-31', percent: 100,
    targetMinutes: target, doneMinutes: done, openMinutes: open, openWithoutTimeCount: 0, differenceMinutes: done + open - target, status,
  })

  it('zeigt je Hilfeplan eine Zeile, Abweichungen mit Balken zuerst, passende ruhig, kommende zuletzt; Zeilen führen zur Klient:in', async () => {
    myAllocations = [alloc()]
    myCoverage = [
      {
        institutionId: 1, institutionName: 'Nord', weekStart: '2026-03-09', weekEnd: '2026-03-15', thresholdMinutes: 30,
        plans: [coverage(6, 2, 'Carl', 'Arndt', 'OK', 120, 120, 240), coverage(5, 1, 'Anna', 'Becker', 'UNDER', 60, 0, 360)],
      },
    ]
    renderHome()
    const list = await screen.findByRole('list', { name: 'Planung je Hilfeplan' })
    const rows = await waitFor(() => {
      const r = within(list).getAllByRole('listitem')
      expect(r[0]).toHaveTextContent('5:00 h zu wenig geplant')
      return r
    })
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Becker, Anna')
    expect(within(rows[0]).getByRole('progressbar', { name: 'Planung der Woche: Anna Becker' })).toBeInTheDocument()
    expect(within(rows[0]).getByRole('link')).toHaveAttribute('href', '/clients/1')
    expect(rows[1]).toHaveTextContent('Arndt, Carl')
    expect(rows[1]).toHaveTextContent('Passt')
    expect(rows[1]).toHaveTextContent('Geleistet 2:00 h, geplant 2:00 h, Soll 4:00 h')
    expect(rows[1]).toHaveTextContent('4:00 / 4:00 h')
    expect(within(rows[1]).queryByRole('progressbar')).not.toBeInTheDocument()
    expect(rows[2]).toHaveTextContent('Zorn, Dora')
    expect(rows[2]).toHaveTextContent('Geplant')
    expect(rows[2]).toHaveTextContent('ab 01.01.2099')
  })

  it('zeigt Kontingent gegen Zuteilung in einer Zeile mit Link zu den Details, Überschreitung mit Text', async () => {
    myAllocations = [alloc({ status: 'OVER', differenceWeeklyMinutes: -240 })]
    renderHome()
    const line = await screen.findByRole('list', { name: 'Kontingent gegen Zuteilung' })
    expect(line).toHaveTextContent('Kontingent 25:00 h · zugeteilt 10:00 h · 4:00 h zu viel')
    expect(screen.getByRole('link', { name: 'Auslastung' })).toHaveAttribute('href', '/utilisation')
  })

  it('nennt bei mehreren Bereichen den Bereich und bleibt ohne Zuteilung leer', async () => {
    myAllocations = [alloc(), alloc({ institutionId: 2, institutionName: 'Süd', plans: [] })]
    renderHome()
    const line = await screen.findByRole('list', { name: 'Kontingent gegen Zuteilung' })
    expect(line).toHaveTextContent('Nord: Kontingent')
    expect(line).toHaveTextContent('Süd: Kontingent')
  })

  it('zeigt ohne Zuteilung kein Panel', async () => {
    renderHome()
    await screen.findByRole('heading', { name: 'Favoriten' })
    expect(screen.queryByRole('heading', { name: 'Planung diese Woche' })).not.toBeInTheDocument()
  })
})

describe('Home-Bausteine', () => {
  it('fasst Pläne je Klient:in zusammen, laufende zuerst, und lässt Klient:innen mit Plan-Favorit unten weg', () => {
    const max = { clientId: 5, clientFirstname: 'Max', clientLastname: 'Klient' }
    const rows = buildFavoriteRows(
      [favClient(), favClient({ clientId: 6, firstName: 'Jo', lastName: 'Berg' })],
      [favPlan({ id: 22, ...max, phase: 'ENDED', start: '2025-01-01' }), favPlan(), favPlan({ id: 23, ...max, phase: 'ACTIVE' })],
    )
    expect(rows.plans.map((g) => [g.clientId, g.plans.map((p) => p.id)])).toEqual([
      [8, [20]],
      [5, [23, 22]],
    ])
    expect(rows.clients.map((c) => c.clientId)).toEqual([6])
  })

  it('berechnet fällige Aufgaben und ihren Text', () => {
    const list = dueTasks(
      [
        { clientName: 'B', tasks: [task({ id: 1, dueDate: '2026-12-16' }), task({ id: 2, dueDate: '2026-12-17' })] },
        { clientName: 'A', tasks: [task({ id: 3, dueDate: '2026-12-16T00:00:00' })] },
      ],
      '2026-12-09',
    )
    expect(list.map((d) => [d.task.id, d.days])).toEqual([
      [3, 7],
      [1, 7],
    ])
    expect([-3, -1, 0, 1, 4].map(dueText)).toEqual(['seit 3 Tagen überfällig', 'seit gestern überfällig', 'heute fällig', 'morgen fällig', 'in 4 Tagen fällig'])
  })

  it('bewertet Stunden: ab 100 % erfüllt, ab Warnschwelle knapp, sonst Rückstand', () => {
    expect(summarize(period(600, 600, 100)).status).toBe('ok')
    expect(summarize(period(580, 600, 96.67)).status).toBe('warn')
    expect(summarize(period(300, 600, 50))).toMatchObject({ status: 'off', difference: -300 })
    expect(summarize(period(120, 0, 1))).toMatchObject({ target: null, status: 'neutral' })
  })
})
