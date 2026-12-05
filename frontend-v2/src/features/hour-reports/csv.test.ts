import { describe, expect, it } from 'vitest'
import type { MonthlySummary, YearRow } from './api'
import { csvHours, monthCsv, yearCsv } from './csv'

describe('csvHours', () => {
  it('wandelt Zeit-Doubles in h:mm um', () => {
    expect(csvHours(10.3)).toBe('10:30')
    expect(csvHours(0)).toBe('0:00')
    expect(csvHours(-1.15)).toBe('-1:15')
  })
})

describe('monthCsv', () => {
  it('schreibt Gesamt zuerst, dann die Hilfepläne nach Namen, Prozent mit Komma', () => {
    const summary: MonthlySummary = {
      year: 2026,
      month: 3,
      approvedHours: 30.3,
      executedHours: 20.3,
      executedPercent: 67.2,
      missingHours: 10,
      rows: [
        {
          assistancePlanId: 1,
          start: '2026-01-01',
          end: '2026-12-31',
          clientFirstName: 'Anna',
          clientLastName: 'Becker',
          hourMode: 'EXACT',
          year: 2026,
          month: 3,
          approvedHours: 10.3,
          executedHours: 8.15,
          executedPercent: 80,
          missingHours: 2.15,
        },
        {
          assistancePlanId: 2,
          start: '2026-02-01',
          end: '2026-08-31',
          clientFirstName: 'Carl',
          clientLastName: 'Alt',
          hourMode: 'CORRIDOR',
          year: 2026,
          month: 3,
          approvedHours: 20,
          executedHours: 12.15,
          executedPercent: 60,
          missingHours: 7.45,
        },
      ],
    }
    expect(monthCsv(summary).split('\n')).toEqual([
      'Klient:in;Beginn;Ende;Genehmigt;Geleistet;Fehlend;Geleistet in %',
      'Gesamt;;;30:30;20:30;10:00;67,2',
      'Alt, Carl;01.02.2026;31.08.2026;20:00;12:15;7:45;60,0',
      'Becker, Anna;01.01.2026;31.12.2026;10:30;8:15;2:15;80,0',
    ])
  })
})

describe('yearCsv', () => {
  it('schreibt Gesamt, Jahressumme und zwölf Monate', () => {
    const plan = (id: number) => ({ id, start: '2026-01-01', end: '2026-12-31', hourMode: 'EXACT' as const })
    const rows: YearRow[] = [
      { assistancePlanDto: plan(0), clientDto: { firstName: '?', lastName: 'Gesamt' }, values: [3, ...Array(12).fill(0.3)] },
      { assistancePlanDto: plan(5), clientDto: { firstName: 'Anna', lastName: 'Becker' }, values: [-1.3, ...Array(12).fill(0)] },
    ]
    const lines = yearCsv(rows, 'Fachleistung').split('\n')
    expect(lines[0]).toBe('Stundentyp;Klient:in;Beginn;Ende;Gesamt;Jan;Feb;Mär;Apr;Mai;Jun;Jul;Aug;Sep;Okt;Nov;Dez')
    expect(lines[1]).toBe('Fachleistung;Gesamt;;;3:00;0:30;0:30;0:30;0:30;0:30;0:30;0:30;0:30;0:30;0:30;0:30;0:30')
    expect(lines[2].startsWith('Fachleistung;Becker, Anna;')).toBe(true)
    expect(lines[2]).toContain(';-1:30;')
  })
})
