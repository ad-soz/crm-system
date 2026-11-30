import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReleaseDto } from './dto/create-release.dto';
import { UpdateReleaseDto } from './dto/update-release.dto';

@Injectable()
export class ReleasesService {
  constructor(private prisma: PrismaService) {}

  private include = {
    createdBy: { select: { id: true, email: true, firstName: true, lastName: true } },
    testResults: { include: { executedBy: { select: { id: true, email: true } } } },
    approvalGates: { include: { approvedBy: { select: { id: true, email: true } } } },
  };

  async create(dto: CreateReleaseDto, currentUserId: string) {
    return this.prisma.release.create({
      data: {
        name: dto.name,
        version: dto.version,
        plannedDate: dto.plannedDate ? new Date(dto.plannedDate) : undefined,
        status: dto.status || 'planning',
        projectId: dto.projectId,
        createdById: currentUserId,
      },
      include: this.include,
    });
  }

  async findAll(page = 1, limit = 100, filters: any = {}) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (filters.projectId) where.projectId = filters.projectId;
    if (filters.status) where.status = filters.status;

    const [data, total] = await Promise.all([
      this.prisma.release.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: this.include,
      }),
      this.prisma.release.count({ where }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string) {
    const release = await this.prisma.release.findUnique({
      where: { id },
      include: this.include,
    });
    if (!release) throw new NotFoundException('Release not found');
    return release;
  }

  async update(id: string, dto: UpdateReleaseDto) {
    const existing = await this.findOne(id);
    return this.prisma.release.update({
      where: { id },
      data: {
        name: dto.name ?? existing.name,
        version: dto.version ?? existing.version,
        plannedDate: dto.plannedDate ? new Date(dto.plannedDate) : existing.plannedDate,
        status: dto.status ?? existing.status,
        goNoGoDecision: dto.goNoGoDecision ?? existing.goNoGoDecision,
      },
      include: this.include,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.release.delete({ where: { id } });
  }
}
