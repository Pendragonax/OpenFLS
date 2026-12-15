import {HttpErrorResponse} from '@angular/common/http';

const usageLabels: Record<string, string> = {
  'assistance plans': 'Hilfepläne',
  'assistance plan hours': 'Stundenvorgaben von Hilfeplänen',
  'goal hours': 'Stundenvorgaben von Zielen',
  'hour corridors': 'Stundenkorridore',
  'services': 'Leistungen',
  'evaluations': 'Evaluationen',
  'goals': 'Ziele',
  'clients': 'Klient:innen',
  'service entries': 'Leistungen',
};

/** Meldung für ein gescheitertes Löschen: bei `delete.in_use` (409) mit den abhängigen Daten, sonst allgemein. */
export function deleteFailureMessage(error: unknown): string {
  const body = error instanceof HttpErrorResponse ? error.error : null;
  if (error instanceof HttpErrorResponse && error.status === 409 && body?.code === 'delete.in_use') {
    const usage = String(body.message ?? '').match(/ is in use by (.+) and cannot be deleted$/)?.[1];
    if (usage) {
      const parts = usage.split(/, | and /).map(part => {
        const m = part.match(/^(\d+) (.+)$/);
        return m ? `${m[1]} ${usageLabels[m[2]] ?? m[2]}` : part;
      });
      return `Löschen nicht möglich: Es sind noch ${parts.join(', ')} verknüpft.`;
    }
    return 'Löschen nicht möglich: Es sind noch Daten verknüpft.';
  }
  return 'Fehler beim löschen';
}
