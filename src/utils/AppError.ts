export interface ValidationErrorItem {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors?: ValidationErrorItem[];

  constructor(statusCode: number, message: string, errors?: ValidationErrorItem[]) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    if (errors && errors.length > 0) {
      this.errors = errors;
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static badRequest(message = 'Bad Request', errors?: ValidationErrorItem[]): AppError {
    return new AppError(400, message, errors);
  }

  static unauthorized(message = 'Unauthorized'): AppError {
    return new AppError(401, message);
  }

  static forbidden(message = 'Forbidden'): AppError {
    return new AppError(403, message);
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError(404, message);
  }

  static conflict(message = 'Conflict'): AppError {
    return new AppError(409, message);
  }
}
