import { ChevronRight, ClipboardList, DatabaseBackup, ScrollText } from 'lucide-react'
import { Link, Route, Routes } from 'react-router-dom'
import { BackupPage } from './backup/BackupPage'
import { AssistancePlanSettingsPage } from './hilfeplaene/AssistancePlanSettingsPage'
import { LogLevelsPage } from './protokolle/LogLevelsPage'
import { LogsPage } from './protokolle/LogsPage'
import { pageWidth } from '@/lib/layout'

const sections = [
  { to: 'logs', label: 'Protokolle', description: 'Live-Protokoll, Filter, Export, Log-Level', icon: ScrollText },
  { to: 'assistance-plans', label: 'Hilfepläne und Übersicht', description: 'Schwellen für „läuft bald aus“ und „lange keine Leistung“, Wochenverlauf', icon: ClipboardList },
  { to: 'backup', label: 'Datensicherung', description: 'Zustand der Sicherung, Verlauf, Wiederherstellung', icon: DatabaseBackup }]

function SettingsIndex() {
  return (
    <div className={`${pageWidth.narrow} space-y-3`}>
      <ul className="space-y-2">
        {sections.map(({ to, label, description, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="flex min-h-14 items-center gap-3 rounded-md border bg-card px-4 py-3 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring">
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Routen unter `/settings` (Admin): Uebersicht und Unterseiten.  */
export function SettingsRoutes() {
  return (
    <Routes>
      <Route index element={<SettingsIndex />} />
      <Route path="logs" element={<LogsPage />} />
      <Route path="logs/levels" element={<LogLevelsPage />} />
      <Route path="assistance-plans" element={<AssistancePlanSettingsPage />} />
      <Route path="backup" element={<BackupPage />} />
    </Routes>
  )
}
