import {HttpErrorResponse} from '@angular/common/http';
import {describe, expect, it} from 'vitest';
import {deleteFailureMessage} from './delete-error';

const conflict = (message: string) =>
  new HttpErrorResponse({status: 409, error: {code: 'delete.in_use', message}});

describe('deleteFailureMessage', () => {
  it('nennt die verknüpften Daten bei delete.in_use', () => {
    expect(deleteFailureMessage(conflict('hour type is in use by 7 services and 1 hour corridors and cannot be deleted')))
      .toBe('Löschen nicht möglich: Es sind noch 7 Leistungen, 1 Stundenkorridore verknüpft.');
  });

  it('fällt sonst auf die allgemeine Meldung zurück', () => {
    expect(deleteFailureMessage(new HttpErrorResponse({status: 500}))).toBe('Fehler beim löschen');
    expect(deleteFailureMessage(new HttpErrorResponse({status: 409, error: 'client is archived'}))).toBe('Fehler beim löschen');
  });
});
