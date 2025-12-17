import request from 'supertest';
import { app, db } from '../server.js';

describe('Room Booking API', () => {
  beforeAll(() => {
    
    db.db.exec('DELETE FROM bookings');
    db.db.exec('DELETE FROM rooms');
    db.db.exec('DELETE FROM idempotency_keys');
  });

  afterAll(() => {
    
    db.close();
  });

  describe('POST /rooms', () => {
    it('should create a room successfully', async () => {
      const roomData = {
        id: 'room-1',
        name: 'Conference Room A',
        capacity: 10,
        floor: 1,
        amenities: ['projector', 'whiteboard']
      };

      const response = await request(app)
        .post('/rooms')
        .send(roomData)
        .expect(201);

      expect(response.body).toMatchObject(roomData);
    });

    it('should return 409 for duplicate room name', async () => {
      const roomData = {
        id: 'room-2',
        name: 'Conference Room A', 
        capacity: 5,
        floor: 2,
        amenities: ['tv']
      };

      const response = await request(app)
        .post('/rooms')
        .send(roomData)
        .expect(409);

      expect(response.body.error).toBe('ConflictError');
      expect(response.body.message).toBe('Room name already exists');
    });
  });

  describe('GET /rooms', () => {
    beforeAll(() => {
      
      db.createRoom({
        id: 'room-get-1',
        name: 'Meeting Room 1',
        capacity: 5,
        floor: 1,
        amenities: ['projector']
      });
      db.createRoom({
        id: 'room-get-2',
        name: 'Meeting Room 2',
        capacity: 15,
        floor: 2,
        amenities: ['whiteboard', 'tv']
      });
    });

    it('should list all rooms', async () => {
      const response = await request(app)
        .get('/rooms')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);
    });

    it('should filter rooms by minimum capacity', async () => {
      const response = await request(app)
        .get('/rooms?minCapacity=10')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      response.body.forEach((room: any) => {
        expect(room.capacity).toBeGreaterThanOrEqual(10);
      });
    });

    it('should filter rooms by amenity', async () => {
      const response = await request(app)
        .get('/rooms?amenity=projector')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      response.body.forEach((room: any) => {
        expect(room.amenities).toContain('projector');
      });
    });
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

  describe('POST /bookings/:id/cancel', () => {
    const bookingId = 'booking-cancel-1';

    beforeAll(() => {
      // Create a booking to cancel
      db.createBooking({
        id: bookingId,
        roomId: 'room-booking-1',
        title: 'Meeting to Cancel',
        organizerEmail: 'cancel@example.com',
        startTime: '2024-01-03T10:00:00Z',
        endTime: '2024-01-03T11:00:00Z',
        status: 'confirmed',
        createdAt: '2024-01-01T09:00:00Z'
      });
    });

    it('should cancel a booking', async () => {
      const response = await request(app)
        .post(`/bookings/${bookingId}/cancel`)
        .expect(200);

      expect(response.body.status).toBe('cancelled');
      expect(response.body).toHaveProperty('cancelledAt');
    });
  });

  describe('GET /reports/room-utilization', () => {
    beforeAll(() => {
      
      db.createBooking({
        id: 'booking-report-1',
        roomId: 'room-booking-1',
        title: 'Utilization Test',
        organizerEmail: 'report@example.com',
        startTime: '2024-01-01T10:00:00Z',
        endTime: '2024-01-01T12:00:00Z',
        status: 'confirmed',
        createdAt: '2024-01-01T09:00:00Z'
      });
    });

    it('should return room utilization report', async () => {
      const response = await request(app)
        .get('/reports/room-utilization?from=2024-01-01T00:00:00Z&to=2024-01-02T00:00:00Z')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      
      if (response.body.length > 0) {
        expect(response.body[0]).toHaveProperty('roomId');
        expect(response.body[0]).toHaveProperty('roomName');
        expect(response.body[0]).toHaveProperty('utilizationPercentage');
      }
    });

    it('should return 400 for missing parameters', async () => {
      const response = await request(app)
        .get('/reports/room-utilization')
        .expect(400);

      expect(response.body.error).toBe('ValidationError');
      expect(response.body.message).toBe('from and to parameters are required');
    });
  });
});
