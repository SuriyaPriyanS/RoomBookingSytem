import request from 'supertest';
import { app, db } from '../server.js';

describe('Report API', () => {
  beforeAll(() => {
    
    db.db.exec('DELETE FROM bookings');
    db.db.exec('DELETE FROM rooms');
  });

  afterAll(() => {
    
    db.close();
  });

  describe('GET /reports/room-utilization', () => {
    beforeAll(() => {
      
      db.createRoom({
        id: 'room-report-1',
        name: 'Report Test Room 1',
        capacity: 10,
        floor: 1,
        amenities: ['projector']
      });
      db.createRoom({
        id: 'room-report-2',
        name: 'Report Test Room 2',
        capacity: 20,
        floor: 2,
        amenities: ['whiteboard']
      });

      
      db.createBooking({
        id: 'booking-report-1',
        roomId: 'room-report-1',
        title: 'Utilization Test 1',
        organizerEmail: 'report1@example.com',
        startTime: '2024-01-01T10:00:00Z',
        endTime: '2024-01-01T12:00:00Z',
        status: 'confirmed',
        createdAt: '2024-01-01T09:00:00Z'
      });
      db.createBooking({
        id: 'booking-report-2',
        roomId: 'room-report-1',
        title: 'Utilization Test 2',
        organizerEmail: 'report2@example.com',
        startTime: '2024-01-01T14:00:00Z',
        endTime: '2024-01-01T16:00:00Z',
        status: 'confirmed',
        createdAt: '2024-01-01T13:00:00Z'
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
        expect(response.body[0]).toHaveProperty('utilizationPercent');
        expect(response.body[0]).toHaveProperty('totalBookingHours');
      }
    });

    it('should return 400 for missing parameters', async () => {
      const response = await request(app)
        .get('/reports/room-utilization')
        .expect(400);

      expect(response.body.error).toBe('ValidationError');
      expect(response.body.message).toBe('from and to parameters are required');
    });

    it('should return 400 for invalid date format', async () => {
      const response = await request(app)
        .get('/reports/room-utilization?from=invalid-date&to=2024-01-02T00:00:00Z')
        .expect(400);

      expect(response.body.error).toBe('ValidationError');
      expect(response.body.message).toBe('Invalid date format');
    });

    it('should return 400 when from is after to', async () => {
      const response = await request(app)
        .get('/reports/room-utilization?from=2024-01-02T00:00:00Z&to=2024-01-01T00:00:00Z')
        .expect(400);

      expect(response.body.error).toBe('ValidationError');
      expect(response.body.message).toBe('from must be before to');
    });
  });
});
