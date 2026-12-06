import { AppError } from '../../utils/AppError';
import { UpdateEventData, eventRepository } from './event.repository';
import { CreateEventInput, UpdateEventInput } from './event.validation';

export const eventService = {
  async create(input: CreateEventInput, organizerId: number) {
    return eventRepository.create({
      ...input,
      organizer_id: organizerId,
    });
  },

  async getAll(search?: string) {
    return eventRepository.findAll(search);
  },

  async getById(id: number) {
    const found = await eventRepository.findByIdWithOrganizer(id);
    if (!found) {
      throw AppError.notFound('Event not found');
    }

    return { ...found.event, organizer: found.organizer };
  },

  async update(id: number, input: UpdateEventInput, userId: number) {
    const event = await eventRepository.findById(id);
    if (!event) {
      throw AppError.notFound('Event not found');
    }

    if (event.organizer_id !== userId) {
      throw AppError.forbidden('You can only update your own events');
    }

    const updates: UpdateEventData = {};

    if (input.title !== undefined) {
      updates.title = input.title;
    }
    if (input.description !== undefined) {
      updates.description = input.description;
    }
    if (input.category !== undefined) {
      updates.category = input.category;
    }
    if (input.date !== undefined) {
      updates.date = input.date;
    }
    if (input.location !== undefined) {
      updates.location = input.location;
    }
    if (input.price !== undefined) {
      updates.price = input.price;
    }
    if (input.total_seats !== undefined) {
      const sold = await eventRepository.countConfirmedTickets(id);
      const availableSeats = input.total_seats - sold;

      if (availableSeats < 0) {
        throw AppError.badRequest(
          'Total seats cannot be less than the number of tickets already sold',
        );
      }

      updates.total_seats = input.total_seats;
      updates.available_seats = availableSeats;
    }

    return eventRepository.update(id, updates);
  },

  async remove(id: number, userId: number) {
    const event = await eventRepository.findById(id);
    if (!event) {
      throw AppError.notFound('Event not found');
    }

    if (event.organizer_id !== userId) {
      throw AppError.forbidden('You can only delete your own events');
    }

    const hasConfirmedBookings = await eventRepository.hasConfirmedBookings(id);
    if (hasConfirmedBookings) {
      throw AppError.badRequest(
        'Cannot delete an event that has confirmed bookings',
      );
    }

    await eventRepository.delete(id);
    return null;
  },
};
