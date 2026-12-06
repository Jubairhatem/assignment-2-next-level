import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { Role } from '../types/roles';

interface DecodedToken {
  id?: unknown;
  role?: unknown;
}

export function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;

  if (typeof header !== 'string' || header.trim() === '') {
    next(AppError.unauthorized('Authentication token is required'));
    return;
  }

  let token = header.trim();
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(token);
  if (bearerMatch) {
    token = bearerMatch[1].trim();
  }

  if (token === '') {
    next(AppError.unauthorized('Authentication token is required'));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);

    if (typeof decoded === 'string') {
      throw new Error('Invalid token payload');
    }

    const payload = decoded as DecodedToken;
    const isValidRole = payload.role === 'attendee' || payload.role === 'organizer';

    if (typeof payload.id !== 'number' || !isValidRole) {
      throw new Error('Invalid token payload');
    }

    req.user = { id: payload.id, role: payload.role as Role };
    next();
  } catch {
    next(AppError.unauthorized('Invalid or expired token'));
  }
}
