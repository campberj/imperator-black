import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

test('static build only offers serverless routes', async () => {
  vi.stubEnv('MODE', 'static')
  vi.resetModules()
  const { ROUTES } = await import('./routes')
  expect(ROUTES.map(r => r.id)).toEqual(['units', 'builder', 'fireteams', 'reference', 'behaviors', 'planner'])
})
