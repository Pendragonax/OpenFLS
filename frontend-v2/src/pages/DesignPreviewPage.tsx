import { CalendarClock, CalendarDays, ChevronRight, FileClock, Plus, Search, Timer } from 'lucide-react'
import { CorridorMeter, SollMeter, type MeterStatus } from '@/components/meters'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** Kategorie-Farben (Klient:innen, Stundenarten): getrennt von den Statusfarben. */
const tone = {
  1: { solid: 'bg-chart-1', soft: 'bg-chart-1-soft', text: 'text-chart-1' },
  2: { solid: 'bg-chart-2', soft: 'bg-chart-2-soft', text: 'text-chart-2' },
  3: { solid: 'bg-chart-3', soft: 'bg-chart-3-soft', text: 'text-chart-3' },
  4: { solid: 'bg-chart-4', soft: 'bg-chart-4-soft', text: 'text-chart-4' },
  5: { solid: 'bg-chart-5', soft: 'bg-chart-5-soft', text: 'text-chart-5' },
} as const

const kpis = [
  { label: 'Heute', value: '3,5 h', icon: Timer },
  { label: 'Diese Woche', value: '18 h', icon: CalendarDays },
  { label: 'Offene Einträge', value: '2', icon: FileClock },
  { label: 'Fällig', value: '4', icon: CalendarClock },
] as const

type Plan =
  | { name: string; initials: string; tone: 1 | 2 | 3 | 4 | 5; kind: 'soll'; value: number; approved: number; expected: number; status: MeterStatus }
  | { name: string; initials: string; tone: 1 | 2 | 3 | 4 | 5; kind: 'corridor'; value: number; min: number; max: number; status: MeterStatus }

const plans: Plan[] = [
  { name: 'Anna Beispiel', initials: 'AB', tone: 1, kind: 'soll', value: 87.5, approved: 120, expected: 96, status: 'warn' },
  { name: 'Ben Muster', initials: 'BM', tone: 2, kind: 'corridor', value: 52, min: 40, max: 60, status: 'ok' },
  { name: 'Clara Test', initials: 'CT', tone: 5, kind: 'soll', value: 21, approved: 60, expected: 44, status: 'off' },
  { name: 'David Probe', initials: 'DP', tone: 4, kind: 'corridor', value: 28, min: 40, max: 60, status: 'warn' },
]

function Avatar({ initials, t }: { initials: string; t: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-md text-sm font-bold', tone[t].soft, tone[t].text)} aria-hidden>
      {initials}
    </span>
  )
}

/** Nur zur Look-Abnahme der Design-Tokens (Route /design), keine Fachseite. */
export function DesignPreviewPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Designvorschau</h1>
        <p className="text-sm text-muted-foreground">
          Aubergine als Marke, Kategorie-Farben für Zuordnung, Statusfarben nur für Zustände. Bitte in Mobil-, Tablet- und Desktop-Breite prüfen.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label} className="py-4">
            <CardContent className="flex items-center gap-3 px-4">
              <k.icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <div className="text-xl font-semibold tabular-nums">{k.value}</div>
                <div className="truncate text-xs text-muted-foreground">{k.label}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-[1.5fr_1fr]">
        <Card className="gap-0 overflow-hidden py-0">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Hilfepläne</h2>
          <CardContent className="p-0">
            {plans.map((plan) => (
              <button
                key={plan.name}
                type="button"
                className="flex w-full items-start gap-3 border-b px-4 py-3 text-left last:border-b-0 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2"
              >
                <Avatar initials={plan.initials} t={plan.tone} />
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="block truncate font-semibold">{plan.name}</span>
                  {plan.kind === 'soll' ? (
                    <SollMeter label={`Hilfeplan ${plan.name}`} value={plan.value} approved={plan.approved} expected={plan.expected} status={plan.status} />
                  ) : (
                    <CorridorMeter label={`Hilfeplan ${plan.name}`} value={plan.value} min={plan.min} max={plan.max} status={plan.status} />
                  )}
                </span>
                <ChevronRight className="mt-2.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Schnell erfassen</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="who">Klient:in</Label>
                <div className="relative">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input id="who" placeholder="Name suchen" className="pl-9" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="start">Beginn</Label>
                  <Input id="start" type="time" defaultValue="09:00" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="end">Ende</Label>
                  <Input id="end" type="time" defaultValue="10:30" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button>
                  <Plus /> Speichern
                </Button>
                <Button variant="outline">Abbrechen</Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Farbsystem</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <div className="mb-1.5 font-semibold text-muted-foreground">Kategorien</div>
                <div className="flex flex-wrap gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((t) => (
                    <Badge key={t} className={cn(tone[t].soft, tone[t].text)}>
                      <span className={cn('size-2 rounded-full', tone[t].solid)} /> Farbe {t}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 font-semibold text-muted-foreground">Status</div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge className="bg-success-soft text-success">Im Plan</Badge>
                  <Badge className="bg-warning-soft text-warning">Prüfen</Badge>
                  <Badge className="bg-danger-soft text-destructive">Abweichung</Badge>
                  <Badge className="bg-info-soft text-info">Hinweis</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}
