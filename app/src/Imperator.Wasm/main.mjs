import { dotnet } from './_framework/dotnet.js'

let api
export async function builderApi() {
  api ??= (async () => {
    const runtime = await dotnet.create()
    const { Imperator } = await runtime.getAssemblyExports('Imperator.Wasm.dll')
    return Imperator.Wasm.BuilderApi
  })()
  return api
}
