import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware';
import { requireRole } from '../../middleware/role.middleware';
import { eventController } from './event.controller';

export const eventRouter = Router();

eventRouter.post(
  '/',
  authMiddleware,
  requireRole('organizer'),
  eventController.create,
);

eventRouter.get('/', eventController.getAll);
eventRouter.get('/:id', eventController.getById);

eventRouter.patch(
  '/:id',
  authMiddleware,
  requireRole('organizer'),
  eventController.update,
);

eventRouter.delete(
  '/:id',
  authMiddleware,
  requireRole('organizer'),
  eventController.remove,
);
