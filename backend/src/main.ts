import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { env } from './config/env';
import { WsAdapter } from '@nestjs/platform-ws';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';

const JSON_BODY_LIMIT = '5mb';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.useGlobalFilters(new HttpExceptionFilter(), new PrismaExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: JSON_BODY_LIMIT }));

  app.enableCors({
    origin: (origin, cb) => {
      if (env.nodeEnv === 'production') {
        if (!env.frontendUrl?.trim()) {
          return cb(new Error('FRONTEND_URL must be set in production'), false);
        }
        if (!origin) return cb(null, false);
        const allowed = env.frontendUrl.replace(/\/$/, '');
        const match = origin === allowed || origin === env.frontendUrl;
        return cb(null, match ? origin : false);
      }
      if (!origin || !env.frontendUrl) return cb(null, true);
      const allowed = env.frontendUrl.replace(/\/$/, '');
      const match = origin === allowed || origin === env.frontendUrl;
      cb(null, match ? origin : false);
    },
    credentials: true,
  });

  app.useWebSocketAdapter(new WsAdapter(app));

  await app.listen(env.port);
}

bootstrap();
