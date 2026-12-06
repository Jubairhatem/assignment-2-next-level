import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

const BASE_URL =
  process.env.BASE_URL ?? `http://localhost:${process.env.PORT ?? 5000}`;
const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const password = 'ContractAudit123!';

const organizerEmail = `audit.organizer.${suffix}@eventhive.test`;
const attendeeEmail = `audit.attendee.${suffix}@eventhive.test`;
const otherOrganizerEmail = `audit.other.organizer.${suffix}@eventhive.test`;
const otherAttendeeEmail = `audit.other.attendee.${suffix}@eventhive.test`;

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

function keysOf(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return [];
  }
  return Object.keys(value as Record<string, unknown>).sort();
}

function expectExactKeys(
  name: string,
  value: unknown,
  expected: string[],
  detail?: unknown,
): void {
  const actual = keysOf(value);
  const wanted = [...expected].sort();
  const same =
    actual.length === wanted.length &&
    actual.every((key, index) => key === wanted[index]);
  check(name, same, detail ?? { expected: wanted, actual });
}

const MONEY = /^\d+\.\d{2}$/;

interface ApiOptions {
  token?: string;
  rawToken?: boolean;
  body?: unknown;
  rawBody?: string;
}

interface ApiResult {
  status: number;
  body: any;
  text: string;
}

async function api(
  method: string,
  path: string,
  options: ApiOptions = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = {};

  if (options.body !== undefined || options.rawBody !== undefined) {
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
      options.rawBody !== undefined
        ? options.rawBody
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
  });

  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  return { status: response.status, body, text };
}

function expectSuccess(
  label: string,
  result: ApiResult,
  status: number,
  message?: string,
): void {
  check(`${label}: status ${status}`, result.status === status, {
    status: result.status,
    body: result.body,
  });
  expectExactKeys(`${label}: envelope`, result.body, [
    'data',
    'message',
    'success',
  ]);
  check(`${label}: success=true`, result.body?.success === true);
  if (message !== undefined) {
    check(`${label}: message`, result.body?.message === message, {
      actual: result.body?.message,
      expected: message,
    });
  }
}

function expectError(
  label: string,
  result: ApiResult,
  status: number,
  message?: string,
  withErrors = false,
): void {
  check(`${label}: status ${status}`, result.status === status, {
    status: result.status,
    body: result.body,
  });
  expectExactKeys(
    `${label}: envelope`,
    result.body,
    withErrors
      ? ['errors', 'message', 'success']
      : ['message', 'success'],
  );
  check(`${label}: success=false`, result.body?.success === false);
  if (message !== undefined) {
    check(`${label}: message`, result.body?.message === message, {
      actual: result.body?.message,
      expected: message,
    });
  }
}

function expectValidation(
  label: string,
  result: ApiResult,
  fields: string[],
): void {
  expectError(label, result, 400, 'Validation Error', true);
  const errors = Array.isArray(result.body?.errors) ? result.body.errors : [];
  const actualFields = errors.map((item: any) => item?.field);
  for (const field of fields) {
    check(`${label}: field ${field}`, actualFields.includes(field), actualFields);
  }
  for (const item of errors) {
    expectExactKeys(`${label}: error item`, item, ['field', 'message']);
  }
}

function expectTimestamp(label: string, value: unknown): void {
  check(
    `${label}: ISO timestamp`,
    typeof value === 'string' && !Number.isNaN(Date.parse(value)),
    value,
  );
}

const EVENT_KEYS = [
  'available_seats',
  'category',
  'created_at',
  'date',
  'description',
  'id',
  'location',
  'organizer_id',
  'price',
  'title',
  'total_seats',
  'updated_at',
];

const BOOKING_KEYS = [
  'attendee_id',
  'created_at',
  'event_id',
  'id',
  'status',
  'tickets_booked',
  'total_price',
  'updated_at',
];

function futureDate(days = 7): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function eventBody(overrides: Record<string, unknown> = {}) {
  return {
    title: `Audit Event ${suffix}`,
    description: `Audit description token-${suffix}`,
    category: 'tech',
    date: futureDate(),
    location: 'Audit Hall',
    total_seats: 6,
    price: 1500,
    ...overrides,
  };
}

