import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_ORG_NAME, ORG_NAME_KEY } from './branding.constants';

@Injectable()
export class BrandingService {
  constructor(private prisma: PrismaService) {}

  /** The name to show: the one an administrator saved, or the default. */
  async getName(): Promise<string> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: ORG_NAME_KEY } });
    const saved = row?.value?.trim();
    return saved ? saved : DEFAULT_ORG_NAME;
  }

  /** Save a new name. A blank name removes the saved one, so the default shows again. */
  async setName(name: string): Promise<string> {
    const clean = name.trim();
    if (!clean) {
      await this.prisma.appSetting.deleteMany({ where: { key: ORG_NAME_KEY } });
      return DEFAULT_ORG_NAME;
    }
    await this.prisma.appSetting.upsert({
      where: { key: ORG_NAME_KEY },
      create: { key: ORG_NAME_KEY, value: clean },
      update: { value: clean },
    });
    return clean;
  }
}