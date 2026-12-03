/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, searchForWorkspaceRoot } from 'vite'

// The dev server proxies API routes to Imperator.Api (dotnet run --project app/src/Imperator.Api).
const api = process.env.IMPERATOR_API ?? 'http://localhost:5080'

// Keep API behaviour identical in the Vite development and production-preview servers.
const apiProxy = {
  '/content': api,
  '/values': api,
  '/fireteams': api,
  '/forces': api,
  '/packs': api,
  '/campaigns': api,
  '/campaign-definitions': api,
  '/health': api,
  '/decks': api,
  '/land': api,
  '/missions': api,
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === 'static' ? '/imperator-black/' : '/',
  plugins: [react()],
  resolve: {
    alias: mode === 'static' ? [
      { find: /^\.\/ServerViews$/, replacement: fileURLToPath(new URL('./src/ServerViews.static.tsx', import.meta.url)) },
      { find: /^\.\.\/plannerArcOptions$/, replacement: fileURLToPath(new URL('./src/plannerArcOptions.static.ts', import.meta.url)) },
    ] : [],
  },
  server: {
    proxy: apiProxy,
    // The mission view reads the example missions from docs/scenarios/missions (outside app/web).
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), '../../docs/scenarios/missions', '../../docs/scenarios/arcs', '../../docs/packs', '../tests/Imperator.Core.Tests/Fixtures'] },
  },
  preview: { proxy: apiProxy },
  test: {
    environment: 'jsdom',
    // The card-heavy Units regression needs CPU headroom when Planner tests run alongside it.
    maxWorkers: 2,
  },
}))
