import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/sendResponse';
import { authService } from './auth.service';
import { validateLoginBody, validateSignupBody } from './auth.validation';

export const authController = {
  signup: asyncHandler(async (req: Request, res: Response) => {
    const input = validateSignupBody(req.body);
    const user = await authService.signup(input);

    return sendSuccess(res, 201, 'User registered successfully', {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      created_at: user.created_at,
      updated_at: user.updated_at,
    });
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const input = validateLoginBody(req.body);
    const result = await authService.login(input);

    return sendSuccess(res, 200, 'Login successful', result);
  }),
};
