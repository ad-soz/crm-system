import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { classifyDbError } from '../reference-data/guards';
import { AddMemberDto, CreateHierarchyDto, UpdateHierarchyDto } from './dto/hierarchy.dto';

export interface HierarchyFilters {
  typeId?: string;
  subtypeId?: string;
  /** Include retired hierarchies (default true, so they can be restored). */
  includeRetired?: boolean;
}

/**
 * Hierarchies: named structures of firms and people, each of a type (and optionally a
 * sub-type) from the reference lists. A firm or person is placed at most once in a
 * hierarchy, under at most one parent placement, and can be in any number of hierarchies.
 */
@Injectable()
export class HierarchiesService {
  constructor(private prisma: PrismaService) {}

  async list(filters: HierarchyFilters = {}) {
    const where: any = {};
    if (filters.typeId) where.typeId = filters.typeId;
    if (filters.subtypeId) where.subtypeId = filters.subtypeId;
    if (filters.includeRetired === false) where.isActive = true;
    return this.prisma.hierarchy.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: { ...this.refInclude, _count: { select: { members: true } } },
    });
  }

  async findOne(id: string) {
    const hierarchy = await this.prisma.hierarchy.findUnique({
      where: { id },
      include: {
        ...this.refInclude,
        members: {
          orderBy: { createdAt: 'asc' },
          include: {
            person: { select: { id: true, firstName: true, lastName: true, title: true, companyId: true, company: { select: { id: true, name: true } } } },
            company: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!hierarchy) throw new NotFoundException('Hierarchy not found');
    return hierarchy;
  }

  async create(dto: CreateHierarchyDto) {
    const name = await this.checkName(dto.name);
    await this.checkTypes(dto.typeId, dto.subtypeId ?? null, { newChoice: true });
    return this.guarded(() =>
      this.prisma.hierarchy.create({
        data: { name, typeId: dto.typeId, subtypeId: dto.subtypeId ?? null },
        include: this.refInclude,
      }),
    );
  }

  /** Rename, change type or sub-type, retire (isActive false) or restore (isActive true). */
  async update(id: string, dto: UpdateHierarchyDto) {
    const existing = await this.ensureHierarchy(id);
    const data: any = {};
    if (dto.name !== undefined) data.name = await this.checkName(dto.name, id);
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    if (dto.typeId !== undefined || dto.subtypeId !== undefined) {
      const typeId = dto.typeId ?? existing.typeId;
      const subtypeId = dto.subtypeId !== undefined ? dto.subtypeId : existing.subtypeId;
      await this.checkTypes(typeId, subtypeId, {
        newChoice: typeId !== existing.typeId || subtypeId !== existing.subtypeId,
        changedType: typeId !== existing.typeId,
        changedSubtype: subtypeId !== existing.subtypeId,
      });
      data.typeId = typeId;
      data.subtypeId = subtypeId;
    }
    return this.guarded(() => this.prisma.hierarchy.update({ where: { id }, data, include: this.refInclude }));
  }

  /** Place a firm or a person in the hierarchy, at the top level or under another placement. */
  async addMember(hierarchyId: string, dto: AddMemberDto) {
    const hierarchy = await this.ensureHierarchy(hierarchyId);
    if (!hierarchy.isActive) {
      throw new BadRequestException('This hierarchy has been retired. Restore it before placing anyone in it.');
    }
    if (!!dto.personId === !!dto.companyId) {
      throw new BadRequestException('Choose either a person or a firm to place');
    }
    if (dto.personId) {
      const person = await this.prisma.person.findUnique({ where: { id: dto.personId } });
      if (!person) throw new BadRequestException('That person does not exist');
    } else {
      const company = await this.prisma.company.findUnique({ where: { id: dto.companyId } });
      if (!company) throw new BadRequestException('That firm does not exist');
    }
    if (dto.parentId) await this.ensureMember(hierarchyId, dto.parentId);

    const already = await this.prisma.hierarchyMember.findFirst({
      where: { hierarchyId, ...(dto.personId ? { personId: dto.personId } : { companyId: dto.companyId }) },
    });
    if (already) {
      throw new BadRequestException(`${dto.personId ? 'This person' : 'This firm'} is already in this hierarchy. Move them instead.`);
    }

    return this.prisma.hierarchyMember.create({
      data: {
        hierarchyId,
        parentId: dto.parentId ?? null,
        personId: dto.personId ?? null,
        companyId: dto.companyId ?? null,
      },
    });
  }

  /** Put a placement under another one in the same hierarchy (null: the top level). */
  async moveMember(hierarchyId: string, memberId: string, parentId: string | null) {
    await this.ensureHierarchy(hierarchyId);
    await this.ensureMember(hierarchyId, memberId);
    if (parentId) {
      if (parentId === memberId) throw new BadRequestException('A placement cannot sit under itself');
      await this.ensureMember(hierarchyId, parentId);
      // Walk up from the new parent: reaching the moved placement would make a loop.
      const members = await this.prisma.hierarchyMember.findMany({ where: { hierarchyId }, select: { id: true, parentId: true } });
      const parentOf = new Map(members.map((m) => [m.id, m.parentId]));
      for (let at: string | null | undefined = parentId; at; at = parentOf.get(at)) {
        if (at === memberId) throw new BadRequestException('A placement cannot sit under one of the placements below it');
      }
    }
    return this.prisma.hierarchyMember.update({ where: { id: memberId }, data: { parentId } });
  }

  /** Take a placement out. Anything that sat under it moves up to its parent. */
  async removeMember(hierarchyId: string, memberId: string) {
    await this.ensureHierarchy(hierarchyId);
    const member = await this.ensureMember(hierarchyId, memberId);
    await this.prisma.$transaction([
      this.prisma.hierarchyMember.updateMany({ where: { parentId: memberId }, data: { parentId: member.parentId } }),
      this.prisma.hierarchyMember.delete({ where: { id: memberId } }),
    ]);
    return { success: true };
  }

  private refInclude = {
    type: { select: { id: true, name: true, colour: true, isActive: true } },
    subtype: { select: { id: true, name: true, colour: true, isActive: true } },
  };

  private async ensureHierarchy(id: string) {
    const hierarchy = await this.prisma.hierarchy.findUnique({ where: { id } });
    if (!hierarchy) throw new NotFoundException('Hierarchy not found');
    return hierarchy;
  }

  private async ensureMember(hierarchyId: string, memberId: string) {
    const member = await this.prisma.hierarchyMember.findUnique({ where: { id: memberId } });
    if (!member || member.hierarchyId !== hierarchyId) throw new BadRequestException('That placement is not in this hierarchy');
    return member;
  }

  /** Names are required, and two hierarchies may not share a name (ignoring case). */
  private async checkName(raw: string, exceptId?: string) {
    const name = raw.trim();
    if (!name) throw new BadRequestException('A hierarchy needs a name');
    const all = await this.prisma.hierarchy.findMany({ select: { id: true, name: true } });
    if (all.some((h) => h.id !== exceptId && h.name.toLowerCase() === name.toLowerCase())) {
      throw new BadRequestException('A hierarchy with that name already exists');
    }
    return name;
  }

  /**
   * The type must exist, and the sub-type (if any) must belong to it. A retired type or
   * sub-type cannot be newly chosen; a hierarchy that already has one keeps it.
   */
  private async checkTypes(
    typeId: string,
    subtypeId: string | null,
    opts: { newChoice: boolean; changedType?: boolean; changedSubtype?: boolean },
  ) {
    const type = await this.prisma.hierarchyType.findUnique({ where: { id: typeId } });
    if (!type) throw new BadRequestException('That hierarchy type does not exist');
    if (!type.isActive && (opts.changedType ?? opts.newChoice)) {
      throw new BadRequestException('That hierarchy type has been retired and cannot be chosen');
    }
    if (!subtypeId) return;
    const subtype = await this.prisma.hierarchySubtype.findUnique({ where: { id: subtypeId } });
    if (!subtype) throw new BadRequestException('That hierarchy sub-type does not exist');
    if (subtype.hierarchyTypeId !== typeId) {
      throw new BadRequestException(`That sub-type is not a kind of ${type.name}. Choose one of its sub-types, or none.`);
    }
    if (!subtype.isActive && (opts.changedSubtype ?? opts.newChoice)) {
      throw new BadRequestException('That hierarchy sub-type has been retired and cannot be chosen');
    }
  }

  // Turn a database rule failure (such as a retired type) into a clear message.
  private async guarded<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (err: any) {
      const classified = classifyDbError(err);
      if (classified?.kind === 'guard') throw new BadRequestException(classified.message);
      if (classified?.kind === 'foreignKey') throw new BadRequestException('That hierarchy type or sub-type does not exist');
      throw err;
    }
  }
}
