import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/auth.decorators';
import { PrismaService } from '../common/prisma.service';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  /** Active service categories, in display order. Admin editing lives in AdminController. */
  @Public()
  @Get()
  list() {
    return this.prisma.serviceCategory.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, slug: true, nameEn: true, nameNe: true, icon: true },
    });
  }
}
