import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProgrammeDto } from './dto/create-programme.dto';
import { UpdateProgrammeDto } from './dto/update-programme.dto';

@Injectable()
export class ProgrammesService {
  constructor(private prisma: PrismaService) {}

  private include = {
    owner: { select: { id: true, email: true, firstName: true, lastName: true } },
  };

  async create(dto: CreateProgrammeDto, currentUserId: string) {
    return this.prisma.programme.create({
      data: {
        name: dto.name,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: dto.status || 'planning',
        ownerId: currentUserId,
      },
      include: this.include,
    });
  }

  async findAll(page = 1, limit = 100, filters: any = {}) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (filters.status) where.status = filters.status;
    if (filters.ownerId) where.ownerId = filters.ownerId;

    const [data, total] = await Promise.all([
      this.prisma.programme.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: this.include,
      }),
      this.prisma.programme.count({ where }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string) {
    const programme = await this.prisma.programme.findUnique({
      where: { id },
      include: this.include,
    });
    if (!programme) throw new NotFoundException('Programme not found');
    return programme;
  }

  async update(id: string, dto: UpdateProgrammeDto) {
    const existing = await this.findOne(id);
    return this.prisma.programme.update({
      where: { id },
      data: {
        name: dto.name ?? existing.name,
        startDate: dto.startDate ? new Date(dto.startDate) : existing.startDate,
        endDate: dto.endDate ? new Date(dto.endDate) : existing.endDate,
        status: dto.status ?? existing.status,
        onTimePercentage: dto.onTimePercentage ?? existing.onTimePercentage,
        utilizationPercent: dto.utilizationPercent ?? existing.utilizationPercent,
        activeRiskCount: dto.activeRiskCount ?? existing.activeRiskCount,
      },
      include: this.include,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.programme.delete({ where: { id } });
  }
}
