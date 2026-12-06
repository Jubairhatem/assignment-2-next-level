import { query } from '../../config/db';

export interface EventRow {
  id: number;
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  available_seats: number;
  price: string;
  organizer_id: number;
  created_at: Date;
  updated_at: Date;
}

export interface EventOrganizer {
  id: number;
  name: string;
  email: string;
}

export interface CreateEventData {
  title: string;
  description: string;
  category: string;
  date: string;
  location: string;
  total_seats: number;
  price: number;
  organizer_id: number;
}

export type UpdateEventData = Partial<{
  title: string;
  description: string;
  category: string;
  date: string;
  location: string;
  total_seats: number;
  available_seats: number;
  price: number | string;
}>;

interface EventWithOrganizerRow extends EventRow {
  organizer_name: string;
  organizer_email: string;
}

const UPDATE_COLUMNS = [
  'title',
  'description',
  'category',
  'date',
  'location',
  'total_seats',
  'available_seats',
  'price',
] as const;

export const eventRepository = {
  async create(data: CreateEventData): Promise<EventRow> {
    const result = await query<EventRow>(
      `INSERT INTO events
         (title, description, category, date, location,
          total_seats, available_seats, price, organizer_id)
       VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
       RETURNING *`,
      [
        data.title,
        data.description,
        data.category,
        data.date,
        data.location,
        data.total_seats,
        data.price,
        data.organizer_id,
      ],
    );
    return result.rows[0];
  },

  async findAll(search?: string): Promise<EventRow[]> {
    if (search) {
      const result = await query<EventRow>(
        `SELECT * FROM events
         WHERE title ILIKE $1 OR description ILIKE $1
         ORDER BY created_at DESC`,
        [`%${search}%`],
      );
      return result.rows;
    }

    const result = await query<EventRow>(
      'SELECT * FROM events ORDER BY created_at DESC',
    );
    return result.rows;
  },

  async findById(id: number): Promise<EventRow | null> {
    const result = await query<EventRow>(
      'SELECT * FROM events WHERE id = $1',
      [id],
    );
    return result.rows[0] ?? null;
  },

  async findByIdWithOrganizer(
    id: number,
  ): Promise<{ event: EventRow; organizer: EventOrganizer } | null> {
    const result = await query<EventWithOrganizerRow>(
      `SELECT e.*, u.name AS organizer_name, u.email AS organizer_email
       FROM events e
       JOIN users u ON u.id = e.organizer_id
       WHERE e.id = $1`,
      [id],
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }

    const { organizer_name, organizer_email, ...event } = row;

    return {
      event,
      organizer: {
        id: event.organizer_id,
        name: organizer_name,
        email: organizer_email,
      },
    };
  },

  async update(id: number, data: UpdateEventData): Promise<EventRow> {
    const setClauses: string[] = [];
    const values: unknown[] = [];

    for (const column of UPDATE_COLUMNS) {
      if (data[column] === undefined) {
        continue;
      }
      values.push(data[column]);
      setClauses.push(`${column} = $${values.length}`);
    }

    setClauses.push('updated_at = now()');
    values.push(id);

    const result = await query<EventRow>(
      `UPDATE events
       SET ${setClauses.join(', ')}
       WHERE id = $${values.length}
       RETURNING *`,
      values,
    );
    return result.rows[0];
  },

  async countConfirmedTickets(eventId: number): Promise<number> {
    const result = await query<{ sold: number }>(
      `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
       FROM bookings
       WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId],
    );
    return result.rows[0].sold;
  },

  async hasConfirmedBookings(eventId: number): Promise<boolean> {
    const result = await query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'
       ) AS exists`,
      [eventId],
    );
    return result.rows[0].exists;
  },

  async delete(id: number): Promise<void> {
    await query('DELETE FROM events WHERE id = $1', [id]);
  },
};
