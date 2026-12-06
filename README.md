# EventHive API

EventHive is a modular, production-ready backend for a community event and ticket booking platform. It supports role-based event organization, public event discovery, seat-count inventory, and transactional ticket booking/cancellation.

> **Live API:** https://eventhive-api-production.up.railway.app
> **Database:** Neon Postgres (pooled connection)
>
> **Interview video:** _add your Google Drive / YouTube link here_

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Runtime | Node.js 22.x / 24.x |
| Language | TypeScript (strict mode) |
| Framework | Express.js 5.x |
| Database | PostgreSQL via native `pg` (`Pool`) |
| Auth | `jsonwebtoken` (JWT) + `bcrypt` |
| Validation | Custom validation middleware/schemas (no external validator required) |
| Architecture | Feature-based layered: `route → controller → service → repository` |

No ORMs are used. Every query is parameterized (`$1, $2, ...`) to prevent SQL injection.

---

## Project Structure

```text
src/
├── app.ts                      # Express app, middleware, route mounting
├── server.ts                   # HTTP server bootstrap + graceful shutdown
├── config/
│   ├── db.ts                   # pg Pool + query helper
│   └── env.ts                  # Environment variable loading/validation
├── middleware/
│   ├── auth.middleware.ts      # JWT verification (Bearer or raw token)
│   ├── role.middleware.ts      # Role-based access control
│   └── error.middleware.ts     # 404 + centralized error handling
├── utils/
│   ├── AppError.ts             # Custom operational error class
│   ├── asyncHandler.ts         # Async controller error forwarding
│   ├── sendResponse.ts         # Standard success response helper
│   └── validation.ts           # Manual validation helpers
├── types/
│   ├── roles.ts                # Role / AuthUser types
│   └── express.d.ts            # `req.user` type augmentation
└── modules/
    ├── auth/                   # signup, login
    ├── event/                  # CRUD + search
    └── booking/                # book, list, cancel
sql/schema.sql                  # Database schema + constraints + indexes
scripts/migrate.ts              # Applies schema.sql
```

---

## Getting Started

### 1. Prerequisites

- Node.js 22 or 24
- PostgreSQL database (local, NeonDB, Supabase, or Aiven)

### 2. Install

```bash
npm install
```

### 3. Configure environment

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

| Variable | Description |
| :--- | :--- |
| `PORT` | HTTP port (default `5000`) |
| `NODE_ENV` | `development` or `production` |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign/verify JWTs |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d` |

### 4. Create the database schema

```bash
npm run db:migrate
```

### 5. Run

```bash
npm run dev       # development (tsx watch)
npm run build     # compile to dist/
npm start         # run compiled build
```

Health check: `GET /health`.

---

## API Conventions

- **Base URL:** `/api/v1`
- **Auth header:** both formats are accepted:
  - `Authorization: Bearer <JWT_TOKEN>`
  - `Authorization: <JWT_TOKEN>`
- **JWT payload:** `{ "id": <user id>, "role": "attendee" | "organizer" }`

### Success response

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

### Error response

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [{ "field": "tickets_booked", "message": "Must be at least 1" }]
}
```

`errors` is optional for business-rule failures.

---

## Endpoints

### Auth

#### 1. User Registration

`POST /api/v1/auth/signup` · Public

```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```

`role` is optional and defaults to `attendee`.

**201 Created**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "role": "organizer",
    "created_at": "2026-11-15T09:00:00.000Z",
    "updated_at": "2026-11-15T09:00:00.000Z"
  }
}
```

Errors: `400` validation failure · `409` email already registered.

#### 2. User Login

`POST /api/v1/auth/login` · Public

```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```

**200 OK**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer"
    }
  }
}
```

Errors: `400` validation failure · `401` invalid email or password.

---

### Events

#### 3. Create Event

