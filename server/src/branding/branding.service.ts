import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_ORG_NAME, NAV_KEY_PATTERN, NAV_ORDER_KEY, ORG_NAME_KEY } from './branding.constants';

export interface Branding {
  name: string;
  /** Menu item keys, first to last. Empty means the default order. */
  navOrder: string[];
}

/** Keep only well-formed keys, once each, in the order given. */
export function cleanNavOrder(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const key of input) {
    if (typeof key === 'string' && NAV_KEY_PATTERN.test(key)) seen.add(key);
  }
  return [...seen];
}

@Injectable()
export class BrandingService {
  constructor(private prisma: PrismaService) {}

  async get(): Promise<Branding> {
    const [name, navOrder] = await Promise.all([this.getName(), this.getNavOrder()]);
    return { name, navOrder };
  }

  /** Change the name, the menu order, or both. Whatever is left out stays as it was. */
  async update(changes: { name?: string; navOrder?: string[] }): Promise<Branding> {
    if (changes.name !== undefined) await this.setName(changes.name);
    if (changes.navOrder !== undefined) await this.setNavOrder(changes.navOrder);
    return this.get();
  }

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

  /** The saved menu order, or an empty list for the default. Unreadable counts as not set. */
  async getNavOrder(): Promise<string[]> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: NAV_ORDER_KEY } });
    if (!row?.value) return [];
    try {
      return cleanNavOrder(JSON.parse(row.value));
    } catch {
      return [];
    }
  }

  /** Save the menu order. An empty list removes it, so the default order shows again. */
  async setNavOrder(order: string[]): Promise<string[]> {
    const clean = cleanNavOrder(order);
    if (clean.length === 0) {
      await this.prisma.appSetting.deleteMany({ where: { key: NAV_ORDER_KEY } });
      return [];
    }
    const value = JSON.stringify(clean);
    await this.prisma.appSetting.upsert({
      where: { key: NAV_ORDER_KEY },
      create: { key: NAV_ORDER_KEY, value },
      update: { value },
    });
    return clean;
  }
}