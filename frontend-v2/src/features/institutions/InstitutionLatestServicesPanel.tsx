import { Link } from 'react-router-dom'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { Panel } from '@/features/clients/OverviewCards'
import { formatDate, formatMinutes, formatTime, parseLocal, toLocalDateTimeString } from '@/lib/time'
import { type InstitutionDashboard } from './api'
import { LinkRow, RowLink } from '@/components/list'
import { usePanelLink } from './InstitutionHubPanelLink'

export type LatestService = InstitutionDashboard['latestServices'][number]

export const endOf = (s: LatestService) => toLocalDateTimeString(new Date(parseLocal(s.start).getTime() + s.minutes * 60_000))

export const clientOf = (s: LatestService) => `${s.clientLastname}, ${s.clientFirstname}`

export const employeeOf = (s: LatestService) => `${s.employeeLastname}, ${s.employeeFirstname}`

/** Titel fett, darunter die Klient:in gedämpft; der Inhalt der Leistung gehört nicht in den Hub (Datenminimierung). */
export function ServiceText({ s }: { s: LatestService }) {
  return (
    <>
      <span className="block truncate font-semibold">{s.title || 'Ohne Titel'}</span>
      <span className="block truncate text-muted-foreground">{clientOf(s)}</span>
    </>
  )
}

/** Ab `md` wie in der Klient:innen-Übersicht eine Tabelle (Spaltenkopf nur für Screenreader), mobil eine Zeile je Leistung. */
export function LatestServicesPanel({ dashboard }: { dashboard: InstitutionDashboard }) {
  const { latestServices } = dashboard
  const link = usePanelLink(`/services?view=all&bereich=${dashboard.institutionId}`, 'Alle Leistungen')
  // Tabelle nur, wo die Spalte breit genug ist: Tablet (ohne Nebenspalte) und ab xl; dazwischen sitzt die Nebenspalte daneben und die Liste passt besser.
  const isWide = useMediaQuery('(min-width: 768px) and (max-width: 1023px), (min-width: 1280px)')
  return (
    <Panel title="Letzte Leistungen" action={latestServices.length > 0 ? link.action : undefined} flush>
      {latestServices.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">In diesem Bereich ist noch nichts dokumentiert.</p>
      ) : isWide ? (
        <Table aria-label="Letzte Leistungen" className="table-fixed">
          <colgroup>
            <col className="w-28" />
            <col className="w-28" />
            <col className="w-16" />
            <col />
            <col className="w-40" />
          </colgroup>
          <TableHeader className="sr-only">
            <TableRow>
              <TableHead>Datum</TableHead>
              <TableHead>Zeit</TableHead>
              <TableHead>Dauer</TableHead>
              <TableHead>Leistung</TableHead>
              <TableHead>Mitarbeiter:in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {latestServices.map((s) => (
              <LinkRow key={s.id} to={`/services/${s.id}`}>
                <TableCell className="whitespace-nowrap tabular-nums">
                  <RowLink to={`/services/${s.id}`}>
                    {formatDate(s.start)}
                  </RowLink>
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatTime(s.start)}–{formatTime(endOf(s))}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{formatMinutes(s.minutes)}</TableCell>
                <TableCell className="whitespace-normal">
                  <ServiceText s={s} />
                </TableCell>
                <TableCell className="whitespace-normal break-words">{employeeOf(s)}</TableCell>
              </LinkRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <ul className="divide-y">
          {latestServices.map((s) => (
            <li key={s.id}>
              <Link to={`/services/${s.id}`} className="block space-y-0.5 px-4 py-3 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                <ServiceText s={s} />
                <span className="block text-muted-foreground tabular-nums">
                  {formatDate(s.start)} · {formatTime(s.start)}–{formatTime(endOf(s))} · {formatMinutes(s.minutes)}
                </span>
                <span className="block text-muted-foreground">{employeeOf(s)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {latestServices.length > 0 && link.footer}
    </Panel>
  )
}
