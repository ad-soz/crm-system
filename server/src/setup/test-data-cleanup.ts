/**
 * Decides which sample records stay when sample data is cleaned up.
 *
 * Pure: no database access. It keeps the sample data coherent: it keeps `keep` companies
 * picked at random, then everything about them. A kept deal still has its company and its
 * person, and a kept contact or task still has its deal, so every rule about people and
 * deals at the same company still holds afterwards. With about the same number of each
 * kind of record made, each kind ends up near `keep` (an average, not an exact count).
 */

export interface TrackedRows {
  companies: { id: string }[];
  people: { id: string; companyId: string | null }[];
  deals: { id: string; companyId: string | null }[];
  contacts: { id: string; dealId: string | null; personId: string | null }[];
  tasks: { id: string; dealId: string | null }[];
}

export interface KeepPlan {
  companies: Set<string>;
  people: Set<string>;
  deals: Set<string>;
  contacts: Set<string>;
  tasks: Set<string>;
}

/**
 * `pinned` are companies that real records refer to. They always stay, and they are kept in
 * addition to the `keep` chosen, so running the cleanup again with the same number removes nothing more.
 */
export function planKeep(rows: TrackedRows, keep: number, rand: () => number, pinned: Set<string> = new Set()): KeepPlan {
  // Shuffle the rest (Fisher-Yates) and take the first `keep`.
  const shuffled = rows.companies.map((c) => c.id).filter((id) => !pinned.has(id));
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const known = new Set(rows.companies.map((c) => c.id));
  const companies = new Set([...pinned].filter((id) => known.has(id)).concat(shuffled.slice(0, Math.max(0, keep))));

  const people = new Set(rows.people.filter((p) => p.companyId && companies.has(p.companyId)).map((p) => p.id));
  const deals = new Set(rows.deals.filter((d) => d.companyId && companies.has(d.companyId)).map((d) => d.id));
  // A contact about a deal goes with the deal; one about a person alone goes with the person.
  const contacts = new Set(
    rows.contacts
      .filter((c) => (c.dealId ? deals.has(c.dealId) : !!c.personId && people.has(c.personId)))
      .map((c) => c.id),
  );
  const tasks = new Set(rows.tasks.filter((t) => !!t.dealId && deals.has(t.dealId)).map((t) => t.id));
  return { companies, people, deals, contacts, tasks };
}

/** The ids not in `keepSet`. */
export function toRemove(all: { id: string }[], keepSet: Set<string>): string[] {
  return all.filter((r) => !keepSet.has(r.id)).map((r) => r.id);
}
