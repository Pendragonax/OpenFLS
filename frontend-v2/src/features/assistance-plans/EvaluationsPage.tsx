import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Minus, Plus } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { clientsCrumb, fullName, planPeriod, planTrail } from '@/app/trails'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Panel } from '@/features/clients/OverviewCards'
import { useIsMd } from '@/hooks/useBreakpoint'
import { cn } from '@/lib/utils'
import { MONTHS } from './hoursModel'
import { usePlanDetail, type PlanDetail } from './api'
import { MONTH_NAMES, useCanWriteEvaluations, useEvaluationYear, type EvaluationMonth } from './evaluationApi'
import { pageWidth } from '@/lib/layout'

type Cell = { icon: typeof Plus; text: string; tone: string }

/** Zustand eines Monats: Icon + Text, nie nur Farbe. */
function cellOf(month: EvaluationMonth, canWrite: boolean): Cell {
  if (!month.assistancePlanActive) return { icon: Minus, text: 'Kein Hilfeplan in diesem Monat', tone: 'text-muted-foreground' }
  if (!month.evaluation) return { icon: Plus, text: canWrite ? 'Noch keine Evaluation, anlegen' : 'Noch keine Evaluation', tone: 'text-muted-foreground' }
  return month.evaluation.approved
    ? { icon: CircleCheck, text: 'Evaluiert, Zeiten eingehalten', tone: 'text-success' }
    : { icon: CircleAlert, text: 'Evaluiert, Zeiten nicht eingehalten', tone: 'text-warning' }
}

const evaluationPath = (planId: number, goalId: number, year: number, month: number) => `/assistance_plans/${planId}/evaluations/${goalId}/${year}/${month}`

function Legend() {
  const items = [
    { icon: CircleCheck, text: 'Zeiten eingehalten', tone: 'text-success' },
    { icon: CircleAlert, text: 'Zeiten nicht eingehalten', tone: 'text-warning' },
    { icon: Plus, text: 'Noch keine Evaluation', tone: 'text-muted-foreground' },
    { icon: Minus, text: 'Kein Hilfeplan in diesem Monat', tone: 'text-muted-foreground' },
  ]
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t px-4 py-3 text-xs text-muted-foreground">
      {items.map(({ icon: Icon, text, tone }) => (
        <li key={text} className="flex items-center gap-1.5">
          <Icon className={cn('size-4', tone)} aria-hidden /> {text}
        </li>
      ))}
    </ul>
  )
}

function MonthLink({ planId, goalId, year, month, canWrite, children }: { planId: number; goalId: number; year: number; month: EvaluationMonth; canWrite: boolean; children: React.ReactNode }) {
  const cell = cellOf(month, canWrite)
  const Icon = cell.icon
  if (!month.assistancePlanActive || (!month.evaluation && !canWrite)) {
    return (
      <span className="inline-flex min-h-11 items-center gap-2 md:min-h-9" role="img" aria-label={cell.text}>
        <Icon className={cn('size-4', cell.tone)} aria-hidden />
        {children}
      </span>
    )
  }
  return (
    <Link
      to={evaluationPath(planId, goalId, year, month.month)}
      aria-label={`${MONTH_NAMES[month.month - 1]} ${year}: ${cell.text}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-sm px-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:min-h-9"
    >
      <Icon className={cn('size-4', cell.tone)} aria-hidden />
      {children}
    </Link>
  )
}

function YearSwitch({ year, firstYear, lastYear, onChange }: { year: number; firstYear: number; lastYear: number; onChange: (year: number) => void }) {
  return (
    <div className="flex w-full items-center justify-between gap-1 p-4 sm:w-auto sm:justify-start" role="group" aria-label="Jahr">
      <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Voriges Jahr" disabled={year <= firstYear} onClick={() => onChange(year - 1)}>
        <ChevronLeft aria-hidden />
      </Button>
      <span className="min-w-16 text-center font-semibold tabular-nums" aria-live="polite">
        {year}
      </span>
      <Button type="button" variant="outline" size="icon" className="size-11 md:size-9" aria-label="Nächstes Jahr" disabled={year >= lastYear} onClick={() => onChange(year + 1)}>
        <ChevronRight aria-hidden />
      </Button>
    </div>
  )
}

function Grid({ plan }: { plan: PlanDetail }) {
  const [params, setParams] = useSearchParams()
  const isWide = useIsMd()
  const canWrite = useCanWriteEvaluations(plan.institution.id) && !plan.client.archived
  const firstYear = Number(plan.start.slice(0, 4))
  const lastYear = Number(plan.end.slice(0, 4))
  const year = Math.min(Math.max(Number(params.get('jahr')) || new Date().getFullYear(), firstYear), lastYear)
  const query = useEvaluationYear(plan.id, year)
  const setYear = (next: number) => setParams({ jahr: String(next) }, { replace: true })

  return (
    <Panel title="Evaluationen" flush>
      <YearSwitch year={year} firstYear={firstYear} lastYear={lastYear} onChange={setYear} />
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.values.length === 0}
        empty={<EmptyState title="Keine Ziele" description="Dieser Hilfeplan hat keine Ziele, die evaluiert werden könnten." />}
        loading={<Skeleton className="m-4 h-64" />}
      >
        {(data) =>
          isWide ? (
            <Table aria-label="Stunden der Ziele">
              <TableHeader>
                <TableRow>
                  <TableHead>Ziel</TableHead>
                  {MONTHS.map((m) => (
                    <TableHead key={m} className="text-center">
                      {m}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.values.map((goal) => (
                  <TableRow key={goal.goalId}>
                    <TableCell className="max-w-64 font-semibold break-words whitespace-normal">{goal.title}</TableCell>
                    {goal.months.map((month) => (
                      <TableCell key={month.month} className="text-center">
                        <MonthLink planId={plan.id} goalId={goal.goalId} year={year} month={month} canWrite={canWrite}>
                          <span className="sr-only">{MONTHS[month.month - 1]}</span>
                        </MonthLink>
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="divide-y">
              {data.values.map((goal) => (
                <section key={goal.goalId} aria-label={goal.title} className="space-y-1 p-4">
                  <h3 className="font-semibold break-words">{goal.title}</h3>
                  <ul>
                    {goal.months.map((month) => (
                      <li key={month.month} className="text-sm">
                        <MonthLink planId={plan.id} goalId={goal.goalId} year={year} month={month} canWrite={canWrite}>
                          <span>
                            {MONTH_NAMES[month.month - 1]} <span className="text-muted-foreground">· {cellOf(month, canWrite).text}</span>
                          </span>
                        </MonthLink>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )
        }
      </QueryBoundary>
      <Legend />
    </Panel>
  )
}

/** Evaluationen eines Hilfeplans (`/assistance_plans/:id/evaluations`): je Ziel und Monat eine Zelle, die zur Erfassungsseite führt. */
export function EvaluationsPage() {
  const id = Number(useParams().id)
  const query = usePlanDetail(id)
  return (
    <div className={`${pageWidth.wide} space-y-4`}>
      <QueryBoundary
        query={query}
        loading={
          <>
            <PageHeader trail={[clientsCrumb]} />
            <Skeleton className="h-96 w-full" />
          </>
        }
      >
        {(plan) => (
          <>
            <PageHeader
              trail={planTrail(plan.client.id, fullName(plan.client), plan.id, planPeriod(plan))}
              current="Evaluationen"
              title={`Evaluationen: ${plan.client.firstName} ${plan.client.lastName}`}
              description={`Hilfeplan ${planPeriod(plan)}`}
            />
            <Grid plan={plan} />
          </>
        )}
      </QueryBoundary>
    </div>
  )
}