`POST /api/v1/events` · Protected · `organizer` only

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```

`organizer_id` is taken from the JWT, never from the body. `available_seats` starts equal to `total_seats`.

**201 Created** — returns the created event including `available_seats` and `organizer_id`.

Errors: `400` validation failure · `401` missing/invalid token · `403` not an organizer.

#### 4. Get All Events (optional search)

`GET /api/v1/events` · Public

`GET /api/v1/events?search=TypeScript` — case-insensitive partial match on `title` or `description`. Results are ordered by `created_at` descending. Empty results return `data: []`.

**200 OK** — array of events.

#### 5. Get Single Event

`GET /api/v1/events/:id` · Public

**200 OK** — event with a nested `organizer` object:

```json
{
  "success": true,
  "message": "Event retrieved successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "organizer": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com"
    },
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z"
  }
}
```

Errors: `400` invalid id · `404` event not found.

#### 6. Update Event

`PATCH /api/v1/events/:id` · Protected · owning `organizer`

Updatable fields: `title`, `description`, `category`, `date`, `location`, `total_seats`, `price` (at least one required).

```json
{
  "title": "TypeScript Masterclass",
  "total_seats": 60
}
```

**Seat rule:** when `total_seats` changes, `available_seats = new_total_seats - confirmed_tickets_sold`. A result below zero is rejected with `400`.

**200 OK** — updated event.

Errors: `400` validation/empty body/seats below sold · `401` · `403` not the owner · `404` not found.

#### 7. Delete Event

`DELETE /api/v1/events/:id` · Protected · owning `organizer`

Deletion is blocked (`400`) while the event has `confirmed` bookings. Otherwise the event is deleted and any `cancelled` bookings are removed by cascade.

**200 OK**

```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```

Errors: `400` confirmed bookings exist · `401` · `403` not the owner · `404` not found.

---

### Bookings

#### 8. Book Event Tickets

`POST /api/v1/bookings` · Protected · any authenticated user

```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```

Business rules (in order): event must exist (`404`), organizers cannot book their own event (`403`), event must not have passed (`400`), enough seats must be available (`400`). `total_price = event.price × tickets_booked`.

**201 Created**

```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "confirmed",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T11:15:00.000Z"
  }
}
```

Seat decrement and booking insert happen inside a single transaction with row locking to prevent overbooking.

#### 9. Get User Bookings

`GET /api/v1/bookings` · Protected · any authenticated user

Returns only the authenticated user's bookings, newest first, each with a nested event summary.

**200 OK**

```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "TypeScript Masterclass",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub"
      },
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z"
    }
  ]
}
```

#### 10. Cancel Booking

`PATCH /api/v1/bookings/:id/cancel` · Protected · booking owner

Business rules (in order): booking must exist (`404`), caller must own it (`403`), it must not already be cancelled (`409`), and the event must not have passed (`400`). The booking status becomes `cancelled` and seats are returned to the event.

**200 OK** — the updated booking.

---

## Status Codes

| Code | Meaning |
| :--- | :--- |
| `200` | Successful GET / PATCH / DELETE |
| `201` | Successful POST creating a resource |
| `400` | Validation failure, sold out, past event, invalid seat change, blocked deletion |
| `401` | Missing / malformed / expired / invalid token |
| `403` | Wrong role, organizer booking own event, not the resource owner |
| `404` | Event / booking / user not found |
| `409` | Duplicate email or conflicting state (already cancelled) |
| `500` | Unexpected server/database failure (no stack traces leaked) |

---

## Neon Database Setup

The project is linked to Neon through `neon.ts` (Neon infrastructure-as-code) and uses the standard `pg` driver because this API is a long-running Node/Express server.

```bash
neon login          # one-time browser sign-in
neon deploy         # apply neon.ts and pull Neon env vars into .env
npm run db:migrate  # create tables, indexes and triggers
```

`neon deploy` writes these variables into `.env`:

| Variable | Use |
| :--- | :--- |
| `DATABASE_URL` | Pooled connection used by the running API |
| `DATABASE_URL_UNPOOLED` | Direct connection used by migrations (`db:migrate` prefers it) |
| `NEON_BRANCH`, `NEON_BRANCH_ID` | Linked branch metadata |

SSL is enabled automatically for `*.neon.tech` hosts and any `sslmode=require` URL.

Run the full end-to-end check against a running server:

```bash
npm run test:smoke
# or against a deployment:
BASE_URL=https://your-api.example.com npm run test:smoke
```

For strict specification verification (exact status codes, messages, response key sets,
header formats, ordering and business-rule precedence):

```bash
BASE_URL=https://eventhive-api-production.up.railway.app npm run test:contract
```

---

## Deployment

Deployed on **Railway** with a **Neon** Postgres database:

| Environment | URL |
| :--- | :--- |
| Production API | https://eventhive-api-production.up.railway.app |
| Health check | https://eventhive-api-production.up.railway.app/health |

Railway builds with Railpack (`npm install` → `npm run build`) and starts with `npm start`. The service runs with these variables:

| Variable | Value |
| :--- | :--- |
| `DATABASE_URL` | Neon pooled connection string |
| `JWT_SECRET` | Production signing secret |
| `JWT_EXPIRES_IN` | Token lifetime |
| `PORT` | `8080` (Railway routes the domain to this port) |
| `NODE_ENV` | `production` |

To deploy a new revision or reproduce the setup:

```bash
railway login
railway link                # select the eventhive-api project
railway variable set ...    # only needed on a fresh service
railway up --ci -m "release summary"
```

Run migrations once against the production database, then verify:

```bash
npm run db:migrate
BASE_URL=https://eventhive-api-production.up.railway.app npm run test:smoke
```

The smoke suite covers all 10 endpoints plus auth, role, ownership, validation, seat-integrity and conflict cases (34 checks). The contract audit adds 328 assertions against the literal spec: endpoint paths, methods, status codes, exact messages, response key sets, both `Authorization` header forms, ordering, and error-envelope shapes.

---

## Postman

Import [`postman/EventHive.postman_collection.json`](postman/EventHive.postman_collection.json) into Postman, then use **Run collection** (Collection Runner) to execute the folders in order.

- `baseUrl` is preset to the live Railway API.
- Signup pre-request scripts generate unique emails on every run.
- Login tests save `organizerToken` and `attendeeToken` automatically.
- Create Event saves `eventId`; Create Booking saves `bookingId`.
- Cancel the booking before deleting the event, otherwise delete correctly returns `400`.

Run it from the CLI without opening the app:

```bash
postman collection run postman/EventHive.postman_collection.json
```

The collection contains 17 requests and 27 assertions covering the happy path plus `401` and `403` cases.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start in watch mode with `tsx` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server |
| `npm run typecheck` | Type-check without emitting |
| `npm run db:migrate` | Apply `sql/schema.sql` |
| `npm run test:smoke` | End-to-end test of all endpoints against a running API |
| `npm run test:contract` | Strict spec contract audit (status, messages, key sets, headers) |

# assignment-2-next-level
