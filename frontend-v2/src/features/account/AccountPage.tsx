import { KeyRound, Monitor, Moon, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCurrentUser, type CurrentUser } from '@/auth/useCurrentUser'
import { Panel } from '@/features/clients/OverviewCards'
import { roleKind, roleLabels } from '@/features/employees/api'
import { useInstitutions } from '@/features/institutions/api'
import { rights, RightIcons, RightsLegend } from '@/features/institutions/rights'
import { setThemeChoice, useTheme, type ThemeChoice } from '@/lib/theme'
import { pageWidth } from '@/lib/layout'

/** Mein Konto (`/account`): Profil und Zugriffsrechte lesend, Passwort auf eigener Seite. Änderungen am Profil macht die Verwaltung. */
export function AccountPage() {
  const query = useCurrentUser()
  return (
    <div className={`${pageWidth.narrow} space-y-6`}>
      <h2 className="sr-only">Profil und Zugriffsrechte</h2>
      <p className="text-sm text-muted-foreground">Persönliche Angaben. Änderungen am Profil nimmt die Verwaltung vor.</p>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(user) => (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Profile user={user} />
            <Rights user={user} />
            <Appearance />
          </div>
        )}
      </QueryBoundary>
    </div>
  )
}

function Profile({ user }: { user: CurrentUser }) {
  const rows: [string, string | undefined][] = [
    ['Name', `${user.firstName} ${user.lastName}`],
    ['Benutzername', user.access?.username],
    ['E-Mail', user.email],
    ['Telefon', user.phonenumber],
    ['Rolle', roleLabels[roleKind({ access: user.access && { id: user.id, username: user.access.username ?? '', role: user.access.role } })]],
  ]
  return (
    <Panel title="Profil" flush>
      <dl className="divide-y">
        {rows.map(([label, value]) => (
          <div key={label} className="px-4 py-2.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm">{value || '–'}</dd>
          </div>
        ))}
      </dl>
      <div className="border-t p-3">
        <Button asChild variant="outline" size="sm" className="max-sm:w-full">
          <Link to="/account/password">
            <KeyRound aria-hidden /> Passwort ändern
          </Link>
        </Button>
      </div>
    </Panel>
  )
}

function Rights({ user }: { user: CurrentUser }) {
  const institutions = useInstitutions()
  const rows = user.permissions ?? []
  return (
    <Panel title={`Zugriffsrechte (${rows.length})`} flush>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">Keine Bereiche zugewiesen.</p>
      ) : (
        <>
          <ul className="divide-y">
            {rows.map((p) => (
              <li key={p.institutionId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <p className="min-w-0 truncate text-sm font-medium">{institutions.data?.find((i) => i.id === p.institutionId)?.name ?? '…'}</p>
                <RightIcons granted={rights.filter(({ key }) => p[key]).map(({ label }) => label)} />
              </li>
            ))}
          </ul>
          <RightsLegend />
        </>
      )}
    </Panel>
  )
}

const themeOptions: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Hell', Icon: Sun },
  { value: 'dark', label: 'Dunkel', Icon: Moon },
]

/** Darstellung (hell, dunkel, wie das Gerät); gilt nur für dieses Gerät. */
function Appearance() {
  const { choice } = useTheme()
  return (
    <Panel title="Darstellung" flush>
      <fieldset className="p-4">
        <legend className="sr-only">Darstellung</legend>
        <div className="grid grid-cols-3 gap-2">
          {themeOptions.map(({ value, label, Icon }) => (
            <label
              key={value}
              className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border text-sm has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:font-semibold has-[:checked]:text-accent-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring md:h-9"
            >
              <input type="radio" name="theme" className="sr-only" value={value} checked={choice === value} onChange={() => setThemeChoice(value)} />
              <Icon className="size-4" aria-hidden /> {label}
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Gilt nur für dieses Gerät. „System“ folgt der Einstellung des Geräts.</p>
      </fieldset>
    </Panel>
  )
}
