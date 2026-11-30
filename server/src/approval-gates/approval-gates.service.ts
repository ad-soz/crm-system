import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateApprovalGateDto } from './dto/create-approval-gate.dto';
import { UpdateApprovalGateDto } from './dto/update-approval-gate.dto';

@Injectable()
export class ApprovalGatesService {
  constructor(private prisma: PrismaService) {}

  private include = {
    approvedBy: { select: { id: true, email: true, firstName: true, lastName: true } },
    release: { select: { id: true, name: true, version: true } },
  };

  async create(dto: CreateApprovalGateDto, currentUserId: string) {
    return this.prisma.approvalGate.create({
      data: {
        releaseId: dto.releaseId,
        gateType: dto.gateType,
        status: dto.status || 'pending',
        comments: dto.comments,
        approvedById: dto.approved ? currentUserId : undefined,
      },
      include: this.include,
    });
  }

  async findAll(page = 1, limit = 100, filters: any = {}) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (filters.releaseId) where.releaseId = filters.releaseId;
    if (filters.status) where.status = filters.status;

    const [data, total] = await Promise.all([
      this.prisma.approvalGate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: this.include,
      }),
      this.prisma.approvalGate.count({ where }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string) {
    const gate = await this.prisma.approvalGate.findUnique({
      where: { id },
      include: this.include,
    });
    if (!gate) throw new NotFoundException('Approval gate not found');
    return gate;
  }

  async update(id: string, dto: UpdateApprovalGateDto, currentUserId?: string) {
    const existing = await this.findOne(id);
    return this.prisma.approvalGate.update({
      where: { id },
      data: {
        gateType: dto.gateType ?? existing.gateType,
        status: dto.status ?? existing.status,
        comments: dto.comments ?? existing.comments,
        approvedById: dto.approved && currentUserId ? currentUserId : existing.approvedById,
      },
      include: this.include,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.approvalGate.delete({ where: { id } });
  }
}
