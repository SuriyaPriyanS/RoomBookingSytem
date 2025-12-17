import request from 'supertest';
import { app, db } from '../server.js';

describe('Room API', () => {
  beforeAll(() => {
    
    db.db.exec('DELETE FROM bookings');
    db.db.exec('DELETE FROM rooms');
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
});
