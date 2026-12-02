import featured from '../../data/featured.json';
import featuredLive from '../../public/data/featured_live.json';

// The hand-curated featured tournaments, with the live numbers from their
// chess-results twin laid over them (see link_featured in
// scraper/scrape_chess_results.py). Everything else stays as curated.
const live = featuredLive as Record<string, { playersRegistered: number | null; playersTrend: number | null; registrationOpen: boolean | null }>;

export const featuredData: any[] = (featured as any[]).map((f) => {
  const l = live[f.id];
  if (!l) return f;
  return {
    ...f,
    playersRegistered: l.playersRegistered ?? f.playersRegistered,
    playersTrend: l.playersTrend,
    registrationOpen: l.registrationOpen ?? f.registrationOpen,
  };
});
