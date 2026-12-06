import { ValidationErrorItem } from '../../utils/AppError';
import { asRecord, parseInteger, throwIfErrors } from '../../utils/validation';

export interface CreateBookingInput {
  event_id: number;
  tickets_booked: number;
}

export function validateCreateBookingBody(body: unknown): CreateBookingInput {
  const data = asRecord(body);
  const errors: ValidationErrorItem[] = [];

  const eventId = parseInteger(data.event_id);
  if (eventId === null || eventId <= 0) {
    errors.push({
      field: 'event_id',
      message: 'Event id must be a positive integer',
    });
  }

  const ticketsBooked = parseInteger(data.tickets_booked);
  if (ticketsBooked === null || ticketsBooked <= 0) {
    errors.push({
      field: 'tickets_booked',
      message: 'Tickets booked must be an integer greater than 0',
    });
  }

  throwIfErrors(errors);

  return {
    event_id: eventId as number,
    tickets_booked: ticketsBooked as number,
  };
}
