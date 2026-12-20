import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { classifyDbError } from '../reference-data/guards';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { assertPersonFitsDeal, personDealMismatch } from '../deals/person-deal-link';

@Injectable()
export class ContactsService {
  constructor(
    private prisma: PrismaService,
    private ref: ReferenceDataService,
  ) {}

  async create(dto: CreateContactDto, currentUserId: string) {
    if (!dto.personId && !dto.dealId) {
      throw new BadRequestException('At least one of personId or dealId is required');
    }
    const links = await this.resolveLinks(dto.personId, dto.dealId);
    const typeId = dto.typeId ?? (await this.ref.defaultId('contactType'));

    return this.guardType(() =>
      this.prisma.contact.create({
        data: {
          typeId,
          subject: dto.subject,
          description: dto.description,
          personId: links.personId,
          dealId: links.dealId,
          companyId: links.companyId,
          userId: currentUserId,
        },
        include: this.include,
      }),
    );
  }

  async findAll(page = 1, limit = 50, personId?: string, dealId?: string, typeId?: string) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (personId) where.personId = personId;
    if (dealId) where.dealId = dealId;
    if (typeId) where.typeId = typeId;

    const [data, total] = await Promise.all([
      this.prisma.contact.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: this.include,
      }),
      this.prisma.contact.count({ where }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string) {
    const contact = await this.prisma.contact.findUnique({
      where: { id },
      include: this.include,
    });
    if (!contact) throw new NotFoundException('Contact not found');
    return contact;
  }

  async update(id: string, dto: UpdateContactDto) {
    await this.ensureExists(id);
    return this.prisma.contact.update({
      where: { id },
      data: dto,
      include: this.include,
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.contact.delete({ where: { id } });
    return { success: true };
  }

  private async guardType<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (err: any) {
      const classified = classifyDbError(err);
      if (classified?.kind === 'guard') throw new BadRequestException(classified.message);
      if (classified?.kind === 'foreignKey') throw new BadRequestException('That contact type does not exist');
      throw err;
    }
  }

  private async ensureExists(id: string) {
    const contact = await this.prisma.contact.findUnique({ where: { id } });
    if (!contact) throw new NotFoundException('Contact not found');
    return contact;
  }

  /**
   * Work out who and what a contact is about. A contact logged on a deal is also
   * about the deal's person and company, so a note made from a deal (or from a task
   * that has one) is found on all three. The company is always worked out here, never
   * taken from the caller, so it cannot disagree with the deal or person it sits beside:
   * the deal's company, or failing that the person's.
   */
  private async resolveLinks(personId?: string, dealId?: string) {
    let deal: { personId: string | null; companyId: string | null } | null = null;
    if (dealId) {
      deal = await this.prisma.deal.findUnique({ where: { id: dealId } });
      if (!deal) throw new BadRequestException('Referenced deal does not exist');
    }
    let resolvedPersonId = personId ?? deal?.personId ?? undefined;
    let person: { companyId: string | null } | null = null;
    if (resolvedPersonId) {
      person = await this.prisma.person.findUnique({ where: { id: resolvedPersonId } });
      if (!person && personId) throw new BadRequestException('Referenced person does not exist');
    }
    // A person may only be linked to a deal at their own company. A chosen person who
    // doesn't fit is refused; the deal's own person, filled in here, is simply left off.
    if (person && deal) {
      if (personId) {
        await assertPersonFitsDeal(this.prisma, personId, deal.companyId);
      } else if (await personDealMismatch(this.prisma, resolvedPersonId!, deal.companyId)) {
        person = null;
        resolvedPersonId = undefined;
      }
    }
    return {
      personId: person ? resolvedPersonId : undefined,
      dealId,
      companyId: deal?.companyId ?? person?.companyId ?? undefined,
    };
  }

  private include = {
    type: true,
    person: { select: { id: true, firstName: true, lastName: true } },
    deal: { select: { id: true, title: true } },
    company: { select: { id: true, name: true } },
    user: { select: { id: true, firstName: true, lastName: true } },
  };
}
