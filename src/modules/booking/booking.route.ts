import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware';
import { bookingController } from './booking.controller';

export const bookingRouter = Router();

bookingRouter.post('/', authMiddleware, bookingController.create);
bookingRouter.get('/', authMiddleware, bookingController.getMine);
bookingRouter.patch('/:id/cancel', authMiddleware, bookingController.cancel);
