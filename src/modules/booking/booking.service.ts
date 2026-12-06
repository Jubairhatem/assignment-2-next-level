import { AppError } from '../../utils/AppError';
import { bookingRepository } from './booking.repository';
import { CreateBookingInput } from './booking.validation';

function hasEventPassed(eventDate: Date): boolean {
  return new Date(eventDate).getTime() < Date.now();
}

export const bookingService = {
  async create(input: CreateBookingInput, userId: number) {
    return bookingRepository.withTransaction(async (client) => {
      const event = await bookingRepository.findEventForUpdate(
        client,
        input.event_id,
      );

      if (!event) {
        throw AppError.notFound('Event not found');
      }

      if (event.organizer_id === userId) {
        throw AppError.forbidden('Organizers cannot book their own events');
      }

      if (hasEventPassed(event.date)) {
        throw AppError.badRequest('Event has already passed');
      }

      if (event.available_seats < input.tickets_booked) {
        throw AppError.badRequest(
          'Insufficient available seats for this event',
        );
      }

      const totalPrice = (
        Number(event.price) * input.tickets_booked
      ).toFixed(2);

      await bookingRepository.decrementAvailableSeats(
        client,
        event.id,
        input.tickets_booked,
      );

      return bookingRepository.insertBooking(client, {
        eventId: event.id,
        attendeeId: userId,
        tickets: input.tickets_booked,
        totalPrice,
      });
    });
  },

  async getMyBookings(userId: number) {
    const rows = await bookingRepository.findByAttendee(userId);

    return rows.map((row) => ({
      id: row.id,
      event: {
        id: row.event_id,
        title: row.event_title,
        date: row.event_date,
        location: row.event_location,
      },
      tickets_booked: row.tickets_booked,
      total_price: row.total_price,
      status: row.status,
      created_at: row.created_at,
    }));
  },

  async cancel(bookingId: number, userId: number) {
    return bookingRepository.withTransaction(async (client) => {
      const booking = await bookingRepository.findByIdForUpdate(
        client,
        bookingId,
      );

      if (!booking) {
        throw AppError.notFound('Booking not found');
      }

      if (booking.attendee_id !== userId) {
        throw AppError.forbidden('You can only cancel your own bookings');
      }

      if (booking.status === 'cancelled') {
        throw AppError.conflict('Booking is already cancelled');
      }

      if (hasEventPassed(booking.event_date)) {
        throw AppError.badRequest(
          'Cannot cancel a booking for an event that has already passed',
        );
      }

      const cancelledBooking = await bookingRepository.cancel(
        client,
        bookingId,
      );

      await bookingRepository.restoreAvailableSeats(
        client,
        booking.event_id,
        booking.tickets_booked,
      );

      return cancelledBooking;
    });
  },
};
