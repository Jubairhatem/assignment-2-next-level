import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

const BASE_URL =
  process.env.BASE_URL ?? `http://localhost:${process.env.PORT ?? 5000}`;

const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

const organizerEmail = `smoke.organizer.${suffix}@eventhive.test`;
const attendeeEmail = `smoke.attendee.${suffix}@eventhive.test`;
const otherOrganizerEmail = `smoke.other.${suffix}@eventhive.test`;
const password = 'SmokeTest123!';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
    return;
  }

  failures.push(name);
  console.error(`FAIL  ${name}`);
  if (detail !== undefined) {
    console.error('      ', JSON.stringify(detail));
  }
}

interface ApiOptions {
  token?: string;
  rawToken?: boolean;
  body?: unknown;
}

interface ApiResponse {
  status: number;
  body: any;
}

async function api(
  method: string,
  path: string,
  options: ApiOptions = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.token) {
    headers.Authorization = options.rawToken
      ? options.token
      : `Bearer ${options.token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body:
      options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  return { status: response.status, body };
}

function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: `Smoke Event ${suffix}`,
    description: 'End-to-end smoke test event',
    category: 'tech',
    date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    location: 'Neon Test Hub',
    total_seats: 10,
    price: 150.5,
    ...overrides,
  };
}

async function cleanup(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  const needsSsl =
    /\.neon\.tech/i.test(databaseUrl) ||
    /sslmode=require/i.test(databaseUrl);

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await pool.query('DELETE FROM users WHERE email = ANY($1)', [
      [organizerEmail, attendeeEmail, otherOrganizerEmail],
    ]);
  } catch (error) {
    console.error('Cleanup failed:', (error as Error).message);
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  console.log(`Running smoke test against ${BASE_URL}\n`);

  try {
    let response = await api('GET', '/health');
    check(
      'health returns 200',
      response.status === 200 && response.body?.success === true,
      response,
    );

    response = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Smoke Organizer',
        email: organizerEmail,
        password,
        role: 'organizer',
      },
    });
    check(
      'organizer signup 201 without password leak',
      response.status === 201 &&
        response.body?.data?.role === 'organizer' &&
        response.body?.data?.password === undefined,
      response,
    );
    const organizerId = response.body?.data?.id;

    response = await api('POST', '/api/v1/auth/signup', {
      body: { name: 'Smoke Attendee', email: attendeeEmail, password },
    });
    check(
      'attendee signup defaults role to attendee',
      response.status === 201 && response.body?.data?.role === 'attendee',
      response,
    );

    response = await api('POST', '/api/v1/auth/signup', {
      body: { name: 'Duplicate', email: organizerEmail, password },
    });
    check('duplicate email returns 409', response.status === 409, response);

    response = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Other Organizer',
        email: otherOrganizerEmail,
        password,
        role: 'organizer',
      },
    });
    check('second organizer signup 201', response.status === 201, response);

    response = await api('POST', '/api/v1/auth/login', {
      body: { email: organizerEmail, password },
    });
    check(
      'organizer login 200 returns token',
      response.status === 200 && typeof response.body?.data?.token === 'string',
      response,
    );
    const organizerToken = response.body?.data?.token as string;

    response = await api('POST', '/api/v1/auth/login', {
      body: { email: attendeeEmail, password },
    });
    check(
      'attendee login 200 returns token',
      response.status === 200 && typeof response.body?.data?.token === 'string',
      response,
    );
    const attendeeToken = response.body?.data?.token as string;

    response = await api('POST', '/api/v1/auth/login', {
      body: { email: organizerEmail, password: 'wrong-password' },
    });
    check('bad password returns 401', response.status === 401, response);

    response = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventPayload(),
    });
    check(
      'create event 201 initializes seats and price',
      response.status === 201 &&
        response.body?.data?.available_seats === 10 &&
        response.body?.data?.price === '150.50',
      response,
    );
    const eventId = response.body?.data?.id;
    const eventDate = response.body?.data?.date;

    response = await api('POST', '/api/v1/events', {
      token: attendeeToken,
      body: eventPayload({ title: `Forbidden Event ${suffix}` }),
    });
    check('attendee cannot create event (403)', response.status === 403, response);

    response = await api('GET', '/api/v1/bookings');
    check('missing token returns 401', response.status === 401, response);

    response = await api(
      'GET',
      `/api/v1/events?search=${encodeURIComponent('Smoke Event')}`,
    );
    check(
      'event search returns the new event',
      response.status === 200 &&
        Array.isArray(response.body?.data) &&
        response.body.data.some((event: any) => event.id === eventId),
      response,
    );

    response = await api('GET', `/api/v1/events/${eventId}`);
    check(
      'get single event includes organizer',
      response.status === 200 &&
        response.body?.data?.organizer?.id === organizerId &&
        response.body?.data?.organizer?.email === organizerEmail,
      response,
    );
    check('event date is ISO serialized', eventDate === response.body?.data?.date);

    response = await api('GET', '/api/v1/events/abc');
    check('invalid event id returns 400', response.status === 400, response);

    response = await api('POST', '/api/v1/auth/login', {
      body: { email: otherOrganizerEmail, password },
    });
    const otherOrganizerToken = response.body?.data?.token as string;

    response = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: otherOrganizerToken,
      body: { title: 'Hijacked title' },
    });
    check('non-owner organizer update returns 403', response.status === 403, response);

    response = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { total_seats: 12 },
    });
    check(
      'update total seats recalculates available seats',
      response.status === 200 &&
        response.body?.data?.total_seats === 12 &&
        response.body?.data?.available_seats === 12,
      response,
    );

    response = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: {},
    });
    check('empty update body returns 400', response.status === 400, response);

    response = await api('POST', '/api/v1/bookings', {
      token: organizerToken,
      body: { event_id: eventId, tickets_booked: 1 },
    });
    check(
      'organizer cannot book own event (403)',
      response.status === 403,
      response,
    );

    response = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      rawToken: true,
      body: { event_id: eventId, tickets_booked: 2 },
    });
    check(
      'book tickets 201 with raw token and correct total_price',
      response.status === 201 &&
        response.body?.data?.tickets_booked === 2 &&
        response.body?.data?.total_price === '301.00' &&
        response.body?.data?.status === 'confirmed',
      response,
    );
    const bookingId = response.body?.data?.id;

    response = await api('GET', `/api/v1/events/${eventId}`);
    check(
      'available seats decremented after booking',
      response.body?.data?.available_seats === 10,
      response,
    );

    response = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: eventId, tickets_booked: 11 },
    });
    check('insufficient seats returns 400', response.status === 400, response);

    response = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { total_seats: 1 },
    });
    check(
      'total seats below sold tickets returns 400',
      response.status === 400,
      response,
    );

    response = await api('DELETE', `/api/v1/events/${eventId}`, {
      token: organizerToken,
    });
    check(
      'delete event with confirmed booking returns 400',
      response.status === 400,
      response,
    );

    response = await api('GET', '/api/v1/bookings', { token: attendeeToken });
    check(
      'user bookings list includes nested event',
      response.status === 200 &&
        Array.isArray(response.body?.data) &&
        response.body.data.some(
          (booking: any) =>
            booking.id === bookingId && booking.event?.id === eventId,
        ),
      response,
    );

    response = await api('PATCH', `/api/v1/bookings/${bookingId}/cancel`, {
      token: attendeeToken,
    });
    check(
      'cancel booking 200 sets status cancelled',
      response.status === 200 && response.body?.data?.status === 'cancelled',
      response,
    );

    response = await api('PATCH', `/api/v1/bookings/${bookingId}/cancel`, {
      token: attendeeToken,
    });
    check('cancel again returns 409', response.status === 409, response);

    response = await api('GET', `/api/v1/events/${eventId}`);
    check(
      'available seats restored after cancel',
      response.body?.data?.available_seats === 12,
      response,
    );

    response = await api('DELETE', `/api/v1/events/${eventId}`, {
      token: organizerToken,
    });
    check(
      'delete event after cancellation returns 200 with null data',
      response.status === 200 && response.body?.data === null,
      response,
    );

    response = await api('GET', `/api/v1/events/${eventId}`);
    check('deleted event returns 404', response.status === 404, response);

    response = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventPayload({
        title: `Past Smoke Event ${suffix}`,
        date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        total_seats: 5,
        price: 10,
      }),
    });
    check('create past event 201', response.status === 201, response);
    const pastEventId = response.body?.data?.id;

    response = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: pastEventId, tickets_booked: 1 },
    });
    check('booking a past event returns 400', response.status === 400, response);

    response = await api('PATCH', '/api/v1/bookings/999999999/cancel', {
      token: attendeeToken,
    });
    check('cancelling missing booking returns 404', response.status === 404, response);

    response = await api('PATCH', `/api/v1/events/${pastEventId}`, {
      token: attendeeToken,
      body: { title: 'Nope' },
    });
    check('attendee updating event returns 403', response.status === 403, response);
  } finally {
    await cleanup();
  }

  console.log(`\n${passed} passed, ${failures.length} failed`);

  if (failures.length > 0) {
    console.error(`Failed checks: ${failures.join(', ')}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
