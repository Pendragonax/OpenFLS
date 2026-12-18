import { CheckCircle2, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/errors";
import { Disclosure } from "@/components/disclosure";
import { EntityLink } from "@/components/entity-link";
import { ErrorState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Panel, ToneTag } from "@/features/clients/OverviewCards";
import { formatDate, formatMinutes } from "@/lib/time";
import {
  useAllocationCoverage,
  useClientAllocations,
  type AllocationCoveragePlan,
  type AllocationSet,
  type AllocationShare,
  type ClientAllocationPlan,
  type CoverageFigures,
} from "./api";
import { CoverageLine } from "./CoverageLine";
import { shareMinutes } from "./model";

/**
 * Klient:innen-Hub: wer wie viel von den laufenden und kommenden Hilfeplänen übernimmt (Stand heute mit Anteil und Stunden pro Woche, weitere Stände
 * darunter). Nur für Leitung (ihre Bereiche) und Admins; ohne Recht (403), ohne Hilfeplan oder bei ausgeschalteten Zuteilungen steht nichts da. Nur lesend,
 * „Bearbeiten“ führt zum Zuteilungs-Editor des Bereichs.
 */
export function ClientAllocationPanel({ clientId }: { clientId: number }) {
  const query = useClientAllocations(clientId);
  if (query.isPending) return null;
  if (query.isError)
    return query.error instanceof ApiError &&
      query.error.status === 403 ? null : (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    );
  if (query.data.length === 0) return null;
  // Ein Bereich: „Bearbeiten“ im Panel-Kopf; bei mehreren Bereichen je Hilfeplan.
  const single =
    new Set(query.data.map((plan) => plan.institutionId)).size === 1;
  return (
    <Panel
      title="Zuteilung"
      flush
      action={
        single ? (
          <EditLink institutionId={query.data[0].institutionId} />
        ) : undefined
      }
    >
      <ul className="space-y-3 p-3">
        {query.data.map((plan) => (
          <PlanAllocation
            key={plan.assistancePlanId}
            plan={plan}
            editLink={!single}
          />
        ))}
      </ul>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Nur laufende und kommende Hilfepläne.
      </p>
    </Panel>
  );
}

function EditLink({ institutionId }: { institutionId: number }) {
  return (
    <Button asChild variant="outline" size="sm" className="h-11 bg-card md:h-8">
      <Link to={`/institutions/${institutionId}/allocation`}>
        <Pencil aria-hidden /> Bearbeiten
      </Link>
    </Button>
  );
}

function PlanAllocation({
  plan,
  editLink,
}: {
  plan: ClientAllocationPlan;
  editLink: boolean;
}) {
  const current = plan.stands.find(
    (s) => s.validFrom === plan.currentValidFrom,
  );
  const others = plan.stands.filter((s) => s !== current);
  const factor = plan.factor.applied;
  // Wochenplanung nur für laufende Pläne; fehlt sie (Laden, Fehler, 403/409), steht die Zuteilung ohne Planung da.
  const coverage = useAllocationCoverage(plan.institutionId).data?.plans.find(
    (c) => c.assistancePlanId === plan.assistancePlanId,
  );
  return (
    <li className="overflow-hidden rounded-md border">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 bg-muted px-4 py-3">
        <div className="min-w-0">
          <h4 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            <EntityLink
              target={{ kind: "institution", id: plan.institutionId }}
            >
              {plan.institutionName}
            </EntityLink>
            <ToneTag tone={plan.phase === "ACTIVE" ? "ok" : "neutral"}>
              {plan.phase === "ACTIVE" ? "Läuft" : "Geplant"}
            </ToneTag>
          </h4>
          {/* Die Wochenstunden des Plans stehen nur hier; die Personenzeilen nennen ihren Anteil daran. */}
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatDate(plan.start)} – {formatDate(plan.end)} ·{" "}
            {factor
              ? `Genehmigt ${formatMinutes(plan.approvedWeeklyMinutes)} · Zu planen ${formatMinutes(plan.plannedWeeklyMinutes)} pro Woche`
              : `${formatMinutes(plan.approvedWeeklyMinutes)} pro Woche`}
          </p>
        </div>
        {editLink && <EditLink institutionId={plan.institutionId} />}
      </div>
      {current ? (
        <Rows
          set={current}
          plan={plan}
          coverage={coverage}
          showStand={others.length > 0}
        />
      ) : (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">
          Noch niemand zugeteilt.
        </p>
      )}
      {others.length > 0 && (
        <div className="border-t px-4 py-3">
          <Disclosure title={`Weitere Stände (${others.length})`}>
            <ul className="space-y-3">
              {others.map((set) => (
                <li key={set.validFrom} className="space-y-1">
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Stand ab {formatDate(set.validFrom)}
                  </p>
                  <ul
                    aria-label={`Stand ab ${formatDate(set.validFrom)}`}
                    className="divide-y rounded-md border"
                  >
                    {set.shares.map((share) => (
                      <li
                        key={share.employeeId}
                        className="px-3 py-1.5 text-sm"
                      >
                        <PersonName share={share} plan={plan} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      )}
    </li>
  );
}

const hoursOf = (plan: ClientAllocationPlan, percent: number) =>
  formatMinutes(
    shareMinutes(
      plan.factor.applied
        ? plan.plannedWeeklyMinutes
        : plan.approvedWeeklyMinutes,
      percent,
    ),
  );

function PersonName({
  share,
  plan,
}: {
  share: AllocationShare;
  plan: ClientAllocationPlan;
}) {
  return (
    <span className="min-w-0 text-sm">
      <span className="font-medium">
        <EntityLink target={{ kind: "employee", id: share.employeeId }}>
          {share.employeeLastName}, {share.employeeFirstName}
        </EntityLink>
      </span>{" "}
      <span className="text-muted-foreground tabular-nums">
        · {share.percent} % · {hoursOf(plan, share.percent)}
        <span className="sr-only"> pro Woche</span>
      </span>
    </span>
  );
}

/**
 * Heutiger Stand wie „Planung diese Woche“ auf Start: eine Zeile je Person, Abweichungen mit Balken (Geleistet, offen Geplantes, Soll), passende in einer Zeile
 * („Geleistet plus Geplantes / Soll, Passt“). Vorweg „Gesamt“ für den ganzen Hilfeplan. Ohne Wochenplanung (kommende Pläne) nur Name, Anteil und Stunden.
 */
function Rows({
  set,
  plan,
  coverage,
  showStand,
}: {
  set: AllocationSet;
  plan: ClientAllocationPlan;
  coverage: AllocationCoveragePlan | undefined;
  showStand: boolean;
}) {
  return (
    <div className="border-t">
      {showStand && (
        <p className="px-4 pt-2 text-xs text-muted-foreground tabular-nums">
          Stand ab {formatDate(set.validFrom)}
        </p>
      )}
      <ul
        aria-label={`Stand ab ${formatDate(set.validFrom)}`}
        className="divide-y"
      >
        {coverage && (
          <li>
            <WeekRow
              figures={coverage}
              name={<span className="text-sm font-semibold">Gesamt</span>}
              label="Planung der Woche: Gesamt"
              extra={
                coverage.unassignedOpenMinutes > 0
                  ? `davon ${formatMinutes(coverage.unassignedOpenMinutes)} ohne Zuweisung`
                  : undefined
              }
            />
          </li>
        )}
        {set.shares.map((share) => {
          const week = coverage?.shares.find(
            (c) => c.employeeId === share.employeeId,
          );
          const name = <PersonName share={share} plan={plan} />;
          return (
            <li key={share.employeeId}>
              {week ? (
                <WeekRow
                  figures={week}
                  name={name}
                  label={`Planung der Woche: ${share.employeeFirstName} ${share.employeeLastName}`}
                />
              ) : (
                <div className="px-4 py-2">{name}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Wie auf Start: Abweichung mit Balken, passend in einer Zeile mit Status rechts. */
function WeekRow({
  figures,
  name,
  label,
  extra,
}: {
  figures: CoverageFigures;
  name: ReactNode;
  label: string;
  extra?: string;
}) {
  if (figures.status !== "OK") {
    return (
      <div className="px-4 py-3">
        <CoverageLine
          figures={figures}
          name={name}
          label={label}
          note={
            extra && <p className="text-xs text-muted-foreground">{extra}</p>
          }
        />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2">
      {name}
      <span className="flex shrink-0 items-center gap-2 text-xs">
        <span className="text-muted-foreground tabular-nums">
          <span className="sr-only">
            Geleistet {formatMinutes(figures.doneMinutes)}, geplant{" "}
            {formatMinutes(figures.openMinutes)}, Soll{" "}
            {formatMinutes(figures.targetMinutes)}
          </span>
          <span aria-hidden>
            {formatMinutes(figures.doneMinutes + figures.openMinutes).replace(
              " h",
              "",
            )}{" "}
            / {formatMinutes(figures.targetMinutes)}
          </span>
          {extra && <span> · {extra}</span>}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-success">
          <CheckCircle2 className="size-3.5" aria-hidden /> Passt
        </span>
      </span>
    </div>
  );
}
