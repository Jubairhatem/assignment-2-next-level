import cors from 'cors';
import express from 'express';
import { authRouter } from './modules/auth/auth.route';
import { eventRouter } from './modules/event/event.route';
import { bookingRouter } from './modules/booking/booking.route';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'EventHive API is running',
    data: { status: 'ok' },
  });
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/events', eventRouter);
app.use('/api/v1/bookings', bookingRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
