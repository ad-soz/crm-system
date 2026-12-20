import { BadRequestException, NotFoundException } from '@nestjs/common';
import { HierarchiesService } from './hierarchies.service';

const TYPES: Record<string, any> = {
  'htype-project': { id: 'htype-project', name: 'Project', isActive: true },
  'htype-line': { id: 'htype-line', name: 'Line', isActive: true },
  'htype-old': { id: 'htype-old', name: 'Old', isActive: false },
};
const SUBTYPES: Record<string, any> = {
  'hsub-abs': { id: 'hsub-abs', name: 'ABS', hierarchyTypeId: 'htype-project', isActive: true },
  'hsub-gone': { id: 'hsub-gone', name: 'Gone', hierarchyTypeId: 'htype-project', isActive: false },
};

describe('HierarchiesService', () => {
  let prisma: any;
  let service: HierarchiesService;

  beforeEach(() => {
    prisma = {
      hierarchy: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'h1', ...data })),
        update: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'h1', ...data })),
      },
      hierarchyType: { findUnique: jest.fn(({ where }: any) => Promise.resolve(TYPES[where.id] ?? null)) },
      hierarchySubtype: { findUnique: jest.fn(({ where }: any) => Promise.resolve(SUBTYPES[where.id] ?? null)) },
      hierarchyMember: {
        findUnique: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'm-new', ...data })),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockReturnValue('reparent'),
        delete: jest.fn().mockReturnValue('delete'),
      },
      person: { findUnique: jest.fn().mockResolvedValue({ id: 'p1' }) },
      company: { findUnique: jest.fn().mockResolvedValue({ id: 'c1' }) },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    service = new HierarchiesService(prisma);
  });

  describe('defining a hierarchy', () => {
    it('creates one with a type and a sub-type of that type', async () => {
      await service.create({ name: '  ABS delivery ', typeId: 'htype-project', subtypeId: 'hsub-abs' });
      expect(prisma.hierarchy.create.mock.calls[0][0].data).toEqual({ name: 'ABS delivery', typeId: 'htype-project', subtypeId: 'hsub-abs' });
    });

    it('refuses a sub-type that belongs to another type', async () => {
      await expect(service.create({ name: 'Line X', typeId: 'htype-line', subtypeId: 'hsub-abs' })).rejects.toThrow(/not a kind of Line/);
    });

    it('refuses a retired type or sub-type for a new hierarchy', async () => {
      await expect(service.create({ name: 'A', typeId: 'htype-old' })).rejects.toThrow(/retired/);
      await expect(service.create({ name: 'B', typeId: 'htype-project', subtypeId: 'hsub-gone' })).rejects.toThrow(/retired/);
    });

    it('refuses a name another hierarchy already has, ignoring case', async () => {
      prisma.hierarchy.findMany.mockResolvedValue([{ id: 'h9', name: 'ABS Delivery' }]);
      await expect(service.create({ name: 'abs delivery', typeId: 'htype-project' })).rejects.toThrow(/already exists/);
    });
  });

  describe('renaming and retiring', () => {
    beforeEach(() => {
      prisma.hierarchy.findUnique.mockResolvedValue({ id: 'h1', name: 'Old name', typeId: 'htype-project', subtypeId: 'hsub-gone', isActive: true });
    });

    it('renames, keeping its own name free to reuse', async () => {
      prisma.hierarchy.findMany.mockResolvedValue([{ id: 'h1', name: 'Old name' }]);
      await service.update('h1', { name: 'OLD NAME' });
      expect(prisma.hierarchy.update.mock.calls[0][0].data).toEqual({ name: 'OLD NAME' });
    });

    it('retires and restores', async () => {
      await service.update('h1', { isActive: false });
      expect(prisma.hierarchy.update.mock.calls[0][0].data).toEqual({ isActive: false });
    });

    it('keeps a sub-type that has since been retired when only the name changes', async () => {
      await service.update('h1', { name: 'New', typeId: 'htype-project', subtypeId: 'hsub-gone' });
      expect(prisma.hierarchy.update).toHaveBeenCalled();
    });

    it('asks for a fitting sub-type when the type changes', async () => {
      await expect(service.update('h1', { typeId: 'htype-line' })).rejects.toThrow(/not a kind of Line/);
      await service.update('h1', { typeId: 'htype-line', subtypeId: null });
      expect(prisma.hierarchy.update.mock.calls[0][0].data).toMatchObject({ typeId: 'htype-line', subtypeId: null });
    });

    it('reports a hierarchy that does not exist', async () => {
      prisma.hierarchy.findUnique.mockResolvedValue(null);
      await expect(service.update('nope', { name: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('placing people and firms', () => {
    beforeEach(() => {
      prisma.hierarchy.findUnique.mockResolvedValue({ id: 'h1', isActive: true });
    });

    it('places a person at the top level, or under a placement in the same hierarchy', async () => {
      await service.addMember('h1', { personId: 'p1' });
      expect(prisma.hierarchyMember.create.mock.calls[0][0].data).toEqual({ hierarchyId: 'h1', parentId: null, personId: 'p1', companyId: null });

      prisma.hierarchyMember.findUnique.mockResolvedValue({ id: 'm-firm', hierarchyId: 'h1' });
      await service.addMember('h1', { personId: 'p1', parentId: 'm-firm' });
      expect(prisma.hierarchyMember.create.mock.calls[1][0].data.parentId).toBe('m-firm');
    });

    it('needs exactly one of a person or a firm', async () => {
      await expect(service.addMember('h1', {})).rejects.toThrow(/either a person or a firm/);
      await expect(service.addMember('h1', { personId: 'p1', companyId: 'c1' })).rejects.toThrow(/either a person or a firm/);
    });

    it('refuses a parent from another hierarchy', async () => {
      prisma.hierarchyMember.findUnique.mockResolvedValue({ id: 'm-x', hierarchyId: 'h2' });
      await expect(service.addMember('h1', { companyId: 'c1', parentId: 'm-x' })).rejects.toThrow(/not in this hierarchy/);
    });

    it('refuses to place the same person twice in one hierarchy', async () => {
      prisma.hierarchyMember.findFirst.mockResolvedValue({ id: 'm1' });
      await expect(service.addMember('h1', { personId: 'p1' })).rejects.toThrow(/already in this hierarchy/);
    });

    it('takes no new placements in a retired hierarchy', async () => {
      prisma.hierarchy.findUnique.mockResolvedValue({ id: 'h1', isActive: false });
      await expect(service.addMember('h1', { personId: 'p1' })).rejects.toThrow(/retired/);
    });
  });

  describe('moving and removing placements', () => {
    // Firm at the top; Ann under the firm; Bob under Ann.
    const members = [
      { id: 'm-firm', hierarchyId: 'h1', parentId: null },
      { id: 'm-ann', hierarchyId: 'h1', parentId: 'm-firm' },
      { id: 'm-bob', hierarchyId: 'h1', parentId: 'm-ann' },
    ];

    beforeEach(() => {
      prisma.hierarchy.findUnique.mockResolvedValue({ id: 'h1', isActive: true });
      prisma.hierarchyMember.findUnique.mockImplementation(({ where }: any) => Promise.resolve(members.find((m) => m.id === where.id) ?? null));
      prisma.hierarchyMember.findMany.mockResolvedValue(members);
    });

    it('moves a placement under another one, or to the top level', async () => {
      await service.moveMember('h1', 'm-bob', 'm-firm');
      expect(prisma.hierarchyMember.update).toHaveBeenCalledWith({ where: { id: 'm-bob' }, data: { parentId: 'm-firm' } });
      await service.moveMember('h1', 'm-ann', null);
      expect(prisma.hierarchyMember.update).toHaveBeenLastCalledWith({ where: { id: 'm-ann' }, data: { parentId: null } });
    });

    it('refuses a move that would make a loop', async () => {
      await expect(service.moveMember('h1', 'm-firm', 'm-bob')).rejects.toThrow(/below it/);
      await expect(service.moveMember('h1', 'm-ann', 'm-ann')).rejects.toThrow(/itself/);
      expect(prisma.hierarchyMember.update).not.toHaveBeenCalled();
    });

    it('moves what sat under a removed placement up to its parent', async () => {
      await service.removeMember('h1', 'm-ann');
      expect(prisma.hierarchyMember.updateMany).toHaveBeenCalledWith({ where: { parentId: 'm-ann' }, data: { parentId: 'm-firm' } });
      expect(prisma.hierarchyMember.delete).toHaveBeenCalledWith({ where: { id: 'm-ann' } });
      expect(prisma.$transaction).toHaveBeenCalledWith(['reparent', 'delete']);
    });

    it('refuses to remove a placement from another hierarchy', async () => {
      await expect(service.removeMember('h2', 'm-ann')).rejects.toThrow(BadRequestException);
    });
  });
});
