import { Body, Controller, Get, Patch } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth.decorators';
import { ActivityService } from '../common/common.module';
import { zod } from '../common/zod.pipe';
import { SettingsService } from './settings.service';

const patchSchema = z.record(z.string(), z.union([z.number(), z.boolean()]));

@Controller('admin/settings')
export class SettingsController {
  constructor(
    private readonly settings: SettingsService,
    private readonly activity: ActivityService,
  ) {}

  /** Operations staff can see the rules; only administrators change them. */
  @Roles('ADMIN', 'OPS')
  @Get()
  read() {
    return this.settings.all();
  }

  @Roles('ADMIN')
  @Patch()
  async update(@CurrentUser() admin: AuthUser, @Body(zod(patchSchema)) body: z.infer<typeof patchSchema>) {
    const changes = await this.settings.update(body, admin.id);
    for (const c of changes) {
      await this.activity.log(admin.id, 'settings.update', 'AppSetting', c.key, { from: c.from, to: c.to });
    }
    return this.settings.all();
  }
}

/** The few rules the apps need to show prices and waiting times. */
@Controller('config')
export class PublicConfigController {
  constructor(private readonly settings: SettingsService) {}

  @Public()
  @Get()
  async read() {
    const { emergencyFeePercent, emergencyResponseMinutes, providerResponseHours, signupsOpen, buildCostBasic, buildCostStandard, buildCostPremium } = await this.settings.all();
    return { emergencyFeePercent, emergencyResponseMinutes, providerResponseHours, signupsOpen, buildCostBasic, buildCostStandard, buildCostPremium };
  }
}
