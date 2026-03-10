import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const payload = exception.getResponse();
      const raw = typeof payload === 'string' ? payload : (payload as { message?: string | string[] })?.message;
      if (Array.isArray(raw)) message = raw[0] ?? 'Bad request';
      else if (typeof raw === 'string') message = raw;
      else message = exception.message;
    } else if (exception instanceof Error) {
      message = exception.message;
      this.logger.warn(`Unhandled error: ${exception.message}`);
    }

    res.status(status).json({ error: message, statusCode: status });
  }
}
