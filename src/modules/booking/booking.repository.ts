import { PoolClient } from 'pg';
import { pool, query } from '../../config/db';
import { EventRow } from '../event/event.repository';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRow {
  id: number;
  event_id: number;
  attendee_id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  updated_at: Date;
}

export interface BookingWithEventDate extends BookingRow {
  event_date: Date;
}

export interface BookingListRow {
  id: number;
  event_id: number;
  event_title: string;
  event_date: Date;
  event_location: string;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
}

export interface CreateBookingData {
  eventId: number;
  attendeeId: number;
  tickets: number;
  totalPrice: string;
}

export const bookingRepository = {
  async withTransaction<T>(
    work: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failures so the original error is preserved.
      }
      throw error;
    } finally {
      client.release();
    }
  },

  async findEventForUpdate(
    client: PoolClient,
    eventId: number,
  ): Promise<EventRow | null> {
    const result = await client.query<EventRow>(
      'SELECT * FROM events WHERE id = $1 FOR UPDATE',
      [eventId],
    );
    return result.rows[0] ?? null;
  },

  async decrementAvailableSeats(
    client: PoolClient,
    eventId: number,
    tickets: number,
  ): Promise<void> {
    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1,
           updated_at = now()
       WHERE id = $2`,
      [tickets, eventId],
    );
  },

  async insertBooking(
    client: PoolClient,
    data: CreateBookingData,
  ): Promise<BookingRow> {
    const result = await client.query<BookingRow>(
      `INSERT INTO bookings
         (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3, $4, 'confirmed')
       RETURNING *`,
      [data.eventId, data.attendeeId, data.tickets, data.totalPrice],
    );
    return result.rows[0];
  },

  async findByAttendee(attendeeId: number): Promise<BookingListRow[]> {
    const result = await query<BookingListRow>(
      `SELECT
         b.id,
         b.event_id,
         e.title AS event_title,
         e.date AS event_date,
         e.location AS event_location,
         b.tickets_booked,
         b.total_price,
         b.status,
         b.created_at
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.attendee_id = $1
       ORDER BY b.created_at DESC`,
      [attendeeId],
    );
    return result.rows;
  },

  async findByIdForUpdate(
    client: PoolClient,
    bookingId: number,
  ): Promise<BookingWithEventDate | null> {
    const result = await client.query<BookingWithEventDate>(
      `SELECT b.*, e.date AS event_date
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [bookingId],
    );
    return result.rows[0] ?? null;
  },

  async cancel(client: PoolClient, bookingId: number): Promise<BookingRow> {
    const result = await client.query<BookingRow>(
      `UPDATE bookings
       SET status = 'cancelled',
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [bookingId],
    );
    return result.rows[0];
  },

  async restoreAvailableSeats(
    client: PoolClient,
    eventId: number,
    tickets: number,
  ): Promise<void> {
    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1,
           updated_at = now()
       WHERE id = $2`,
      [tickets, eventId],
    );
  },
};
