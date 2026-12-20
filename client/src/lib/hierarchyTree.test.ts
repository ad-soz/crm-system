import { describe, it, expect } from 'vitest';
import { buildTree, flatten, memberName, selfAndBelow } from './hierarchyTree';
import type { HierarchyMember } from '@/types';

const firm = (id: string, name: string, parentId: string | null = null): HierarchyMember => ({
  id, hierarchyId: 'h1', parentId, personId: null, companyId: `c-${id}`, company: { id: `c-${id}`, name }, person: null,
});
const person = (id: string, first: string, parentId: string | null = null): HierarchyMember => ({
  id, hierarchyId: 'h1', parentId, personId: `p-${id}`, companyId: null, company: null,
  person: { id: `p-${id}`, firstName: first, lastName: 'Lee', companyId: null, company: null },
});

describe('hierarchy tree', () => {
  const members = [person('zed', 'Zed', 'acme'), firm('acme', 'Acme'), person('amy', 'Amy', 'acme'), person('bob', 'Bob', 'amy'), person('top', 'Tia'), firm('beta', 'Beta')];
  const tree = buildTree(members);

  it('puts firms before people, then sorts by name, at every level', () => {
    expect(tree.map((n) => memberName(n.member))).toEqual(['Acme', 'Beta', 'Tia Lee']);
    expect(tree[0].children.map((n) => memberName(n.member))).toEqual(['Amy Lee', 'Zed Lee']);
  });

  it('nests each placement under its parent, with its depth', () => {
    const bob = flatten(tree).find((n) => n.member.id === 'bob')!;
    expect(bob.depth).toBe(2);
    expect(flatten(tree)).toHaveLength(members.length);
  });

  it('shows a placement whose parent is missing at the top level instead of losing it', () => {
    const orphan = buildTree([person('o', 'Olga', 'gone')]);
    expect(orphan.map((n) => n.member.id)).toEqual(['o']);
  });

  it('knows a placement and everything below it, which cannot become its parent', () => {
    expect([...selfAndBelow(tree, 'acme')].sort()).toEqual(['acme', 'amy', 'bob', 'zed']);
    expect([...selfAndBelow(tree, 'bob')]).toEqual(['bob']);
  });
});
