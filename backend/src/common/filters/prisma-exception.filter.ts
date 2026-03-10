import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '@prisma/client';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    switch (exception.code) {
      case 'P2002': {
        const target = (exception.meta?.target as string[] | undefined)?.[0] ?? 'field';
        res.status(HttpStatus.CONFLICT).json({
          error: `A record with this ${target} already exists.`,
          statusCode: HttpStatus.CONFLICT,
        });
        break;
      }
      case 'P2025':
        res.status(HttpStatus.NOT_FOUND).json({
          error: 'Record not found.',
          statusCode: HttpStatus.NOT_FOUND,
        });
        break;
      default:
        this.logger.warn(`Unmapped Prisma error: ${exception.code}`, exception.message);
        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          error: 'A database error occurred.',
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        });
    }
  }
}
