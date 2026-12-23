import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  createProjectSchema,
  projectExpenseSchema,
  projectItemSchema,
  projectStageSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type ProjectExpenseInput,
  type ProjectItemInput,
  type UpdateProjectInput,
} from '@buildom/shared';
import { z } from 'zod';
import { Can, CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { zod } from '../common/zod.pipe';
import { ContentService } from '../content/content.service';

const MAX_PROJECTS = 50;
const MAX_ROWS = 300;
const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const stageName = projectStageSchema.pick({ name: true });
const stagePatch = projectStageSchema.pick({ done: true });

const detail = {
  stages: { orderBy: { sortOrder: 'asc' } },
  items: { orderBy: { createdAt: 'asc' } },
  expenses: { orderBy: { spentAt: 'desc' } },
  jobs: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, title: true, status: true, addressText: true, budgetMin: true, budgetMax: true, createdAt: true,
      category: { select: { nameEn: true, nameNe: true, icon: true } },
      bookings: { select: { payments: { where: { status: 'CONFIRMED' }, select: { amount: true } } } },
    },
  },
  orders: {
    where: { status: { notIn: ['REJECTED', 'CANCELLED'] } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, total: true, paidAt: true, createdAt: true, shop: { select: { name: true } } },
  },
} satisfies Prisma.ProjectInclude;

