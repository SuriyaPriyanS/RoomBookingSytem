import request from 'supertest';
import { app, db } from '../server.js';

describe('Cancellation API', () => {
  beforeAll(() => {
   
    db.db.exec('DELETE FROM bookings');
    db.db.exec('DELETE FROM rooms');
  });

  afterAll(() => {
    
    db.close();
  });

  describe('POST /bookings/:id/cancel', () => {
    const bookingId = 'booking-cancel-1';

    beforeAll(() => {
      
      db.createRoom({
        id: 'room-cancel-1',
        name: 'Cancellation Test Room',
        capacity: 10,
        floor: 1,
        amenities: ['projector']
      });

      
      db.createBooking({
        id: bookingId,
        roomId: 'room-cancel-1',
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

    it('should return 404 for non-existent booking', async () => {
      const response = await request(app)
        .post('/bookings/non-existent-booking/cancel')
        .expect(404);

      expect(response.body.error).toBe('NotFoundError');
      expect(response.body.message).toBe('Booking not found');
    });

    it('should return 400 for booking too close to start time', async () => {
      
      const urgentBookingId = 'booking-urgent-1';
      db.createBooking({
        id: urgentBookingId,
        roomId: 'room-cancel-1',
        title: 'Urgent Meeting',
        organizerEmail: 'urgent@example.com',
        startTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 minutes from now
        endTime: new Date(Date.now() + 90 * 60 * 1000).toISOString(),
        status: 'confirmed',
        createdAt: new Date().toISOString()
      });

      const response = await request(app)
        .post(`/bookings/${urgentBookingId}/cancel`)
        .expect(400);

      expect(response.body.error).toBe('ValidationError');
      expect(response.body.message).toBe('Booking can only be cancelled up to 1 hour before start time');
    });
  });
});
