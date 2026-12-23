import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/auth.decorators';
import { StorageService } from '../common/common.module';
import { PrismaService } from '../common/prisma.service';

@Controller('categories')
export class CategoriesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Active service categories, in display order. Admin editing lives in AdminController. */
  @Public()
  @Get()
  async list() {
    const rows = await this.prisma.serviceCategory.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, slug: true, nameEn: true, nameNe: true, icon: true, imageKey: true },
    });
    return rows.map(({ imageKey, ...c }) => ({ ...c, imageUrl: this.storage.publicUrl(imageKey) }));
  }
}
