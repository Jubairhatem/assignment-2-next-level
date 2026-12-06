import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/sendResponse';
import { parseId } from '../../utils/validation';
import { eventService } from './event.service';
import {
  validateCreateEventBody,
  validateEventSearch,
  validateUpdateEventBody,
} from './event.validation';

export const eventController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const input = validateCreateEventBody(req.body);
    const event = await eventService.create(input, req.user!.id);

    return sendSuccess(res, 201, 'Event created successfully', event);
  }),

  getAll: asyncHandler(async (req: Request, res: Response) => {
    const { search } = validateEventSearch(req.query);
    const events = await eventService.getAll(search);

    return sendSuccess(res, 200, 'Events retrieved successfully', events);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const event = await eventService.getById(id);

    return sendSuccess(res, 200, 'Event retrieved successfully', event);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const input = validateUpdateEventBody(req.body);
    const event = await eventService.update(id, input, req.user!.id);

    return sendSuccess(res, 200, 'Event updated successfully', event);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    await eventService.remove(id, req.user!.id);

    return sendSuccess(res, 200, 'Event deleted successfully', null);
  }),
};
