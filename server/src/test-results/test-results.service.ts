import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTestResultDto } from './dto/create-test-result.dto';
import { UpdateTestResultDto } from './dto/update-test-result.dto';

@Injectable()
export class TestResultsService {
  constructor(private prisma: PrismaService) {}

  private include = {
    executedBy: { select: { id: true, email: true, firstName: true, lastName: true } },
    release: { select: { id: true, name: true, version: true } },
  };

  async create(dto: CreateTestResultDto, currentUserId: string) {
    return this.prisma.testResult.create({
      data: {
        releaseId: dto.releaseId,
        testName: dto.testName,
        status: dto.status || 'pending',
        errorMessage: dto.errorMessage,
        linkedIssueId: dto.linkedIssueId,
        executedById: currentUserId,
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
      this.prisma.testResult.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: this.include,
      }),
      this.prisma.testResult.count({ where }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string) {
    const result = await this.prisma.testResult.findUnique({
      where: { id },
      include: this.include,
    });
    if (!result) throw new NotFoundException('Test result not found');
    return result;
  }

  async update(id: string, dto: UpdateTestResultDto) {
    const existing = await this.findOne(id);
    return this.prisma.testResult.update({
      where: { id },
      data: {
        testName: dto.testName ?? existing.testName,
        status: dto.status ?? existing.status,
        errorMessage: dto.errorMessage ?? existing.errorMessage,
        linkedIssueId: dto.linkedIssueId ?? existing.linkedIssueId,
      },
      include: this.include,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.testResult.delete({ where: { id } });
  }
}
