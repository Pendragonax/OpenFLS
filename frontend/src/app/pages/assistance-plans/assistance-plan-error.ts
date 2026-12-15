import {HttpErrorResponse} from '@angular/common/http';

/** Verständliche Meldung für Fehler beim Speichern eines Hilfeplans (Backend liefert Status und englischen Text). */
export function assistancePlanSaveError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Fehler beim speichern';
  }
  const body = typeof error.error === 'string' ? error.error : typeof error.error?.message === 'string' ? error.error.message : '';
  switch (error.status) {
    case 400:
      return body.includes('end must be after start') ? 'Das Ende muss nach dem Beginn liegen.' : 'Fehler beim speichern';
    case 403:
      if (body.includes('only admins may remove goals')) return 'Ziele dürfen nur von Administratoren entfernt werden.';
      return 'Keine Berechtigung für diesen Bereich.';
    case 409: {
      const outside = body.match(/^(\d+) services/);
      if (outside) return `${outside[1]} Leistungen lägen außerhalb des neuen Zeitraums.`;
      const inUse = body.match(/goal '(.*)' is in use by (?:(\d+) services)?(?: and )?(?:(\d+) evaluations)? and cannot be deleted/);
      if (inUse) return `Ziel „${inUse[1]}“ kann nicht entfernt werden: ${inUse[2] ?? 0} Leistungen und ${inUse[3] ?? 0} Evaluationen verknüpft.`;
      return 'Konflikt beim speichern';
    }
    default:
      return 'Fehler beim speichern';
  }
}
