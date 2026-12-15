import { Logo } from '@/components/logo'
import { useQueryClient } from '@tanstack/react-query'
import { LogOut, Menu, Settings, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ErrorState } from '@/components/states'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { clearDraft } from '@/auth/drafts'
import { destroyToken } from '@/auth/tokenStorage'
import { hasRole } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useCurrentUser'
import { useSessionTimeLeft } from '@/auth/useSessionTimeLeft'
import { cn } from '@/lib/utils'
import { HeaderSlotContext, PageTitleContext } from './header-slot'
import { NavList, NavTip, navLinkClass } from './NavList'
import { homePath, settingsPath, titleForPath, visibleNavItems } from './navigation'

/**
 * Responsive Rahmen der angemeldeten App:
 * Desktop (lg) Sidebar mit Beschriftung, Tablet (md) Icon-Leiste,
 * Mobil Bottom-Navigation mit Drawer fuer die uebrigen Eintraege.
 */
export function AppShell() {
  const { data: user, role, isError, error, refetch } = useCurrentUser()
  const { label: timeLeft, soon: sessionEnding } = useSessionTimeLeft()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [menuOpen, setMenuOpen] = useState(false)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const [pageTitle, setPageTitle] = useState<string | undefined>(undefined)
  const mainRef = useRef<HTMLElement>(null)
  const areaTitle = titleForPath(location.pathname)

  // Browser-Tab: „Unterseite – Bereich – OpenFLS“ (Titel der Seite, Bereich, Anwendung).
  useEffect(() => {
    document.title = [pageTitle, areaTitle, 'OpenFLS'].filter((part, i, all) => part && all.indexOf(part) === i).join(' – ')
  }, [pageTitle, areaTitle])

  const items = visibleNavItems(role)
  const primaryItems = items.filter((i) => i.primary)
  // Mobiles Menü: nur, was nicht schon in der unteren Leiste steht.
  const menuItems = items.filter((i) => !i.primary)
  const isAdmin = role ? hasRole(role, 'admin') : false
  const userName = user ? `${user.firstName} ${user.lastName}` : ''

  function logout() {
    clearDraft()
    destroyToken()
    queryClient.clear()
    navigate('/login', { replace: true })
  }

  const accountActions = (labels: 'lg' | 'always', onNavigate?: () => void) => (
    <div className="space-y-0.5">
      <NavTip label="Mein Konto" labels={labels}>
        <NavLink to="/account" aria-label="Mein Konto" onClick={onNavigate} className={({ isActive }) => navLinkClass(isActive, labels)}>
          <UserRound className="size-5 shrink-0" aria-hidden />
          <span className={cn(labels === 'lg' && 'hidden lg:inline')}>Mein Konto</span>
        </NavLink>
      </NavTip>
      {isAdmin && (
        <NavTip label="Einstellungen" labels={labels}>
          <NavLink to={settingsPath} aria-label="Einstellungen" onClick={onNavigate} className={({ isActive }) => navLinkClass(isActive, labels)}>
            <Settings className="size-5 shrink-0" aria-hidden />
            <span className={cn(labels === 'lg' && 'hidden lg:inline')}>Einstellungen</span>
          </NavLink>
        </NavTip>
      )}
      <NavTip label="Abmelden" labels={labels}>
        <button type="button" aria-label="Abmelden" onClick={logout} className={cn(navLinkClass(false, labels), 'w-full')}>
          <LogOut className="size-5 shrink-0" aria-hidden />
          <span className={cn(labels === 'lg' && 'hidden lg:inline')}>Abmelden</span>
        </button>
      </NavTip>
    </div>
  )

  const userInfo = (
    <div className="px-3 py-2 text-sm">
      <div className="truncate font-semibold">{userName || '…'}</div>
      <div className={cn('text-xs', sessionEnding ? 'font-semibold text-destructive' : 'text-muted-foreground')} role={sessionEnding ? 'status' : undefined}>
        Abmeldung in {timeLeft}
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          mainRef.current?.focus()
          mainRef.current?.scrollIntoView()
        }}
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50 focus-visible:rounded-md focus-visible:border focus-visible:bg-card focus-visible:px-4 focus-visible:py-2 focus-visible:text-sm focus-visible:font-medium focus-visible:shadow-md"
      >
        Zum Inhalt springen
      </a>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-16 flex-col border-r bg-sidebar md:flex lg:w-60" aria-label="Hauptnavigation">
        <NavTip label="Startseite" labels="lg">
          <Link to={homePath} aria-label="OpenFLS, zur Startseite" className="flex h-14 items-center justify-center gap-2 border-b px-3 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring lg:justify-start">
            <Logo className="h-7 w-auto" />
            <span className="hidden text-base font-bold lg:inline">OpenFLS</span>
          </Link>
        </NavTip>
        <nav className="flex-1 space-y-2 overflow-y-auto p-2">
          <NavList items={items} labels="lg" />
        </nav>
        <div className="space-y-1 border-t p-2">
          <div className="hidden lg:block">{userInfo}</div>
          {accountActions('lg')}
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col md:pl-16 lg:pl-60">
        <header className="group/header sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-card px-4 md:px-6">
          <Link to={homePath} aria-label="OpenFLS, zur Startseite" className="-ml-2 flex size-11 shrink-0 items-center justify-center md:hidden">
            <Logo className="h-7 w-auto" />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold group-has-[[data-back]]/header:sr-only">{areaTitle}</h1>
          {/* Pfad der Unterseite (per Portal aus `PageHeader`); verdrängt Titel und mobil den Namen. */}
          <div ref={setHeaderSlot} className="min-w-0 empty:hidden group-has-[[data-back]]/header:flex-1" />
          <Link to="/account" aria-label="Mein Konto" className="flex min-h-11 items-center truncate text-sm text-muted-foreground hover:underline md:hidden group-has-[[data-back]]/header:hidden">
            {userName}
          </Link>
        </header>
        <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 p-4 pb-24 outline-none md:p-6 md:pb-6">
          {isError ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : (
            <HeaderSlotContext.Provider value={headerSlot}>
              <PageTitleContext.Provider value={setPageTitle}>
                <Outlet />
              </PageTitleContext.Provider>
            </HeaderSlotContext.Provider>
          )}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Schnellzugriff">
        {primaryItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === homePath}
            className={({ isActive }) =>
              cn('flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-1 text-xs font-medium', isActive ? 'text-primary' : 'text-muted-foreground')
            }
          >
            <item.icon className="size-5" aria-hidden />
            <span className="truncate">{item.shortLabel ?? item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-1 text-xs font-medium text-muted-foreground"
        >
          <Menu className="size-5" aria-hidden />
          Menü
        </button>
      </nav>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-lg pb-[env(safe-area-inset-bottom)] md:hidden">
          <SheetHeader>
            <SheetTitle>Menü</SheetTitle>
            <SheetDescription className="sr-only">Weitere Bereiche der Anwendung</SheetDescription>
          </SheetHeader>
          <nav className="space-y-2 px-2 pb-2" aria-label="Weitere Bereiche">
            {menuItems.length > 0 && <NavList items={menuItems} labels="always" onNavigate={() => setMenuOpen(false)} />}
            <div className="border-t pt-2">
              {userInfo}
              {accountActions('always', () => setMenuOpen(false))}
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  )
}
