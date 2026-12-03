// Fresh Node process, cold WASM runtime, emulated shared 50 Mbps transfer + 40 ms RTT.
// The benchmark does not claim to be a browser or physical laptop measurement.
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { cpus } from 'node:os'
const bundle = fileURLToPath(new URL('./bin/Release/net10.0/browser-wasm/AppBundle/', import.meta.url))
const framework = join(bundle, '_framework')
const packed = new Map(readdirSync(framework).filter(n => !n.endsWith('.map') && !n.endsWith('.pdb'))
  .map(n => [n, gzipSync(readFileSync(join(framework, n)), { level: 9 })]))
const bootText = readFileSync(join(framework, 'dotnet.boot.js'), 'utf8')
const boot = JSON.parse(bootText.split('/*json-start*/')[1].split('/*json-end*/')[0])
const assets = ['dotnet.js', 'dotnet.boot.js']
for (const [type, values] of Object.entries(boot.resources)) {
  if (!Array.isArray(values)) continue
  for (const asset of values) {
    // A browser downloads only its selected locale data, not all three alternatives.
    if (type === 'icu' && asset.name !== 'icudt_EFIGS.dat') continue
    assets.push(asset.name)
  }
}
const mainBytes = gzipSync(readFileSync(join(bundle, 'main.mjs')), { level: 9 }).length
const gzipBytes = assets.reduce((total, name) => total + packed.get(name).length, mainBytes)
const allGzipBytes = [...packed.values()].reduce((total, data) => total + data.length, mainBytes)
const bandwidth = 50e6 / 8
const rtt = 40
let finish = 0
const started = performance.now()
const { dotnet } = await import(pathToFileURL(join(framework, 'dotnet.js')))
const runtime = await dotnet.withResourceLoader((type, name) => {
  if (!packed.has(name) || ['manifest', 'dotnetjs'].includes(type)) return undefined
  const data = packed.get(name)
  const now = performance.now()
  finish = Math.max(finish, now + rtt) + data.length / bandwidth * 1000
  return new Promise(resolve => setTimeout(() => resolve(new Response(gunzipSync(data), {
    headers: { 'Content-Type': name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' },
  })), finish - now))
}).create()
const api = (await runtime.getAssemblyExports('Imperator.Wasm.dll')).Imperator.Wasm.BuilderApi
const result = JSON.parse(api.PriceTroop('rep_clone_trooper', '{}'))
const elapsedMs = performance.now() - started
console.log(JSON.stringify({ cpu: cpus()[0]?.model, node: process.version, gzipBytes, allGzipBytes, elapsedMs, result, bandwidthMbps: 50, rttMs: rtt }, null, 2))
if (gzipBytes > 10e6 || elapsedMs > 5000 || result.tv !== 52) process.exitCode = 1
