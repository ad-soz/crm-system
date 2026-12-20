import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * A person may only be linked to a deal if they are at the deal's company.
 *
 * Applied whenever a link between a person and a deal is made or changed: the
 * deal's person, a contact about both, or a task about both. Links that already
 * exist are left alone, and so is moving a person or a deal to another company.
 *
 * Returns the reason the link is not allowed, or null when it is.
 */
export async function personDealMismatch(
  prisma: PrismaService,
  personId: string,
  dealCompanyId: string | null | undefined,
): Promise<string | null> {
  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: { firstName: true, lastName: true, companyId: true },
  });
  if (!person) return null; // A missing person is reported by the caller's own check.
  if (dealCompanyId && person.companyId === dealCompanyId) return null;

  const name = `${person.firstName} ${person.lastName}`.trim();
  if (!dealCompanyId) {
    return `This deal has no company, so ${name} can't be linked to it. Add a company to the deal first.`;
  }
  const company = await prisma.company.findUnique({ where: { id: dealCompanyId }, select: { name: true } });
  const companyName = company?.name ?? 'the company on this deal';
  if (!person.companyId) {
    return `${name} isn't linked to a company, so they can't be linked to a deal at ${companyName}.`;
  }
  return `${name} isn't at ${companyName}, the company on this deal.`;
}

/** As personDealMismatch, but refuses the request when the link is not allowed. */
export async function assertPersonFitsDeal(
  prisma: PrismaService,
  personId: string,
  dealCompanyId: string | null | undefined,
): Promise<void> {
  const reason = await personDealMismatch(prisma, personId, dealCompanyId);
  if (reason) throw new BadRequestException(reason);
}
