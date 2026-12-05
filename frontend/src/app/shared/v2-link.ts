/** Basispfad der neuen Oberfläche (frontend-v2), vom Backend unter /v2/ ausgeliefert. */
export const V2_BASE = '/v2'

const RULES: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^\/services\/my(\/|$)/, () => '/services'],
  [/^\/services\/all(\/|$)/, () => '/services?view=all'],
  [/^\/services\/edit\/(\d+)$/, (m) => `/services/${m[1]}/edit`],
  [/^\/services\/new(\/|$)/, () => '/services/new'],
  [/^\/hour_reports(\/|$)/, () => '/hour_reports'],
  [/^\/employees\/detail\/(\d+)$/, (m) => `/employees/${m[1]}`],
  [/^\/employees\/new$/, () => '/employees/new'],
  [/^\/employees$/, () => '/employees'],
  [/^\/institutions\/detail\/(\d+)$/, (m) => `/institutions/${m[1]}`],
  [/^\/institutions\/new$/, () => '/institutions/new'],
  [/^\/institutions$/, () => '/institutions'],
  [/^\/categories$/, () => '/categories'],
  [/^\/category\/detail\/(\d+)$/, (m) => `/categories/${m[1]}`],
  [/^\/category\/new$/, () => '/categories/new'],
  [/^\/sponsors\/detail\/(\d+)$/, (m) => `/sponsors/${m[1]}`],
  [/^\/sponsors$/, () => '/sponsors'],
  [/^\/clients\/(?:detail|dashboard)\/(\d+)$/, (m) => `/clients/${m[1]}`],
  [/^\/clients\/new$/, () => '/clients/new'],
  [/^\/clients$/, () => '/clients'],
  [/^\/assistance_plans\/analysis\/(\d+)(\/.*)?$/, (m) => `/assistance_plans/${m[1]}`],
  [/^\/assistance_plans\/edit\/(\d+)$/, (m) => `/assistance_plans/${m[1]}/edit`],
  [/^\/assistance_plans\/new\/(\d+)$/, (m) => `/clients/${m[1]}/assistance_plans/new`],
  [/^\/hour_types$/, () => '/hour_types'],
  [/^\/hour_corridors$/, () => '/hour_corridors'],
]

/**
 * Übersetzt eine Angular-Route in die passende Seite der neuen Oberfläche.
 * Ohne Entsprechung führt der Link zur Startseite der neuen Oberfläche.
 */
export function toV2Url(angularUrl: string): string {
  const path = angularUrl.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  for (const [pattern, build] of RULES) {
    const match = path.match(pattern)
    if (match) return `${V2_BASE}${build(match)}`
  }
  return `${V2_BASE}/`
}
