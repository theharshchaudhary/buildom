import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminController } from './admin/admin.controller';
import { ManagementController } from './admin/management.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { CategoriesController } from './catalog/categories.controller';
import { ChannelsController } from './channels/channels.controller';
import { Public } from './common/auth.decorators';
import { AuthGuard } from './common/auth.guard';
import { CommonModule } from './common/common.module';
import { BookingsService } from './marketplace/bookings.service';
import { CancellationPolicy } from './marketplace/cancellation.policy';
import { ChatController } from './marketplace/chat.controller';
import { JobsService } from './marketplace/jobs.service';
import { MarketplaceController } from './marketplace/marketplace.controller';
import { PaymentsController } from './marketplace/payments.controller';
import { MaterialsController } from './materials/materials.controller';
import { OrdersController } from './materials/orders.controller';
import { ShopReviewsController } from './materials/shop-reviews.controller';
import { ProjectsController } from './projects/projects.controller';
import { ReferralsController } from './referrals/referrals.controller';
import { ReferralsService } from './referrals/referrals.service';
import { PublicConfigController, SettingsController } from './settings/settings.controller';
import { ComplaintsController } from './support/complaints.controller';
import { UsersController } from './users/users.controller';
import { ProvidersController, WorkerSelfController } from './workers/workers.controller';
import { WorkersService } from './workers/workers.service';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [CommonModule, JwtModule.register({}), ScheduleModule.forRoot()],
  controllers: [
    HealthController,
    AuthController,
    UsersController,
    CategoriesController,
    ProvidersController,
    WorkerSelfController,
    MarketplaceController,
    ComplaintsController,
    AdminController,
    ManagementController,
    SettingsController,
    PublicConfigController,
    ChatController,
    PaymentsController,
    ProjectsController,
    MaterialsController,
    OrdersController,
    ShopReviewsController,
    ReferralsController,
    ChannelsController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    AuthService,
    ReferralsService,
    WorkersService,
    JobsService,
    BookingsService,
    CancellationPolicy,
  ],
})
export class AppModule {}
