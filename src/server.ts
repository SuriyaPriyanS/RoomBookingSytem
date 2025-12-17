import express, { Request, Response, NextFunction } from 'express';
import { DatabaseService } from './database.ts';
import { RoomService } from './roomService.ts';
import { BookingService } from './bookingService.ts';
import { ReportService } from './reportService.ts';
import { ValidationError, ConflictError, NotFoundError } from './validators.ts';


const app = express();
app.use(express.json());

const db = new DatabaseService();
const roomService = new RoomService(db);
const bookingService = new BookingService(db);
const reportService = new ReportService(db);

// Error handler
const errorHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err);

  if (err instanceof ValidationError) {
    return res.status(400).json({
      error: 'ValidationError',
      message: err.message
    });
  }

  if (err instanceof ConflictError) {
    return res.status(409).json({
      error: 'ConflictError',
      message: err.message
    });
  }

  if (err instanceof NotFoundError) {
    return res.status(404).json({
      error: 'NotFoundError',
      message: err.message
    });
  }

  if (err.message?.includes('UNIQUE constraint failed')) {
    return res.status(409).json({
      error: 'ConflictError',
      message: 'Room name already exists'
    });
  }

  res.status(500).json({
    error: 'InternalServerError',
    message: 'An unexpected error occurred'
  });
};


app.post('/rooms', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const room = roomService.createRoom(req.body);
    res.status(201).json(room);
  } catch (error) {
    next(error);
  }
});

// 2. List Rooms
app.get('/rooms', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const minCapacity = req.query.minCapacity ? parseInt(req.query.minCapacity as string) : undefined;
    const amenity = req.query.amenity as string | undefined;
    
    const rooms = roomService.listRooms(minCapacity, amenity);
    res.json(rooms);
  } catch (error) {
    next(error);
  }
});


app.post('/bookings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;
    const booking = bookingService.createBooking(req.body, idempotencyKey);
    res.status(201).json(booking);
  } catch (error) {
    next(error);
  }
});


app.get('/bookings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const roomId = req.query.roomId as string | undefined;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
    const offset = req.query.offset ? parseInt(req.query.offset as string) : 0;

    const result = bookingService.listBookings(roomId, from, to, limit, offset);
    res.json(result);
  } catch (error) {
    next(error);
  }
});


app.post('/bookings/:id/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const booking = bookingService.cancelBooking(req.params.id);
    res.json(booking);
  } catch (error) {
    next(error);
  }
});

// 7. Room Utilization Report
app.get('/reports/room-utilization', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const from = req.query.from as string;
    const to = req.query.to as string;

    if (!from || !to) {
      throw new ValidationError('from and to parameters are required');
    }

    const report = reportService.getRoomUtilization(from, to);
    res.json(report);
  } catch (error) {
    next(error);
  }
});

app.use(errorHandler);

const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export { app, db, roomService, bookingService, reportService };