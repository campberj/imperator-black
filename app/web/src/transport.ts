// Same HTTP-shaped contract in local and serverless builds. No game math in JavaScript.
export const STATIC_BUILD = import.meta.env.MODE === 'static'

interface BuilderApi {
  ContentJson(): string
  ContentVersion(): string
  AllTroops(): string
  FireteamsReference(): string
  CheckForce(json: string): string
  CheckPack(json: string): string
  PriceTroop(id: string, loadout: string): string
}

let apiPromise: Promise<BuilderApi> | undefined
export function wasmApi(): Promise<BuilderApi> {
  apiPromise ??= import(/* @vite-ignore */ new URL('wasm/main.mjs', new URL(import.meta.env.BASE_URL, location.origin)).href)
    .then((module: { builderApi(): Promise<BuilderApi> }) => module.builderApi())
  return apiPromise
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!STATIC_BUILD) return fetch(path, init)
  init?.signal?.throwIfAborted()
  const api = await wasmApi()
  init?.signal?.throwIfAborted()
  let json: string
  switch (path) {
    case '/content': json = api.ContentJson(); break
    case '/values': json = api.AllTroops(); break
    case '/fireteams': json = api.FireteamsReference(); break
    case '/forces/check': json = api.CheckForce(String(init?.body ?? '')); break
    case '/packs/check': json = api.CheckPack(String(init?.body ?? '')); break
    default: throw new Error(`API route unavailable in the static build: ${path}`)
  }
  return new Response(json, { headers: { 'Content-Type': 'application/json', 'Imperator-Content-Version': api.ContentVersion() } })
}
