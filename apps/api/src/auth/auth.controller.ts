import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  loginSchema,
  logoutSchema,
  passwordResetCompleteSchema,
  passwordResetStartSchema,
  refreshSchema,
  signupCompleteSchema,
  signupStartSchema,
  type LoginInput,
  type SignupCompleteInput,
} from '@buildom/shared';
import { z } from 'zod';
import { Public } from '../common/auth.decorators';
import { zod } from '../common/zod.pipe';
import { AuthService } from './auth.service';

/** Sign-up uses an SMS OTP; login uses phone + password. */
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup/start')
  @HttpCode(200)
  signupStart(@Body(zod(signupStartSchema)) body: z.infer<typeof signupStartSchema>) {
    return this.auth.signupStart(body.phone, body.referralCode);
  }

  @Post('signup/complete')
  signupComplete(@Body(zod(signupCompleteSchema)) body: SignupCompleteInput) {
    return this.auth.signupComplete(body);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body(zod(loginSchema)) body: LoginInput) {
    return this.auth.login(body.phone, body.password);
  }

  @Post('password-reset/start')
  @HttpCode(200)
  resetStart(@Body(zod(passwordResetStartSchema)) body: { phone: string }) {
    return this.auth.resetStart(body.phone);
  }

  @Post('password-reset/complete')
  @HttpCode(200)
  resetComplete(@Body(zod(passwordResetCompleteSchema)) body: z.infer<typeof passwordResetCompleteSchema>) {
    return this.auth.resetComplete(body.phone, body.code, body.password);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(zod(refreshSchema)) body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Body(zod(logoutSchema)) body: z.infer<typeof logoutSchema>) {
    return this.auth.logout(body.refreshToken, body.pushToken);
  }
}
