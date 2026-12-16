import './env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import path from 'node:path';
import { AppModule } from './app.module';
import { config } from './config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.enableCors({ origin: config.corsOrigins.length ? config.corsOrigins : false, credentials: true });
  app.setGlobalPrefix('api/v1', { exclude: ['media/(.*)'] });
  app.enableShutdownHooks();

  // Public media only (avatars, portfolio, job photos). Identity documents
  // live under uploads/private and are served only by AdminController.
  app.useStaticAssets(path.resolve(config.uploadDir, 'public'), {
    prefix: '/media/',
    index: false,
    dotfiles: 'deny',
  });

  // HOST=127.0.0.1 on the server, so only nginx can reach it.
  await app.listen(config.port, process.env.HOST ?? '0.0.0.0');
  console.log(`Buildom API on http://localhost:${config.port}/api/v1`);
}
bootstrap();