async function cleanup(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  const needsSsl =
    /\.neon\.tech/i.test(databaseUrl) || /sslmode=require/i.test(databaseUrl);

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await pool.query('DELETE FROM users WHERE email = ANY($1)', [
      [
        organizerEmail,
        attendeeEmail,
        otherOrganizerEmail,
        otherAttendeeEmail,
      ],
    ]);
  } catch (error) {
    console.error('Cleanup failed:', (error as Error).message);
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  console.log(`Contract audit against ${BASE_URL}\n`);

  try {
    // ---------- Auth ----------
    let result = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Audit Organizer',
        email: organizerEmail,
        password,
        role: 'organizer',
      },
    });
    expectSuccess('signup organizer', result, 201, 'User registered successfully');
    expectExactKeys('signup organizer: data', result.body?.data, [
      'created_at',
      'email',
      'id',
      'name',
      'role',
      'updated_at',
    ]);
    check('signup organizer: role', result.body?.data?.role === 'organizer');
    check('signup organizer: email', result.body?.data?.email === organizerEmail);
    check('signup organizer: no password', result.body?.data?.password === undefined);
    expectTimestamp('signup organizer: created_at', result.body?.data?.created_at);
    expectTimestamp('signup organizer: updated_at', result.body?.data?.updated_at);
    const organizerId = result.body?.data?.id;

    result = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Audit Attendee',
        email: attendeeEmail,
        password,
      },
    });
    expectSuccess('signup attendee', result, 201, 'User registered successfully');
    check('signup attendee: default role', result.body?.data?.role === 'attendee');
    const attendeeId = result.body?.data?.id;

    result = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Audit Other Organizer',
        email: otherOrganizerEmail,
        password,
        role: 'organizer',
      },
    });
    expectSuccess('signup second organizer', result, 201);
    const otherOrganizerId = result.body?.data?.id;

    result = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Audit Other Attendee',
        email: otherAttendeeEmail,
        password,
      },
    });
    expectSuccess('signup second attendee', result, 201);
    const otherAttendeeId = result.body?.data?.id;

    result = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Audit Duplicate',
        email: organizerEmail,
        password,
      },
    });
    expectError('signup duplicate email', result, 409);

    result = await api('POST', '/api/v1/auth/signup', {
      body: { email: 'not-an-email' },
    });
    expectValidation('signup invalid body', result, [
      'name',
      'email',
      'password',
    ]);

    result = await api('POST', '/api/v1/auth/signup', {
      body: {
        name: 'Audit Bad Role',
        email: `audit.bad.role.${suffix}@eventhive.test`,
        password,
        role: 'admin',
      },
    });
    expectValidation('signup invalid role', result, ['role']);

    result = await api('POST', '/api/v1/auth/login', {
      body: { email: organizerEmail, password },
    });
    expectSuccess('login organizer', result, 200, 'Login successful');
    expectExactKeys('login organizer: data', result.body?.data, [
      'token',
      'user',
    ]);
    expectExactKeys('login organizer: user', result.body?.data?.user, [
      'email',
      'id',
      'name',
      'role',
    ]);
    check(
      'login organizer: token',
      typeof result.body?.data?.token === 'string' &&
        result.body.data.token.split('.').length === 3,
    );
    const organizerToken = result.body?.data?.token as string;

    result = await api('POST', '/api/v1/auth/login', {
      body: { email: attendeeEmail, password },
    });
    expectSuccess('login attendee', result, 200, 'Login successful');
    const attendeeToken = result.body?.data?.token as string;

    result = await api('POST', '/api/v1/auth/login', {
      body: { email: otherOrganizerEmail, password },
    });
    expectSuccess('login other organizer', result, 200, 'Login successful');
    const otherOrganizerToken = result.body?.data?.token as string;

    result = await api('POST', '/api/v1/auth/login', {
      body: { email: otherAttendeeEmail, password },
    });
    expectSuccess('login other attendee', result, 200, 'Login successful');
    const otherAttendeeToken = result.body?.data?.token as string;

    result = await api('POST', '/api/v1/auth/login', {
      body: { email: organizerEmail, password: 'wrong-password' },
    });
    expectError(
      'login wrong password',
      result,
      401,
      'Invalid email or password',
    );

    result = await api('POST', '/api/v1/auth/login', {
      body: { email: `missing.${suffix}@eventhive.test`, password },
    });
    expectError(
      'login missing email',
      result,
      401,
      'Invalid email or password',
    );

    // ---------- Events ----------
    result = await api('POST', '/api/v1/events', {
      body: eventBody(),
    });
    expectError('create event without token', result, 401);

    result = await api('POST', '/api/v1/events', {
      token: 'invalid.token.value',
      body: eventBody(),
    });
    expectError('create event invalid token', result, 401);

    result = await api('POST', '/api/v1/events', {
      token: attendeeToken,
      body: eventBody(),
    });
    expectError('create event as attendee', result, 403);

    result = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventBody(),
    });
    expectSuccess('create event', result, 201, 'Event created successfully');
    expectExactKeys('create event: data', result.body?.data, EVENT_KEYS);
    check('create event: total_seats', result.body?.data?.total_seats === 6);
    check('create event: available_seats', result.body?.data?.available_seats === 6);
    check(
      'create event: price string',
      result.body?.data?.price === '1500.00',
      result.body?.data?.price,
    );
    check('create event: organizer_id', result.body?.data?.organizer_id === organizerId);
    expectTimestamp('create event: created_at', result.body?.data?.created_at);
    expectTimestamp('create event: updated_at', result.body?.data?.updated_at);
    const eventId = result.body?.data?.id;

    await new Promise((resolve) => setTimeout(resolve, 15));

    result = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventBody({
        title: `Audit Alpha ${suffix}`,
        description: `Description token-${suffix}`,
        total_seats: 5,
        price: 0,
      }),
    });
    expectSuccess('create second event', result, 201);
    const secondEventId = result.body?.data?.id;

    result = await api('GET', '/api/v1/events');
    expectSuccess('get all events', result, 200, 'Events retrieved successfully');
    check('get all events: array', Array.isArray(result.body?.data));
    if (Array.isArray(result.body?.data)) {
      for (const event of result.body.data) {
        expectExactKeys('get all events: item', event, EVENT_KEYS);
        break;
      }
      const firstIndex = result.body.data.findIndex(
        (event: any) => event.id === eventId,
      );
      const secondIndex = result.body.data.findIndex(
        (event: any) => event.id === secondEventId,
      );
      check(
        'get all events: newest first',
        secondIndex !== -1 && firstIndex !== -1 && secondIndex < firstIndex,
        { firstIndex, secondIndex },
      );
    }

    result = await api('GET', `/api/v1/events?search=${encodeURIComponent('ALPHA')}`);
    expectSuccess('search events by title', result, 200, 'Events retrieved successfully');
    check(
      'search events by title: finds event',
      Array.isArray(result.body?.data) &&
        result.body.data.some((event: any) => event.id === secondEventId),
    );

    result = await api(
      'GET',
      `/api/v1/events?search=${encodeURIComponent(`token-${suffix}`)}`,
    );
    expectSuccess('search events by description', result, 200);
    check(
      'search events by description: finds event',
      Array.isArray(result.body?.data) &&
        result.body.data.some((event: any) => event.id === secondEventId),
    );

    result = await api('GET', `/api/v1/events/${eventId}`);
    expectSuccess('get single event', result, 200, 'Event retrieved successfully');
    expectExactKeys('get single event: data', result.body?.data, [
      ...EVENT_KEYS,
      'organizer',
    ]);
    expectExactKeys('get single event: organizer', result.body?.data?.organizer, [
      'email',
      'id',
      'name',
    ]);
    check(
      'get single event: organizer id',
      result.body?.data?.organizer?.id === organizerId,
    );
    check(
      'get single event: organizer email',
      result.body?.data?.organizer?.email === organizerEmail,
    );

    result = await api('GET', '/api/v1/events/abc');
    expectValidation('get event invalid id', result, ['id']);

    result = await api('GET', '/api/v1/events/999999999');
    expectError('get missing event', result, 404);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: attendeeToken,
      body: { title: 'Nope' },
    });
    expectError('update event as attendee', result, 403);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: otherOrganizerToken,
      body: { title: 'Hijack' },
    });
    expectError('update event as non-owner', result, 403);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { title: 'Audit Updated' },
    });
    expectSuccess('update event title', result, 200, 'Event updated successfully');
    expectExactKeys('update event title: data', result.body?.data, EVENT_KEYS);
    check('update event title: value', result.body?.data?.title === 'Audit Updated');
    check(
      'update event title: seats unchanged',
      result.body?.data?.available_seats === 6,
    );

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { total_seats: 4 },
    });
    expectSuccess('update event total_seats', result, 200);
    check(
      'update event total_seats: recalculated',
      result.body?.data?.total_seats === 4 &&
        result.body?.data?.available_seats === 4,
    );

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: {},
    });
    expectValidation('update event empty body', result, ['body']);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { unknown_field: 'x' },
    });
    expectValidation('update event unknown field', result, ['body']);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { total_seats: 0 },
    });
    expectValidation('update event zero seats', result, ['total_seats']);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { price: -1 },
    });
    expectValidation('update event negative price', result, ['price']);

    result = await api('PATCH', '/api/v1/events/999999999', {
      token: organizerToken,
      body: { title: 'Missing' },
    });
    expectError('update missing event', result, 404);

    // ---------- Bookings ----------
    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: eventId, tickets_booked: 0 },
    });
    expectValidation('book zero tickets', result, ['tickets_booked']);

    result = await api('POST', '/api/v1/bookings', {
      token: organizerToken,
      body: { event_id: eventId, tickets_booked: 1 },
    });
    expectError('book own event', result, 403);

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: 999999999, tickets_booked: 1 },
    });
    expectError('book missing event', result, 404);

    result = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventBody({
        title: `Audit Past ${suffix}`,
        date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        total_seats: 3,
        price: 10,
      }),
    });
    expectSuccess('create past event', result, 201);
    const pastEventId = result.body?.data?.id;

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: pastEventId, tickets_booked: 1 },
    });
    expectError('book past event', result, 400);

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      rawToken: true,
      body: { event_id: eventId, tickets_booked: 2 },
    });
    expectSuccess('book tickets with raw token', result, 201, 'Tickets booked successfully');
    expectExactKeys('book tickets: data', result.body?.data, BOOKING_KEYS);
    check('book tickets: event_id', result.body?.data?.event_id === eventId);
    check('book tickets: attendee_id', result.body?.data?.attendee_id === attendeeId);
    check('book tickets: tickets', result.body?.data?.tickets_booked === 2);
    check(
      'book tickets: total_price',
      result.body?.data?.total_price === '3000.00',
      result.body?.data?.total_price,
    );
    check('book tickets: status', result.body?.data?.status === 'confirmed');
    expectTimestamp('book tickets: created_at', result.body?.data?.created_at);
    expectTimestamp('book tickets: updated_at', result.body?.data?.updated_at);
    const firstBookingId = result.body?.data?.id;

    result = await api('GET', `/api/v1/events/${eventId}`);
    check(
      'seats decremented after booking',
      result.body?.data?.available_seats === 2,
      result.body?.data?.available_seats,
    );

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: eventId, tickets_booked: 3 },
    });
    expectError('book insufficient seats', result, 400);

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { total_seats: 5 },
    });
    expectSuccess('grow event after sales', result, 200);
    check(
      'grow event: available = total - sold',
      result.body?.data?.total_seats === 5 &&
        result.body?.data?.available_seats === 3,
    );

    result = await api('PATCH', `/api/v1/events/${eventId}`, {
      token: organizerToken,
      body: { total_seats: 1 },
    });
    expectError('shrink below sold tickets', result, 400);

    result = await api('GET', '/api/v1/bookings', {
      token: attendeeToken,
    });
    expectSuccess('get my bookings', result, 200, 'Bookings retrieved successfully');
    check('get my bookings: array', Array.isArray(result.body?.data));
    let listed = Array.isArray(result.body?.data)
      ? result.body.data.find((booking: any) => booking.id === firstBookingId)
      : undefined;
    check('get my bookings: booking present', listed !== undefined);
    if (listed) {
      expectExactKeys('get my bookings: item', listed, [
        'created_at',
        'event',
        'id',
        'status',
        'tickets_booked',
        'total_price',
      ]);
      expectExactKeys('get my bookings: event', listed.event, [
        'date',
        'id',
        'location',
        'title',
      ]);
      check('get my bookings: total_price', listed.total_price === '3000.00');
    }

    result = await api('GET', '/api/v1/bookings', {
      token: otherAttendeeToken,
    });
    expectSuccess('get empty bookings', result, 200);
    check(
      'get empty bookings: []',
      Array.isArray(result.body?.data) && result.body.data.length === 0,
    );

    result = await api('PATCH', `/api/v1/bookings/${firstBookingId}/cancel`, {
      token: otherAttendeeToken,
    });
    expectError('cancel another user booking', result, 403);

    result = await api('PATCH', `/api/v1/bookings/${firstBookingId}/cancel`, {
      token: attendeeToken,
    });
    expectSuccess('cancel booking', result, 200, 'Booking cancelled successfully');
    expectExactKeys('cancel booking: data', result.body?.data, BOOKING_KEYS);
    check('cancel booking: status', result.body?.data?.status === 'cancelled');
    expectTimestamp('cancel booking: updated_at', result.body?.data?.updated_at);

    result = await api('PATCH', `/api/v1/bookings/${firstBookingId}/cancel`, {
      token: attendeeToken,
    });
    expectError('cancel already cancelled', result, 409);

    result = await api('PATCH', '/api/v1/bookings/999999999/cancel', {
      token: attendeeToken,
    });
    expectError('cancel missing booking', result, 404);

    result = await api('PATCH', '/api/v1/bookings/abc/cancel', {
      token: attendeeToken,
    });
    expectValidation('cancel invalid booking id', result, ['id']);

    result = await api('GET', `/api/v1/events/${eventId}`);
    check(
      'seats restored after cancel',
      result.body?.data?.available_seats === 5,
      result.body?.data?.available_seats,
    );

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: eventId, tickets_booked: 1 },
    });
    expectSuccess('book again', result, 201);
    const secondBookingId = result.body?.data?.id;

    result = await api('DELETE', `/api/v1/events/${eventId}`, {
      token: organizerToken,
    });
    expectError('delete event with confirmed booking', result, 400);

    result = await api('GET', '/api/v1/bookings', { token: attendeeToken });
    const secondIndex = result.body?.data?.findIndex(
      (booking: any) => booking.id === secondBookingId,
    );
    const firstIndex = result.body?.data?.findIndex(
      (booking: any) => booking.id === firstBookingId,
    );
    check(
      'bookings newest first',
      secondIndex !== -1 &&
        firstIndex !== -1 &&
        secondIndex !== undefined &&
        firstIndex !== undefined &&
        secondIndex < firstIndex,
      { firstIndex, secondIndex },
    );

    result = await api('PATCH', `/api/v1/bookings/${secondBookingId}/cancel`, {
      token: attendeeToken,
    });
    expectSuccess('cancel second booking', result, 200);

    result = await api('DELETE', `/api/v1/events/${eventId}`, {
      token: organizerToken,
    });
    expectSuccess('delete event', result, 200, 'Event deleted successfully');
    check('delete event: data null', result.body?.data === null);

    result = await api('GET', `/api/v1/events/${eventId}`);
    expectError('get deleted event', result, 404);

    result = await api('DELETE', '/api/v1/events/999999999', {
      token: organizerToken,
    });
    expectError('delete missing event', result, 404);

    result = await api('DELETE', `/api/v1/events/${secondEventId}`, {
      token: otherOrganizerToken,
    });
    expectError('delete event as non-owner', result, 403);

    // ---------- Cancellation after event date passes ----------
    result = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventBody({
        title: `Audit Time Travel ${suffix}`,
        total_seats: 2,
        price: 10,
      }),
    });
    expectSuccess('create time-travel event', result, 201);
    const timeTravelEventId = result.body?.data?.id;

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: timeTravelEventId, tickets_booked: 1 },
    });
    expectSuccess('book time-travel event', result, 201);
    const timeTravelBookingId = result.body?.data?.id;

    result = await api('PATCH', `/api/v1/events/${timeTravelEventId}`, {
      token: organizerToken,
      body: { date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() },
    });
    expectSuccess('move event to past', result, 200);

    result = await api('PATCH', `/api/v1/bookings/${timeTravelBookingId}/cancel`, {
      token: attendeeToken,
    });
    expectError('cancel after event passed', result, 400);

    // ---------- Price changes affect only future bookings ----------
    result = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventBody({
        title: `Audit Pricing ${suffix}`,
        total_seats: 3,
        price: 10,
      }),
    });
    expectSuccess('create pricing event', result, 201);
    const pricingEventId = result.body?.data?.id;

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: pricingEventId, tickets_booked: 1 },
    });
    expectSuccess('book at old price', result, 201);
    const oldPriceBookingId = result.body?.data?.id;
    check(
      'book at old price: total',
      result.body?.data?.total_price === '10.00',
      result.body?.data?.total_price,
    );

    result = await api('PATCH', `/api/v1/events/${pricingEventId}`, {
      token: organizerToken,
      body: { price: 12.5 },
    });
    expectSuccess('update price', result, 200);
    check('update price: two decimals', result.body?.data?.price === '12.50');

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: pricingEventId, tickets_booked: 1 },
    });
    expectSuccess('book at new price', result, 201);
    const newPriceBookingId = result.body?.data?.id;
    check(
      'book at new price: total',
      result.body?.data?.total_price === '12.50',
      result.body?.data?.total_price,
    );

    result = await api('GET', '/api/v1/bookings', { token: attendeeToken });
    const oldPriceBooking = result.body?.data?.find(
      (booking: any) => booking.id === oldPriceBookingId,
    );
    check(
      'old booking keeps old total',
      oldPriceBooking?.total_price === '10.00',
      oldPriceBooking?.total_price,
    );

    for (const bookingId of [oldPriceBookingId, newPriceBookingId]) {
      result = await api('PATCH', `/api/v1/bookings/${bookingId}/cancel`, {
        token: attendeeToken,
      });
      expectSuccess(`cancel pricing booking ${bookingId}`, result, 200);
    }

    result = await api('DELETE', `/api/v1/events/${pricingEventId}`, {
      token: organizerToken,
    });
    expectSuccess('delete pricing event', result, 200);

    // ---------- Zero-price event ----------
    result = await api('POST', '/api/v1/events', {
      token: organizerToken,
      body: eventBody({
        title: `Audit Free ${suffix}`,
        total_seats: 2,
        price: 0,
      }),
    });
    expectSuccess('create free event', result, 201);
    const freeEventId = result.body?.data?.id;
    check('create free event: price', result.body?.data?.price === '0.00');

    result = await api('POST', '/api/v1/bookings', {
      token: attendeeToken,
      body: { event_id: freeEventId, tickets_booked: 1 },
    });
    expectSuccess('book free event', result, 201);
    check(
      'book free event: total',
      result.body?.data?.total_price === '0.00',
      result.body?.data?.total_price,
    );
    const freeBookingId = result.body?.data?.id;

    result = await api('PATCH', `/api/v1/bookings/${freeBookingId}/cancel`, {
      token: attendeeToken,
    });
    expectSuccess('cancel free booking', result, 200);

    result = await api('DELETE', `/api/v1/events/${freeEventId}`, {
      token: organizerToken,
    });
    expectSuccess('delete free event', result, 200);

    // ---------- Transport / error envelope ----------
    result = await api('POST', '/api/v1/auth/signup', { rawBody: '{' });
    expectValidation('malformed JSON', result, ['body']);

    result = await api('GET', '/api/v1/unknown');
    expectError('unknown route', result, 404);
  } finally {
    await cleanup();
  }

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length > 0) {
    console.error(`Failed checks:\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
