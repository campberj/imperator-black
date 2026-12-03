import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const source = resolve('../src/Imperator.Wasm/bin/Release/net10.0/browser-wasm/AppBundle')
const destination = resolve('dist/wasm')
rmSync(destination, { recursive: true, force: true })
mkdirSync(destination, { recursive: true })
cpSync(resolve(source, '_framework'), resolve(destination, '_framework'), {
  recursive: true, filter: path => !path.endsWith('.map') && !path.endsWith('.pdb'),
})
cpSync(resolve(source, 'main.mjs'), resolve(destination, 'main.mjs'))
writeFileSync(resolve('dist/.nojekyll'), '')
