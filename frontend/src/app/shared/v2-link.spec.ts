import { describe, expect, it } from 'vitest'
import { toV2Url } from './v2-link'

describe('toV2Url', () => {
  it.each([
    ['/', '/v2/'],
    ['/login', '/v2/'],
    ['/clients/detail/5', '/v2/clients/5'],
    ['/clients/dashboard/5', '/v2/clients/5'],
    ['/employees/detail/7', '/v2/employees/7'],
    ['/institutions/detail/2', '/v2/institutions/2'],
    ['/category/detail/3', '/v2/categories/3'],
    ['/sponsors/detail/4', '/v2/sponsors/4'],
    ['/assistance_plans/analysis/9/goals', '/v2/assistance_plans/9'],
    ['/assistance_plans/edit/9', '/v2/assistance_plans/9/edit'],
    ['/assistance_plans/new/5', '/v2/clients/5/assistance_plans/new'],
    ['/services/my/2026-01-01/2026-01-31', '/v2/services'],
    ['/services/all/a/b/1/2/3', '/v2/services?view=all'],
    ['/services/edit/11', '/v2/services/11/edit'],
    ['/hour_reports/2026/1/1/1/1/1', '/v2/hour_reports'],
    ['/hour_types?x=1', '/v2/hour_types'],
    ['/settings/backup', '/v2/'],
  ])('%s -> %s', (from, to) => {
    expect(toV2Url(from)).toBe(to)
  })
})
