function focusField(field: string) {
  const el = field === 'assistancePlanId' ? document.querySelector<HTMLElement>('input[name="assistancePlan"]') : document.getElementById(field)
  const target = el && !['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) ? (el.querySelector<HTMLElement>('input, select, textarea') ?? el) : el
  target?.scrollIntoView?.({ block: 'center' })
  target?.focus()
}

/** „Noch offen“: erklärt, warum Speichern gesperrt ist; jeder Eintrag springt zum Feld. */
export function MissingList({ items }: { items: { key: string; label: string; field: string }[] }) {
  return (
    <div aria-live="polite">
      {items.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm text-muted-foreground">
          <span>Noch offen:</span>
          {items.map((m, i) => (
            <span key={m.key}>
              <button type="button" onClick={() => focusField(m.field)} className="-my-3 inline-flex min-h-11 items-center rounded-sm px-0.5 font-medium text-foreground underline underline-offset-2 md:-my-1.5 md:min-h-8 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
                {m.label}
              </button>
              {i < items.length - 1 && ','}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

