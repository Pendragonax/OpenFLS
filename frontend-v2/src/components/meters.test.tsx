import { render, screen } from '@testing-library/react'
import { CoverageMeter, CorridorMeter, SollMeter } from './meters'

describe('SollMeter', () => {
  it('beschreibt Stand, Bewilligung und Status auch ohne Farbe', () => {
    render(<SollMeter value={87.5} approved={120} expected={96} status="warn" label="Hilfeplan Anna" />)
    const bar = screen.getByRole('progressbar', { name: 'Hilfeplan Anna' })
    expect(bar).toHaveAttribute('aria-valuetext', '87,5 h von 120 h, Prüfen')
    expect(screen.getByText('Prüfen')).toBeInTheDocument()
    expect(screen.getByTestId('soll-mark')).toHaveStyle({ left: '80%' })
  })

  it('begrenzt den Balken bei Ueberschreitung auf 100 %', () => {
    render(<SollMeter value={130} approved={100} status="off" label="x" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    expect(screen.queryByTestId('soll-mark')).not.toBeInTheDocument()
  })
})

describe('CorridorMeter', () => {
  it('positioniert das Korridorband und beschreibt den Korridor', () => {
    render(<CorridorMeter value={52} min={40} max={60} scale={100} status="ok" label="Hilfeplan Ben" />)
    expect(screen.getByTestId('corridor-band')).toHaveStyle({ left: '40%', width: '20%' })
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '52 h, Korridor 40 h bis 60 h, Im Plan')
  })
})

describe('CoverageMeter', () => {
  it('zeigt Geleistetes voll, Geplantes dahinter und die Soll-Marke, beschrieben auch ohne Farbe', () => {
    render(<CoverageMeter done={4} open={2} target={8} status="off" label="Woche Anna" format={(h) => `${h} h`} />)
    const bar = screen.getByRole('progressbar', { name: 'Woche Anna' })
    // Skala: 1,25 x Soll = 10 h.
    expect(bar).toHaveAttribute('aria-valuetext', 'Geleistet 4 h, geplant 2 h, Soll 8 h, Abweichung')
    expect(bar).toHaveAttribute('aria-valuenow', '6')
    expect(screen.getByTestId('coverage-done')).toHaveStyle({ width: '40%' })
    expect(screen.getByTestId('coverage-open')).toHaveStyle({ width: '20%' })
    expect(screen.getByTestId('soll-mark')).toHaveStyle({ left: '80%' })
  })

  it('wächst über das Soll hinaus, ohne den Balken zu sprengen', () => {
    render(<CoverageMeter done={9} open={3} target={8} status="warn" label="x" />)
    expect(screen.getByTestId('coverage-done').style.width).toBe('60%')
    expect(screen.getByTestId('coverage-open').style.width).toBe('20%')
  })
})
