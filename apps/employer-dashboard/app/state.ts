type CandidateStatus = 'APPLIED' | 'ATTEMPTED' | 'EVALUATED';

export type CandidateSortRow = {
  candidateId: string;
  email: string;
  name: string;
  status: CandidateStatus;
  score?: number | null;
  percentage?: number | null;
};

export type SortKey = 'name' | 'status' | 'score';

export function sortCandidates(rows: CandidateSortRow[], sortKey: SortKey): CandidateSortRow[] {
  const items = [...rows];
  items.sort((a, b) => {
    if (sortKey === 'name') return a.name.localeCompare(b.name);
    if (sortKey === 'score') return (b.score ?? -1) - (a.score ?? -1);
    return a.status.localeCompare(b.status);
  });
  return items;
}
