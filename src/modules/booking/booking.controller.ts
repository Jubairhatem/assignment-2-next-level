import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/sendResponse';
import { parseId } from '../../utils/validation';
import { bookingService } from './booking.service';
import { validateCreateBookingBody } from './booking.validation';

export const bookingController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const input = validateCreateBookingBody(req.body);
    const booking = await bookingService.create(input, req.user!.id);

    return sendSuccess(res, 201, 'Tickets booked successfully', booking);
  }),

  getMine: asyncHandler(async (req: Request, res: Response) => {
    const bookings = await bookingService.getMyBookings(req.user!.id);

    return sendSuccess(res, 200, 'Bookings retrieved successfully', bookings);
  }),

  cancel: asyncHandler(async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const booking = await bookingService.cancel(id, req.user!.id);

    return sendSuccess(res, 200, 'Booking cancelled successfully', booking);
  }),
};