/** A customer's building project: estimate, stages, spending and the jobs posted for it. */
@Controller()
export class ProjectsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
  ) {}

  @Roles('CUSTOMER')
  @Get('projects')
  async list(@CurrentUser() u: AuthUser) {
    const rows = await this.prisma.project.findMany({ where: { customerId: u.id }, orderBy: { updatedAt: 'desc' }, include: detail });
    return rows.map((p) => {
      const { stages, items: _i, expenses: _e, orders: _o, jobs, ...rest } = this.present(p);
      return { ...rest, stagesDone: stages.filter((s) => s.done).length, stageCount: stages.length, jobCount: jobs.length };
    });
  }

  @Roles('CUSTOMER')
  @Post('projects')
  async create(@CurrentUser() u: AuthUser, @Body(zod(createProjectSchema)) body: CreateProjectInput) {
    if ((await this.prisma.project.count({ where: { customerId: u.id } })) >= MAX_PROJECTS) throw conflict('TOO_MANY_PROJECTS');
    await this.content.checkKey('PROJECT_TYPE', body.type);
    const stages = await this.content.stagesFor(body.type);
    const { id } = await this.prisma.project.create({
      data: { ...body, customerId: u.id, stages: { create: stages.map((s, sortOrder) => ({ name: s.en, nameNe: s.ne, sortOrder })) } },
    });
    return this.get(u, id);
  }

  @Roles('CUSTOMER')
  @Get('projects/:id')
  async get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const p = await this.prisma.project.findFirst({ where: { id, customerId: u.id }, include: detail });
    if (!p) throw notFound('Project');
    return this.present(p);
  }

  @Roles('CUSTOMER')
  @Patch('projects/:id')
  async update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(updateProjectSchema)) body: UpdateProjectInput) {
    await this.own(u, id);
    await this.prisma.project.update({ where: { id }, data: body });
    return this.get(u, id);
  }

  /** Jobs posted for the project stay; only the grouping goes. */
  @Roles('CUSTOMER')
  @Delete('projects/:id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.own(u, id);
    await this.prisma.project.delete({ where: { id } });
    return { ok: true };
  }

  // ---------- stages ----------

  @Roles('CUSTOMER')
  @Post('projects/:id/stages')
  async addStage(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(stageName)) body: z.infer<typeof stageName>) {
    await this.own(u, id);
    const count = await this.prisma.projectStage.count({ where: { projectId: id } });
    if (count >= MAX_ROWS) throw conflict('TOO_MANY_ROWS');
    await this.prisma.projectStage.create({ data: { projectId: id, name: body.name, sortOrder: count } });
    return this.touched(u, id);
  }

  @Roles('CUSTOMER')
  @Patch('projects/:id/stages/:rowId')
  async setStage(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('rowId') rowId: string, @Body(zod(stagePatch)) body: z.infer<typeof stagePatch>) {
    await this.own(u, id);
    const { count } = await this.prisma.projectStage.updateMany({ where: { id: rowId, projectId: id }, data: { done: body.done } });
    if (!count) throw notFound('Stage');
    return this.touched(u, id);
  }

  @Roles('CUSTOMER')
  @Delete('projects/:id/stages/:rowId')
  async removeStage(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('rowId') rowId: string) {
    await this.own(u, id);
    await this.prisma.projectStage.deleteMany({ where: { id: rowId, projectId: id } });
    return this.touched(u, id);
  }

  // ---------- estimate lines (bill of quantities) ----------

  @Roles('CUSTOMER')
  @Post('projects/:id/items')
  async addItem(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(projectItemSchema)) body: ProjectItemInput) {
    await this.own(u, id);
    if ((await this.prisma.projectItem.count({ where: { projectId: id } })) >= MAX_ROWS) throw conflict('TOO_MANY_ROWS');
    await this.prisma.projectItem.create({ data: { ...body, projectId: id } });
    return this.touched(u, id);
  }

  @Roles('CUSTOMER')
  @Delete('projects/:id/items/:rowId')
  async removeItem(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('rowId') rowId: string) {
    await this.own(u, id);
    await this.prisma.projectItem.deleteMany({ where: { id: rowId, projectId: id } });
    return this.touched(u, id);
  }

  // ---------- spending ----------

  @Roles('CUSTOMER')
  @Post('projects/:id/expenses')
  async addExpense(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(zod(projectExpenseSchema)) body: ProjectExpenseInput) {
    await this.own(u, id);
    if ((await this.prisma.projectExpense.count({ where: { projectId: id } })) >= MAX_ROWS) throw conflict('TOO_MANY_ROWS');
    await this.prisma.projectExpense.create({ data: { ...body, projectId: id } });
    return this.touched(u, id);
  }

  @Roles('CUSTOMER')
  @Delete('projects/:id/expenses/:rowId')
  async removeExpense(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('rowId') rowId: string) {
    await this.own(u, id);
    await this.prisma.projectExpense.deleteMany({ where: { id: rowId, projectId: id } });
    return this.touched(u, id);
  }

  // ---------- staff ----------

  @Can('work.view')
  @Get('admin/projects')
  async adminList(@Query(zod(listQuery)) q: z.infer<typeof listQuery>) {
    const where: Prisma.ProjectWhereInput = q.q
      ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { customer: { fullName: { contains: q.q, mode: 'insensitive' } } }] }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.project.count({ where }),
      this.prisma.project.findMany({
        where, orderBy: { updatedAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
        include: { ...detail, customer: { select: { id: true, fullName: true } } },
      }),
    ]);
    return {
      total,
      items: rows.map((p) => {
        const { stages, items: _i, expenses: _e, orders: _o, jobs, ...rest } = this.present(p);
        return { ...rest, customer: p.customer, stagesDone: stages.filter((s) => s.done).length, stageCount: stages.length, jobs: jobs.map((j) => ({ id: j.id, title: j.title })) };
      }),
    };
  }

  private async own(u: AuthUser, id: string) {
    if (!(await this.prisma.project.findFirst({ where: { id, customerId: u.id }, select: { id: true } }))) throw notFound('Project');
  }

  /** Lists show the project worked on last first. */
  private async touched(u: AuthUser, id: string) {
    await this.prisma.project.update({ where: { id }, data: { updatedAt: new Date() } });
    return this.get(u, id);
  }

  private present(p: Prisma.ProjectGetPayload<{ include: typeof detail }>) {
    const jobs = p.jobs.map(({ bookings, ...j }) => ({ ...j, paid: bookings.flatMap((b) => b.payments).reduce((s, x) => s + x.amount, 0) }));
    const paidToWorkers = jobs.reduce((s, j) => s + j.paid, 0);
    const paidForMaterials = p.orders.reduce((s, o) => s + (o.paidAt ? o.total : 0), 0);
    return {
      ...p,
      jobs,
      paidForMaterials,
      estimate: p.items.reduce((s, i) => s + Math.round(i.quantity * i.rate), 0),
      paidToWorkers,
      spent: paidToWorkers + paidForMaterials + p.expenses.reduce((s, e) => s + e.amount, 0),
    };
  }
}
