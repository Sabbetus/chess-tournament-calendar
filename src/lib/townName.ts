// The source's "city" is free text: a town, or just as often a venue with its
// whole street address. Structured data has separate fields for those, so only
// what reads as a town goes in as one.
export function townName(city: string | null | undefined): string {
  const c = (city || '').trim();
  if (!c || c.length > 24 || /^(various|online|unknown|tba|tbd)$/i.test(c)) return '';
  if (/^[^,\d]+, [A-Z]{2}$/.test(c)) return c; // "Charlotte, NC"
  return /^\p{Lu}[\p{L}\p{M}.' -]*\p{Ll}[\p{L}\p{M}.' -]*$/u.test(c) ? c : '';
}
