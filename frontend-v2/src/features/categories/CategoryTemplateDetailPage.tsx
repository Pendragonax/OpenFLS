import { ChevronRight, Pencil, Plus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { EmptyState, QueryBoundary } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useCategoryTemplates, type CategoryTemplate } from './api'
import { useHighlight } from '@/hooks/useHighlight'
import { pageWidth } from '@/lib/layout'
import { LinkRow, RowLink } from '@/components/list'

const listPath = '/categories'
const rowSelector = (id: number) => `[data-category-id="${id}"]`

/** Vorlage: Eckdaten und ihre Kategorien; Bearbeiten und Kategorien pflegen laufen über eigene Seiten. */
export function CategoryTemplateDetailPage() {
  const { id } = useParams()
  const query = useCategoryTemplates()
  return (
    <div className={`${pageWidth.narrow} space-y-6`}>
      <QueryBoundary query={query} loading={<Skeleton className="h-64 w-full" />}>
        {(all) => {
          const template = all.find((t) => t.id === Number(id))
          return template ? (
            <Detail template={template} />
          ) : (
            <EmptyState
              title="Vorlage nicht gefunden"
              description="Sie wurde gelöscht oder es gibt sie nicht."
              action={
                <Button asChild variant="outline">
                  <Link to={listPath}>Zur Liste</Link>
                </Button>
              }
            />
          )
        }}
      </QueryBoundary>
    </div>
  )
}

function Detail({ template }: { template: CategoryTemplate }) {
  const highlightId = useHighlight(rowSelector, template)
  const items = [...template.categories].sort((a, b) => a.title.localeCompare(b.title, 'de'))
  return (
    <>
      <PageHeader
        trail={[{ to: listPath, label: 'Kategorien' }]}
        current={template.title}
        title={template.title}
        description={template.withoutClient ? 'Ohne Klient:in' : 'Mit Klient:in'}
        actions={
          <Button asChild variant="outline">
            <Link to="edit">
              <Pencil /> Bearbeiten
            </Link>
          </Button>
        }
      />

      {template.description && <p className="text-sm break-words whitespace-pre-line text-muted-foreground">{template.description}</p>}

      <section aria-labelledby="items-title" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id="items-title" className="font-semibold">
            Kategorien <span className="font-normal text-muted-foreground tabular-nums">({items.length})</span>
          </h3>
          <Button asChild>
            <Link to="items/new">
              <Plus /> Neue Kategorie
            </Link>
          </Button>
        </div>

        {items.length === 0 ? (
          <EmptyState title="Noch keine Kategorien" description="Die erste Kategorie dieser Vorlage anlegen." />
        ) : (
          <>
            <div className="hidden rounded-md border bg-card md:block">
              <Table aria-label="Kategorien der Vorlage">
                <TableHeader>
                  <TableRow>
                    <TableHead>Titel</TableHead>
                    <TableHead>Kürzel</TableHead>
                    <TableHead>Face-to-Face</TableHead>
                    <TableHead>Beschreibung</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((c) => (
                    <LinkRow key={c.id} data-category-id={c.id} to={`items/${c.id}`} highlighted={highlightId === c.id}>
                      <TableCell className="font-medium">
                        <RowLink to={`items/${c.id}`}>
                          {c.title}
                        </RowLink>
                      </TableCell>
                      <TableCell className="tabular-nums">{c.shortcut}</TableCell>
                      <TableCell>{c.faceToFace ? 'Ja' : 'Nein'}</TableCell>
                      <TableCell className="max-w-64 truncate text-muted-foreground">{c.description}</TableCell>
                    </LinkRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="space-y-2 md:hidden">
              {items.map((c) => (
                <li key={c.id} data-category-id={c.id}>
                  <Link
                    to={`items/${c.id}`}
                    className={cn(
                      'flex min-h-14 w-full items-center gap-3 rounded-md border bg-card px-4 py-3 transition-colors duration-700 focus-visible:outline-2 focus-visible:outline-ring',
                      highlightId === c.id && 'bg-success-soft',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {c.shortcut} · {c.faceToFace ? 'Face-to-Face' : 'Nicht Face-to-Face'}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  )
}
