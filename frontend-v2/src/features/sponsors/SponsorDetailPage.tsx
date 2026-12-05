import { CheckCircle2, Clock, Minus, Pencil } from 'lucide-react'
import { entityPath } from '@/app/entity-links'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/errors'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { PlanListItem } from '@/features/assistance-plans/api'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDate } from '@/lib/time'
import { useEmployeeNames, useSponsor, useSponsorPlans, type SponsorDetail } from './api'
import { YesNo } from './SponsorsPage'
import { pageWidth } from '@/lib/layout'

const listPath = '/sponsors'

/** Kostenträger: Hilfepläne und „keine Fachkräfte“ untereinander (keine Tabs), Stammdaten als Panel in der Nebenspalte. Bearbeiten ist eine eigene Seite. */
export function SponsorDetailPage() {
  const id = Number(useParams().id)
  const query = useSponsor(id)
  return (
    <div className={`${pageWidth.wide} space-y-6`}>
      {query.error instanceof ApiError && query.error.status === 404 ? (
        // Unbekannte Id: das Backend antwortet 404, die Seite erklärt es statt eines allgemeinen Fehlers.
        <EmptyState
          title="Kostenträger nicht gefunden"
          description="Er wurde gelöscht oder es gibt ihn nicht."
          action={
            <Button asChild variant="outline">
              <Link to={listPath}>Zur Liste</Link>
            </Button>
          }
        />
      ) : (
        <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
          {(sponsor) => <Detail sponsor={sponsor} />}
        </QueryBoundary>
      )}
    </div>
  )
}

function Detail({ sponsor }: { sponsor: SponsorDetail }) {
  return (
    <>
      <PageHeader trail={[{ to: listPath, label: 'Kostenträger' }]} current={sponsor.name} title={sponsor.name} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Plans id={sponsor.id} />
          <Unprofessionals sponsor={sponsor} />
        </div>
        <div className="xl:sticky xl:top-20">
          <MasterDataPanel sponsor={sponsor} />
        </div>
      </div>
    </>
  )
}

/** Stammdaten wie im Klient:innen- und Bereichs-Hub: lesend im Panel, Bearbeiten auf eigener Seite. */
function MasterDataPanel({ sponsor }: { sponsor: SponsorDetail }) {
  const rows: [string, boolean][] = [
    ['Zahlt Mehrleistung', sponsor.payOverhang],
    ['Zahlt exakt', sponsor.payExact],
  ]
  return (
    <Panel
      title="Stammdaten"
      flush
      action={
        <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
          <Link to="edit">
            <Pencil aria-hidden /> Bearbeiten
          </Link>
        </Button>
      }
    >
      <dl className="divide-y">
        {rows.map(([label, value]) => (
          <div key={label} className="px-4 py-2.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm">
              <YesNo value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

const phaseView = {
  ACTIVE: { text: 'Aktiv', Icon: CheckCircle2, className: 'text-success' },
  UPCOMING: { text: 'Geplant', Icon: Clock, className: 'text-muted-foreground' },
  ENDED: { text: 'Beendet', Icon: Minus, className: 'text-muted-foreground' },
} as const

/** Schlanke Liste statt Fortschrittsansicht: Klient:in, Zeitraum und ob der Plan läuft; die Zeile öffnet den Hilfeplan. Beendete sind standardmäßig ausgeblendet (Schalter im Panel-Kopf, Zustand in der Adresse). */
function Plans({ id }: { id: number }) {
  const query = useSponsorPlans(id)
  const [params, setParams] = useSearchParams()
  const showEnded = params.get('beendet') === '1'
  const toggle = (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-9">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={showEnded}
        onChange={(e) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              if (e.target.checked) next.set('beendet', '1')
              else next.delete('beendet')
              return next
            },
            { replace: true },
          )
        }
      />
      Beendete anzeigen
    </label>
  )
  const visible = (list: PlanListItem[]) => (showEnded ? list : list.filter((p) => p.phase !== 'ENDED'))
  return (
    <Panel title={<>Hilfepläne {query.data && <span className="font-normal tabular-nums">({visible(query.data).length})</span>}</>} action={toggle} flush>
      <QueryBoundary
        query={query}
        loading={<Skeleton className="h-32 w-full" />}
        isEmpty={(list) => list.length === 0}
        empty={<p className="p-4 text-sm text-muted-foreground">Bei diesem Kostenträger ist kein Hilfeplan hinterlegt oder sichtbar.</p>}
      >
        {(all) => {
          const list = visible(all)
          if (list.length === 0) return <p className="p-4 text-sm text-muted-foreground">Keine laufenden oder geplanten Hilfepläne. Beendete lassen sich oben einblenden.</p>
          return (
            <ul className="divide-y text-sm">
              {[...list]
                .sort((a, b) => b.start.localeCompare(a.start))
                .map((plan) => {
                  const { text, Icon, className } = phaseView[plan.phase]
                  return (
                    <li key={plan.id}>
                      <Link
                        to={entityPath({ kind: 'assistancePlan', id: plan.id })}
                        className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <span className="font-medium">
                          {plan.clientLastname}, {plan.clientFirstname}
                        </span>
                        <span className="flex items-center gap-3 tabular-nums">
                          <span className="text-muted-foreground">
                            {formatDate(plan.start)} – {formatDate(plan.end)}
                          </span>
                          <span className={`flex w-20 items-center gap-1 text-xs font-semibold ${className}`}>
                            <Icon className="size-3.5" aria-hidden /> {text}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
            </ul>
          )
        }}
      </QueryBoundary>
    </Panel>
  )
}

/** Zeiträume, in denen Mitarbeitende bei diesem Kostenträger nicht als Fachkraft gelten (lesend; Pflege folgt mit den Mitarbeitenden). */
function Unprofessionals({ sponsor }: { sponsor: SponsorDetail }) {
  const employees = useEmployeeNames()
  const name = (employeeId: number) => {
    const e = employees.data?.find((x) => x.id === employeeId)
    return e ? `${e.lastName}, ${e.firstName}` : employees.isPending ? '…' : 'Nicht sichtbar'
  }
  return (
    <Panel
      title={
        <>
          Keine Fachkräfte <span className="font-normal tabular-nums">({sponsor.unprofessionals.length})</span>
        </>
      }
      flush
    >
      {sponsor.unprofessionals.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Bei diesem Kostenträger sind keine Mitarbeitenden als „keine Fachkraft“ eingetragen.</p>
      ) : (
        <ul className="divide-y text-sm">
          {sponsor.unprofessionals.map((u) => (
            <li key={u.employeeId} className="flex flex-wrap justify-between gap-x-3 px-4 py-3">
              <span className="font-medium">{name(u.employeeId)}</span>
              <span className="text-muted-foreground tabular-nums">{u.end ? `bis ${formatDate(u.end)}` : 'unbefristet'}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
