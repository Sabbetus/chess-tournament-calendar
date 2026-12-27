import tournamentsData from '../../public/data/tournaments.json';
import { featuredData } from './featured.ts';
import { monthPages } from './countryMonths.js';

// The month pages in this build; computed once, since every tournament page asks.
export const liveMonthPages: Map<string, boolean> = monthPages([...(tournamentsData as any[]), ...featuredData]);
