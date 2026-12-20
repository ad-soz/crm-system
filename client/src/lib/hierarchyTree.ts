import type { HierarchyMember } from '@/types';

export interface TreeNode {
  member: HierarchyMember;
  depth: number;
  children: TreeNode[];
}

/** The name shown for a placement: the firm's name, or the person's full name. */
export function memberName(m: HierarchyMember): string {
  if (m.company) return m.company.name;
  if (m.person) return `${m.person.firstName} ${m.person.lastName}`.trim();
  return 'Unknown';
}

/** Firms before people, then by name, at every level. */
function compare(a: HierarchyMember, b: HierarchyMember) {
  if (!!a.company !== !!b.company) return a.company ? -1 : 1;
  return memberName(a).localeCompare(memberName(b));
}

/**
 * Turn the flat list of placements into a tree. A placement whose parent is missing
 * (which the server prevents) is shown at the top level rather than lost.
 */
export function buildTree(members: HierarchyMember[]): TreeNode[] {
  const ids = new Set(members.map((m) => m.id));
  const byParent = new Map<string | null, HierarchyMember[]>();
  for (const m of members) {
    const parent = m.parentId && ids.has(m.parentId) ? m.parentId : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), m]);
  }
  const seen = new Set<string>();
  const grow = (parent: string | null, depth: number): TreeNode[] =>
    (byParent.get(parent) ?? [])
      .slice()
      .sort(compare)
      .filter((m) => !seen.has(m.id) && seen.add(m.id))
      .map((m) => ({ member: m, depth, children: grow(m.id, depth + 1) }));
  return grow(null, 0);
}

/** Every placement in tree order, with its depth, for pick lists. */
export function flatten(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

/** The ids of a placement and everything below it: none of them can become its parent. */
export function selfAndBelow(nodes: TreeNode[], id: string): Set<string> {
  const found = flatten(nodes).find((n) => n.member.id === id);
  return new Set(found ? flatten([found]).map((n) => n.member.id) : [id]);
}
