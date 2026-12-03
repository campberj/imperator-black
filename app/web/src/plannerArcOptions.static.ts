import type { Mission } from './mission'
export const EXAMPLES: { id: string; path: string }[] = []
export async function loadExample(): Promise<Mission> {
  throw new Error('Campaign examples are only available in the local app.')
}
