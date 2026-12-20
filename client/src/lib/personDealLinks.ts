/**
 * A person may only be linked to a deal at their own company (the server enforces this).
 * These helpers keep the dropdowns to the choices the server will accept.
 *
 * `keepId` is the link already saved on the record being edited. It stays in the list
 * even if it no longer fits, because links made before the rule are left alone.
 */

type WithCompany = { id: string; companyId?: string | null };

/** The deals a person can be linked to: those at the person's company. No person: every deal. */
export function dealsForPerson<D extends WithCompany>(
  deals: D[],
  person: WithCompany | undefined,
  keepId?: string | null,
): D[] {
  if (!person) return deals;
  return deals.filter((d) => d.id === keepId || (!!person.companyId && d.companyId === person.companyId));
}

/** The people who can be linked to a deal at this company. No company: nobody. */
export function peopleForCompany<P extends WithCompany>(
  people: P[],
  companyId: string | null | undefined,
  keepId?: string | null,
): P[] {
  return people.filter((p) => p.id === keepId || (!!companyId && p.companyId === companyId));
}
