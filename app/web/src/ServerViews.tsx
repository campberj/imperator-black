import type { Content, Lookup } from './content'
import type { Route } from './routes'
import { Dashboard } from './views/Dashboard'
import { Decks } from './views/Decks'
import { Land } from './views/Land'
import { Missions } from './views/Missions'
import { Campaigns } from './views/Campaigns'
import { Arcs } from './views/Arcs'

export function ServerViews({ route, content, lookup }: { route: Route; content: Content; lookup: Lookup }) {
  return <>
    {route === 'decks' && <Decks content={content} />}
    {route === 'land' && <Land content={content} />}
    {route === 'missions' && <Missions content={content} lookup={lookup} />}
    {route === 'campaigns' && <Campaigns content={content} lookup={lookup} />}
    {route === 'arcs' && <Arcs content={content} />}
    {route === 'dashboard' && <Dashboard content={content} />}
  </>
}
