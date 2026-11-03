import { AppError } from '../../shared/errors/app-error.js';

export class IamError extends AppError {
  constructor(statusCode: number, message: string, code: string) {
    super(message, statusCode, code);
    this.name = 'IamError';
  }
}

export const unauthorized = (message = 'Authentication failed') => new IamError(401, message, 'UNAUTHORIZED');
export const forbidden = (message = 'Insufficient permission') => new IamError(403, message, 'FORBIDDEN');
export const notFound = (message = 'Resource not found') => new IamError(404, message, 'NOT_FOUND');
export const conflict = (message = 'Resource already exists') => new IamError(409, message, 'CONFLICT');
export const validation = (message: string) => new IamError(400, message, 'VALIDATION_ERROR');
