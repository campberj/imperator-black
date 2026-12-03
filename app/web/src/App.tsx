import { useCallback, useEffect, useMemo, useState } from 'react'
import { STATIC_BUILD } from './transport'
import { ServerViews } from './ServerViews'
import { fetchContent, indexContent, type LoadedContent } from './content'
import { ROUTES, useRoute } from './routes'
import { Behaviors } from './views/Behaviors'
import { Reference } from './views/Reference'
import { Units } from './views/Units'
import { Planner } from './views/Planner'
import { Builder } from './views/Builder'
import { packContent, type Pack, type PackResult } from './pack'
import { FireteamsView } from './views/Fireteams'

// The unit database and reference: everything on these pages is read from /content
// (content/*.yaml compiled to content.json and served by Imperator.Api).

export default function App() {
  const [loaded, setLoaded] = useState<LoadedContent>()
  const [error, setError] = useState<string>()
  const [draft, setDraft] = useState<{ pack?: Pack; result?: PackResult }>({})
  const onPack = useCallback((pack: Pack | undefined, result?: PackResult) => setDraft({ pack, result }), [])
  const route = useRoute()
  const lookup = useMemo(() => loaded && indexContent(loaded.content), [loaded])

  const unitsContent = useMemo(() => loaded && (draft.pack?.id ? packContent(loaded.content, draft.pack) : loaded.content), [loaded, draft.pack])
  const unitsLookup = useMemo(() => unitsContent && indexContent(unitsContent), [unitsContent])
  useEffect(() => {
    const abort = new AbortController()
    fetchContent(abort.signal)
      .then(setLoaded)
      .catch((e: unknown) => {
        if (!abort.signal.aborted) setError(e instanceof Error ? e.message : String(e))
      })
    return () => abort.abort()
  }, [])

  return (
    <main>
      <header className="top">
        <div>
          <h1>Imperator Black</h1>
          <p className="meta">{loaded ? `Content v${loaded.version}, ${STATIC_BUILD ? 'offline Core (WebAssembly)' : 'live from /content'}` : error ? '' : 'Loading content…'}</p>
        </div>
        <nav aria-label="Sections">
          {ROUTES.map((r) => (
            <a key={r.id} href={`#${r.id}`} aria-current={route === r.id ? 'page' : undefined}>
              {r.label}
            </a>
          ))}
        </nav>
      </header>
      {error && (
        <p className="error" role="alert">
          Couldn't load content. {STATIC_BUILD ? 'Could not start WebAssembly.' : 'Is the API running?'} ({error})
        </p>
      )}
      {loaded && lookup && (
        <>
          <Builder content={loaded.content} active={route === 'builder'} onPack={onPack} />
          {route === 'units' && unitsContent && unitsLookup && <Units content={unitsContent} lookup={unitsLookup} pack={draft.pack} packResult={draft.result} />}
          {route === 'fireteams' && <FireteamsView content={loaded.content} lookup={lookup} />}
          {route === 'reference' && <Reference content={loaded.content} lookup={lookup} />}
          {route === 'behaviors' && <Behaviors content={loaded.content} lookup={lookup} />}
          {route === 'planner' && <Planner content={loaded.content} />}
          {!STATIC_BUILD && <ServerViews route={route} content={loaded.content} lookup={lookup} />}
        </>
      )}
    </main>
  )
}
