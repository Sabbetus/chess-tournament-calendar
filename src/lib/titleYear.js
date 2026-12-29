// The year in page titles, from the data's own refresh date: "2027", and
// "2026/2027" in the last three months, when most of the list is next year's.
export function titleYear(lastUpdatedIso) {
  const year = Number(lastUpdatedIso.slice(0, 4));
  return Number(lastUpdatedIso.slice(5, 7)) >= 10 ? `${year}/${year + 1}` : String(year);
}
