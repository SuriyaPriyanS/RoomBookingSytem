import { v4 as uuidv4 } from 'uuid';
import { DatabaseService } from './database.js';
import { Booking, CreateBookingRequest, PaginatedResponse } from './types.js';
import {
  ValidationError,
  ConflictError,
  NotFoundError,
  validateEmail,
  validateBookingTimes,
  validateBusinessHours
} from './validators.js';

export class BookingService {
  constructor(private db: DatabaseService) {}

  createBooking(request: CreateBookingRequest, idempotencyKey?: string): Booking {
    
    if (!request.roomId || !request.title || !request.organizerEmail) {
      throw new ValidationError('Missing required fields');
    }

    if (!validateEmail(request.organizerEmail)) {
      throw new ValidationError('Invalid email format');
    }

    
    if (idempotencyKey) {
      const existing = this.db.getIdempotencyRecord(idempotencyKey, request.organizerEmail);
      if (existing) {
        const booking = this.db.getBookingById(existing.bookingId);
        if (booking) return booking;
      }
    }

    
    const room = this.db.getRoomById(request.roomId);
    if (!room) {
      throw new NotFoundError('Room not found');
    }

    
    const startTime = new Date(request.startTime);
    const endTime = new Date(request.endTime);

    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
      throw new ValidationError('Invalid date format');
    }

    validateBookingTimes(startTime, endTime);
    validateBusinessHours(startTime);
    validateBusinessHours(endTime);

    
    try {
      this.db.beginTransaction();

      const hasConflict = this.db.checkBookingConflict(
        request.roomId,
        request.startTime,
        request.endTime
      );

      if (hasConflict) {
        this.db.rollback();
        throw new ConflictError('Booking overlaps with existing confirmed booking');
      }

      const booking: Booking = {
        id: uuidv4(),
        roomId: request.roomId,
        title: request.title,
        organizerEmail: request.organizerEmail,
        startTime: request.startTime,
        endTime: request.endTime,
        status: 'confirmed',
        createdAt: new Date().toISOString()
      };

      this.db.createBooking(booking);

      
      if (idempotencyKey) {
        this.db.saveIdempotencyRecord({
          key: idempotencyKey,
          organizerEmail: request.organizerEmail,
          bookingId: booking.id,
          createdAt: new Date().toISOString()
        });
      }

      this.db.commit();
      return booking;
    } catch (error) {
      this.db.rollback();
      throw error;
    }
  }

  listBookings(
    roomId?: string,
    from?: string,
    to?: string,
    limit: number = 50,
    offset: number = 0
  ): PaginatedResponse {
    const { items, total } = this.db.listBookings(roomId, from, to, limit, offset);
    return { items, total, limit, offset };
  }

  cancelBooking(id: string): Booking {
    const booking = this.db.getBookingById(id);
    
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.status === 'cancelled') {
      return booking; 
    }

    const startTime = new Date(booking.startTime);
    const now = new Date();
    const hoursDifference = (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (hoursDifference < 1) {
      throw new ValidationError('Booking can only be cancelled up to 1 hour before start time');
    }

    const cancelledAt = now.toISOString();
    this.db.updateBookingStatus(id, 'cancelled', cancelledAt);

    return {
      ...booking,
      status: 'cancelled',
      cancelledAt
    };
  }
}