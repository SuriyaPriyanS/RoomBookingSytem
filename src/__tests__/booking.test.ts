import request from 'supertest';
import { app, db } from '../server.js';

describe('Booking API', () => {
  beforeAll(() => {
    
    db.db.exec('DELETE FROM bookings');
    db.db.exec('DELETE FROM rooms');
    db.db.exec('DELETE FROM idempotency_keys');
  });

  afterAll(() => {
    
    db.close();
  });

  describe('POST /bookings', () => {
    beforeAll(() => {
      
      db.createRoom({
        id: 'room-booking-1',
        name: 'Booking Test Room',
        capacity: 10,
        floor: 1,
        amenities: ['projector']
      });
    });

    it('should create a booking successfully', async () => {
      const bookingData = {
        roomId: 'room-booking-1',
        title: 'Team Meeting',
        organizerEmail: 'organizer@example.com',
        startTime: '2024-01-01T10:00:00Z',
        endTime: '2024-01-01T11:00:00Z'
      };

      const response = await request(app)
        .post('/bookings')
        .send(bookingData)
        .expect(201);

      expect(response.body).toMatchObject({
        ...bookingData,
        status: 'confirmed'
      });
      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('createdAt');
    });

    it('should return 404 for non-existent room', async () => {
      const bookingData = {
        roomId: 'non-existent-room',
        title: 'Test Booking',
        organizerEmail: 'test@example.com',
        startTime: '2024-01-01T12:00:00Z',
        endTime: '2024-01-01T13:00:00Z'
      };

      const response = await request(app)
        .post('/bookings')
        .send(bookingData)
        .expect(404);

      expect(response.body.error).toBe('NotFoundError');
      expect(response.body.message).toBe('Room not found');
    });

    it('should handle idempotency for duplicate requests', async () => {
      const idempotencyKey = 'test-key-123';
      const bookingData = {
        roomId: 'room-booking-1',
        title: 'Idempotent Meeting',
        organizerEmail: 'idempotent@example.com',
        startTime: '2024-01-02T10:00:00Z',
        endTime: '2024-01-02T11:00:00Z'
      };

      
      const response1 = await request(app)
        .post('/bookings')
        .set('Idempotency-Key', idempotencyKey)
        .send(bookingData)
        .expect(201);

      
      const response2 = await request(app)
        .post('/bookings')
        .set('Idempotency-Key', idempotencyKey)
        .send(bookingData)
        .expect(200);

      expect(response1.body.id).toBe(response2.body.id);
    });
  });

  describe('GET /bookings', () => {
    beforeAll(() => {
      
      db.createBooking({
        id: 'booking-1',
        roomId: 'room-booking-1',
        title: 'Morning Standup',
        organizerEmail: 'standup@example.com',
        startTime: '2024-01-02T09:00:00Z',
        endTime: '2024-01-02T09:30:00Z',
        status: 'confirmed',
        createdAt: '2024-01-01T08:00:00Z'
      });
    });

    it('should list bookings', async () => {
      const response = await request(app)
        .get('/bookings')
        .expect(200);

      expect(response.body).toHaveProperty('items');
      expect(response.body).toHaveProperty('total');
      expect(Array.isArray(response.body.items)).toBe(true);
    });

    it('should filter bookings by roomId', async () => {
      const response = await request(app)
        .get('/bookings?roomId=room-booking-1')
        .expect(200);

      expect(response.body.items.every((booking: any) => booking.roomId === 'room-booking-1')).toBe(true);
    });
  });
});
