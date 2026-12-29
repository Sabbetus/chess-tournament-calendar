import tournamentsData from '../../public/data/tournaments.json';
import archiveData from '../../public/data/archive.json';
import { indianState, statesWithPages } from './indiaStates.js';

// The Indian state pages in this build with their upcoming tournaments; the
// busiest state first. Computed once, since every tournament page asks.
const live = new Map<string, any[]>(statesWithPages(archiveData as any[]).map((s: string) => [s, []]));
for (const t of tournamentsData as any[]) live.get(indianState(t) ?? '')?.push(t);
export const statePages: [string, any[]][] = [...live].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
export const stateCounts: [string, number][] = statePages.map(([s, items]) => [s, items.length]);
export const hasStatePage = (state: string | null) => !!state && live.has(state);
