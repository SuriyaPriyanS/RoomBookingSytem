import request from 'supertest';
import { app, db } from '../server.js';

describe('Idempotency API', () => {
  beforeAll(() => {
   
    db.db.exec('DELETE FROM bookings');
    db.db.exec('DELETE FROM rooms');
    db.db.exec('DELETE FROM idempotency_keys');
  });

  afterAll(() => {
    
    db.close();
  });

  describe('POST /bookings with Idempotency-Key', () => {
    beforeAll(() => {
      
      db.createRoom({
        id: 'room-idempotency-1',
        name: 'Idempotency Test Room',
        capacity: 10,
        floor: 1,
        amenities: ['projector']
      });
    });

    it('should create booking on first request with idempotency key', async () => {
      const idempotencyKey = 'unique-key-123';
      const bookingData = {
        roomId: 'room-idempotency-1',
        title: 'Idempotent Meeting',
        organizerEmail: 'idempotent@example.com',
        startTime: '2024-01-01T10:00:00Z',
        endTime: '2024-01-01T11:00:00Z'
      };

      const response = await request(app)
        .post('/bookings')
        .set('Idempotency-Key', idempotencyKey)
        .send(bookingData)
        .expect(201);

      expect(response.body).toMatchObject({
        ...bookingData,
        status: 'confirmed'
      });
      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('createdAt');
    });

    it('should return existing booking on duplicate request with same key', async () => {
      const idempotencyKey = 'duplicate-key-456';
      const bookingData = {
        roomId: 'room-idempotency-1',
        title: 'Duplicate Idempotent Meeting',
        organizerEmail: 'duplicate@example.com',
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
      expect(response1.body.title).toBe(response2.body.title);
      expect(response1.body.organizerEmail).toBe(response2.body.organizerEmail);
    });

    it('should allow different bookings with different keys', async () => {
      const bookingData1 = {
        roomId: 'room-idempotency-1',
        title: 'First Meeting',
        organizerEmail: 'first@example.com',
        startTime: '2024-01-03T10:00:00Z',
        endTime: '2024-01-03T11:00:00Z'
      };

      const bookingData2 = {
        roomId: 'room-idempotency-1',
        title: 'Second Meeting',
        organizerEmail: 'second@example.com',
        startTime: '2024-01-03T12:00:00Z',
        endTime: '2024-01-03T13:00:00Z'
      };

      const response1 = await request(app)
        .post('/bookings')
        .set('Idempotency-Key', 'key-1')
        .send(bookingData1)
        .expect(201);

      const response2 = await request(app)
        .post('/bookings')
        .set('Idempotency-Key', 'key-2')
        .send(bookingData2)
        .expect(201);

      expect(response1.body.id).not.toBe(response2.body.id);
      expect(response1.body.title).toBe('First Meeting');
      expect(response2.body.title).toBe('Second Meeting');
    });

    it('should handle concurrent requests with same key', async () => {
      const idempotencyKey = 'concurrent-key-789';
      const bookingData = {
        roomId: 'room-idempotency-1',
        title: 'Concurrent Meeting',
        organizerEmail: 'concurrent@example.com',
        startTime: '2024-01-04T10:00:00Z',
        endTime: '2024-01-04T11:00:00Z'
      };

      
      const promises = [
        request(app)
          .post('/bookings')
          .set('Idempotency-Key', idempotencyKey)
          .send(bookingData),
        request(app)
          .post('/bookings')
          .set('Idempotency-Key', idempotencyKey)
          .send(bookingData)
      ];

      const responses = await Promise.all(promises);

      // Both should succeed and return the same booking
      expect(responses[0].status).toBe(201);
      expect(responses[1].status).toBe(200);
      expect(responses[0].body.id).toBe(responses[1].body.id);
    });
  });
});
