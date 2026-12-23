import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  DEFAULT_BRAND,
  GATEWAY_DEFS,
  LIST_KINDS,
  setAppName,
  setTextOverrides,
  type AppContent,
  type Brand,
  type BrandInput,
  type ListKind,
  type StageName,
} from '@buildom/shared';
import { badRequest } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { StorageService } from '../common/common.module';
import { SettingsService } from '../settings/settings.service';
import { GatewaysService } from '../online/gateways.service';

const CACHE_MS = 30_000;
const BRAND_KEY = 'brand';
type StoredBrand = Partial<BrandInput> & { logoKey?: string | null };

/** What staff write for the apps: wording, lists, help, pages, banners and the brand. */
@Injectable()
export class ContentService implements OnModuleInit {
  private readonly logger = new Logger('Content');
  private cache: { at: number; value: AppContent } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
    private readonly gateways: GatewaysService,
  ) {}

  onModuleInit() {
    return this.refreshWording();
  }

  /** Texts, emails and pushes sent from here use the changed wording too. */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async refreshWording() {
    try {
      const [texts, brand] = await Promise.all([this.texts(), this.brand()]);
      setTextOverrides(texts);
      setAppName({ en: brand.appName, ne: brand.appNameNe });
    } catch (e) {
      this.logger.warn(`Could not load the wording: ${(e as Error).message}`);
    }
  }

  /** After staff change something. */
  async changed() {
    this.cache = null;
    await this.refreshWording();
  }

  async all(): Promise<AppContent> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const now = new Date();
    const [texts, brand, lists, faqs, pages, banners, gateways, milestoneMinAmount] = await Promise.all([
      this.texts(),
      this.brand(),
      this.prisma.listItem.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }], select: { list: true, key: true, nameEn: true, nameNe: true, icon: true, active: true } }),
      this.prisma.faq.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, questionEn: true, questionNe: true, answerEn: true, answerNe: true, audience: true } }),
      this.prisma.page.findMany({ where: { published: true }, select: { slug: true, titleEn: true, titleNe: true } }),
      this.prisma.banner.findMany({
        where: { active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        take: 10,
      }),
      this.gateways.available(),
      this.settings.get('milestoneMinAmount'),
    ]);
    const value: AppContent = {
      texts,
      brand,
      lists: lists as AppContent['lists'],
      faqs,
      pages,
      banners: banners.map((b) => ({ id: b.id, titleEn: b.titleEn, titleNe: b.titleNe, textEn: b.textEn, textNe: b.textNe, link: b.link, audience: b.audience, imageUrl: this.storage.publicUrl(b.imageKey) })),
      gateways: gateways.map((g) => ({ key: g.key, test: g.test, label: GATEWAY_DEFS[g.key].label, minAmount: GATEWAY_DEFS[g.key].minAmount })),
      milestoneMinAmount,
    };
    this.cache = { at: Date.now(), value };
    return value;
  }

  private async texts() {
    const texts: AppContent['texts'] = { en: {}, ne: {} };
    for (const r of await this.prisma.textOverride.findMany()) {
      if (r.locale === 'en' || r.locale === 'ne') texts[r.locale][r.key] = r.value;
    }
    return texts;
  }

  // ---------- brand ----------

  private async storedBrand() {
    return ((await this.prisma.appSetting.findUnique({ where: { key: BRAND_KEY } }))?.value ?? {}) as StoredBrand;
  }

  async brand(): Promise<Brand> {
    const { logoKey, ...saved } = await this.storedBrand();
    return { ...DEFAULT_BRAND, ...saved, logoUrl: this.storage.publicUrl(logoKey) };
  }

  async saveBrand(patch: StoredBrand, staffId: string) {
    const value = { ...(await this.storedBrand()), ...patch };
    await this.prisma.appSetting.upsert({ where: { key: BRAND_KEY }, create: { key: BRAND_KEY, value, updatedById: staffId }, update: { value, updatedById: staffId } });
    await this.changed();
  }

  // ---------- lists ----------

  /** People can only pick what staff show, but may keep what they picked before (`current`). */
  async checkKey(list: ListKind, key: string, current?: string) {
    if (key === current) return;
    if (!(await this.prisma.listItem.findFirst({ where: { list, key, active: true }, select: { id: true } }))) {
      throw badRequest('NOT_IN_LIST', 'common.somethingWrong', { [list === 'MATERIAL' ? 'category' : list === 'PROJECT_TYPE' ? 'type' : 'method']: 'errors.required' });
    }
  }

  async stagesFor(type: string): Promise<StageName[]> {
    const item = await this.prisma.listItem.findUnique({ where: { list_key: { list: 'PROJECT_TYPE', key: type } }, select: { stages: true } });
    return (item?.stages ?? []) as unknown as StageName[];
  }

  /** How often each item is used, so staff know what hiding or deleting affects. */
  async usage(list: ListKind): Promise<Map<string, number>> {
    const rows: [string | null, number][] =
      list === 'MATERIAL'
        ? (await this.prisma.product.groupBy({ by: ['category'], _count: true })).map((r) => [r.category, r._count])
        : list === 'PROJECT_TYPE'
          ? (await this.prisma.project.groupBy({ by: ['type'], _count: true })).map((r) => [r.type, r._count])
          : [
              ...(await this.prisma.payment.groupBy({ by: ['method'], _count: true })).map((r) => [r.method, r._count] as [string, number]),
              ...(await this.prisma.materialOrder.groupBy({ by: ['paidMethod'], where: { paidMethod: { not: null } }, _count: true })).map((r) => [r.paidMethod, r._count] as [string | null, number]),
            ];
    const out = new Map<string, number>();
    for (const [k, n] of rows) if (k) out.set(k, (out.get(k) ?? 0) + n);
    return out;
  }

  isList(v: string): v is ListKind {
    return (LIST_KINDS as readonly string[]).includes(v);
  }
}
