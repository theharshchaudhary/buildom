import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Prisma } from '@prisma/client';
import {
  CORE_PAGES,
  bannerSchema,
  brandProblem,
  brandSchema,
  editableTexts,
  faqSchema,
  listItemSchema,
  listKeyFrom,
  pageSchema,
  pageSlugSchema,
  textOverrideSchema,
  textProblem,
  type BannerInput,
  type BrandInput,
  type FaqInput,
  type ListItemInput,
  type ListKind,
  type PageInput,
} from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Public, type AuthUser } from '../common/auth.decorators';
import { ActivityService, MAX_UPLOAD_BYTES, StorageService } from '../common/common.module';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { ContentService } from './content.service';

const photo = () => FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } });
const listParam = z.enum(['MATERIAL', 'PROJECT_TYPE', 'PAYMENT_METHOD']);
const newPage = z.object({ slug: pageSlugSchema, titleEn: z.string().trim().min(1).max(100), titleNe: z.string().trim().min(1).max(100) });
const textsBody = z.object({ changes: z.array(textOverrideSchema).min(1).max(300) });

@Controller()
export class ContentController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
    private readonly storage: StorageService,
    private readonly activity: ActivityService,
  ) {}

  // ---------- the apps ----------

  @Public()
  @Get('content')
  all() {
    return this.content.all();
  }

  @Public()
  @Get('pages/:slug')
  async page(@Param('slug') slug: string) {
    const p = await this.prisma.page.findFirst({ where: { slug, published: true } });
    if (!p) throw notFound('Page');
    return p;
  }

  // ---------- wording ----------

  @Can('content')
  @Get('admin/texts')
  async texts() {
    const rows = await this.prisma.textOverride.findMany();
    const changed: Record<string, { en?: string; ne?: string }> = {};
    for (const r of rows) (changed[r.key] ??= {})[r.locale as 'en' | 'ne'] = r.value;
    return { texts: editableTexts(), changed };
  }

  /** null, or the original text, removes the change. */
  @Can('content')
  @Put('admin/texts')
  async saveTexts(@CurrentUser() staff: AuthUser, @Body(zod(textsBody)) body: z.infer<typeof textsBody>) {
    const original = new Map(editableTexts().map((t) => [t.key, t]));
    const writes: Prisma.PrismaPromise<unknown>[] = [];
    for (const c of body.changes) {
      const built = original.get(c.key);
      if (!built) throw badRequest('INVALID_TEXT', 'common.somethingWrong', { [c.key]: 'This text no longer exists.' });
      for (const locale of ['en', 'ne'] as const) {
        const value = c[locale];
        const where = { key_locale: { key: c.key, locale } };
        if (value === null || value === built[locale]) {
          writes.push(this.prisma.textOverride.deleteMany({ where: { key: c.key, locale } }));
          continue;
        }
        const problem = textProblem(c.key, value);
        if (problem) throw badRequest('INVALID_TEXT', 'common.somethingWrong', { [`${c.key}.${locale}`]: problem });
        writes.push(this.prisma.textOverride.upsert({ where, create: { key: c.key, locale, value, updatedById: staff.id }, update: { value, updatedById: staff.id } }));
      }
    }
    await this.prisma.$transaction(writes);
    await this.activity.log(staff.id, 'content.texts', 'TextOverride', body.changes[0].key, { keys: body.changes.map((c) => c.key).slice(0, 50) });
    await this.content.changed();
    return { ok: true };
  }

  // ---------- help questions ----------

  @Can('content')
  @Get('admin/faqs')
  faqs() {
    return this.prisma.faq.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
  }

  @Can('content')
  @Post('admin/faqs')
  async addFaq(@CurrentUser() staff: AuthUser, @Body(zod(faqSchema)) body: FaqInput) {
    const f = await this.prisma.faq.create({ data: body });
    return this.done(staff, 'content.faq', 'Faq', f.id, f);
  }

  @Can('content')
  @Patch('admin/faqs/:id')
  async editFaq(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(faqSchema)) body: FaqInput) {
    const { count } = await this.prisma.faq.updateMany({ where: { id }, data: body });
    if (!count) throw notFound('Question');
    return this.done(staff, 'content.faq', 'Faq', id);
  }

  @Can('content')
  @Delete('admin/faqs/:id')
  async removeFaq(@CurrentUser() staff: AuthUser, @Param('id') id: string) {
    await this.prisma.faq.deleteMany({ where: { id } });
    return this.done(staff, 'content.faq', 'Faq', id);
  }

  // ---------- pages ----------

  @Can('content')
  @Get('admin/pages')
  pages() {
    return this.prisma.page.findMany({ orderBy: { titleEn: 'asc' }, select: { slug: true, titleEn: true, titleNe: true, published: true, updatedAt: true } });
  }

  @Can('content')
  @Get('admin/pages/:slug')
  async adminPage(@Param('slug') slug: string) {
    const p = await this.prisma.page.findUnique({ where: { slug } });
    if (!p) throw notFound('Page');
    return p;
  }

  @Can('content')
  @Post('admin/pages')
  async addPage(@CurrentUser() staff: AuthUser, @Body(zod(newPage)) body: z.infer<typeof newPage>) {
    if (await this.prisma.page.findUnique({ where: { slug: body.slug }, select: { slug: true } })) throw conflict('PAGE_EXISTS');
    const p = await this.prisma.page.create({ data: body });
    return this.done(staff, 'content.page', 'Page', p.slug, p);
  }

  @Can('content')
  @Put('admin/pages/:slug')
  async savePage(@CurrentUser() staff: AuthUser, @Param('slug') slug: string, @Body(zod(pageSchema)) body: PageInput) {
    if (body.published && (!body.bodyEn || !body.bodyNe)) throw badRequest('PAGE_EMPTY', 'common.somethingWrong', { published: 'Write the page in both languages before publishing it.' });
    const { count } = await this.prisma.page.updateMany({ where: { slug }, data: body });
    if (!count) throw notFound('Page');
    return this.done(staff, 'content.page', 'Page', slug);
  }

  @Can('content')
  @Delete('admin/pages/:slug')
  async removePage(@CurrentUser() staff: AuthUser, @Param('slug') slug: string) {
    if ((CORE_PAGES as readonly string[]).includes(slug)) throw badRequest('CORE_PAGE');
    await this.prisma.page.deleteMany({ where: { slug } });
    return this.done(staff, 'content.page', 'Page', slug);
  }

  // ---------- banners ----------

  @Can('content')
  @Get('admin/banners')
  async banners() {
    const rows = await this.prisma.banner.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] });
    return rows.map(({ imageKey, ...b }) => ({ ...b, imageUrl: this.storage.publicUrl(imageKey) }));
  }

  @Can('content')
  @Post('admin/banners')
  async addBanner(@CurrentUser() staff: AuthUser, @Body(zod(bannerSchema)) body: BannerInput) {
    const b = await this.prisma.banner.create({ data: body });
    return this.done(staff, 'content.banner', 'Banner', b.id, { id: b.id });
  }

  @Can('content')
  @Patch('admin/banners/:id')
  async editBanner(@CurrentUser() staff: AuthUser, @Param('id') id: string, @Body(zod(bannerSchema)) body: BannerInput) {
    const { count } = await this.prisma.banner.updateMany({ where: { id }, data: body });
    if (!count) throw notFound('Banner');
    return this.done(staff, 'content.banner', 'Banner', id);
  }

  @Can('content')
  @Post('admin/banners/:id/image')
  @UseInterceptors(photo())
  async bannerImage(@CurrentUser() staff: AuthUser, @Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    if (!(await this.prisma.banner.findUnique({ where: { id }, select: { id: true } }))) throw notFound('Banner');
    const { key } = await this.storage.save(file, 'public', 'banners');
    await this.prisma.banner.update({ where: { id }, data: { imageKey: key } });
    return this.done(staff, 'content.banner', 'Banner', id);
  }

  @Can('content')
  @Delete('admin/banners/:id/image')
  async removeBannerImage(@CurrentUser() staff: AuthUser, @Param('id') id: string) {
    await this.prisma.banner.updateMany({ where: { id }, data: { imageKey: null } });
    return this.done(staff, 'content.banner', 'Banner', id);
  }

  @Can('content')
  @Delete('admin/banners/:id')
  async removeBanner(@CurrentUser() staff: AuthUser, @Param('id') id: string) {
    await this.prisma.banner.deleteMany({ where: { id } });
    return this.done(staff, 'content.banner', 'Banner', id);
  }

  // ---------- lists ----------

  @Can('lists')
  @Get('admin/lists/:list')
  async list(@Param('list', zod(listParam)) list: ListKind) {
    const [items, used] = await Promise.all([
      this.prisma.listItem.findMany({ where: { list }, orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] }),
      this.content.usage(list),
    ]);
    return items.map((i) => ({ ...i, used: used.get(i.key) ?? 0 }));
  }

  @Can('lists')
  @Post('admin/lists/:list')
  async addItem(@CurrentUser() staff: AuthUser, @Param('list', zod(listParam)) list: ListKind, @Body(zod(listItemSchema)) body: ListItemInput) {
    const key = listKeyFrom(body.nameEn);
    if (await this.prisma.listItem.findUnique({ where: { list_key: { list, key } }, select: { id: true } })) {
      throw conflict('LIST_ITEM_EXISTS');
    }
    const item = await this.prisma.listItem.create({ data: { ...body, list, key } });
    return this.done(staff, 'content.list', 'ListItem', item.id, item);
  }

  @Can('lists')
  @Patch('admin/lists/:list/:id')
  async editItem(@CurrentUser() staff: AuthUser, @Param('list', zod(listParam)) list: ListKind, @Param('id') id: string, @Body(zod(listItemSchema)) body: ListItemInput) {
    if (!body.active) await this.notLast(list, id);
    const { count } = await this.prisma.listItem.updateMany({ where: { id, list }, data: body });
    if (!count) throw notFound('Item');
    return this.done(staff, 'content.list', 'ListItem', id);
  }

  @Can('lists')
  @Delete('admin/lists/:list/:id')
  async removeItem(@CurrentUser() staff: AuthUser, @Param('list', zod(listParam)) list: ListKind, @Param('id') id: string) {
    const item = await this.prisma.listItem.findFirst({ where: { id, list } });
    if (!item) throw notFound('Item');
    if ((await this.content.usage(list)).get(item.key)) throw conflict('LIST_ITEM_USED');
    await this.notLast(list, id);
    await this.prisma.listItem.delete({ where: { id } });
    return this.done(staff, 'content.list', 'ListItem', id);
  }

  /** The app needs at least one choice in every list. */
  private async notLast(list: ListKind, id: string) {
    if (!(await this.prisma.listItem.count({ where: { list, active: true, id: { not: id } } }))) throw badRequest('LAST_LIST_ITEM');
  }

  // ---------- brand ----------

  @Can('brand')
  @Get('admin/brand')
  brand() {
    return this.content.brand();
  }

  @Can('brand')
  @Put('admin/brand')
  async saveBrand(@CurrentUser() staff: AuthUser, @Body(zod(brandSchema)) body: BrandInput) {
    const problem = brandProblem(body.primary, body.accent);
    if (problem) throw badRequest('BRAND_COLOUR', 'common.somethingWrong', { primary: problem });
    await this.content.saveBrand(body, staff.id);
    await this.activity.log(staff.id, 'brand.update', 'AppSetting', 'brand');
    return this.content.brand();
  }

  @Can('brand')
  @Post('admin/brand/logo')
  @HttpCode(200)
  @UseInterceptors(photo())
  async logo(@CurrentUser() staff: AuthUser, @UploadedFile() file: Express.Multer.File) {
    const { key } = await this.storage.save(file, 'public', 'brand');
    await this.content.saveBrand({ logoKey: key }, staff.id);
    await this.activity.log(staff.id, 'brand.update', 'AppSetting', 'brand');
    return this.content.brand();
  }

  @Can('brand')
  @Delete('admin/brand/logo')
  async removeLogo(@CurrentUser() staff: AuthUser) {
    await this.content.saveBrand({ logoKey: null }, staff.id);
    await this.activity.log(staff.id, 'brand.update', 'AppSetting', 'brand');
    return this.content.brand();
  }

  private async done<T>(staff: AuthUser, action: string, entityType: string, id: string, result?: T) {
    await this.activity.log(staff.id, action, entityType, id);
    await this.content.changed();
    return result ?? { ok: true };
  }
}
