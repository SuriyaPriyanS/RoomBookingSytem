import { v4 as uuidv4 } from 'uuid';
import { DatabaseService } from './database.js';
import { Room, CreateRoomRequest } from './types.js';
import { ValidationError } from './validators.js';

export class RoomService {
  constructor(private db: DatabaseService) {}

  createRoom(request: CreateRoomRequest): Room {
    if (!request.name || request.name.trim().length === 0) {
      throw new ValidationError('Room name is required');
    }

    if (!request.capacity || request.capacity < 1) {
      throw new ValidationError('Capacity must be at least 1');
    }

    if (request.floor === undefined || request.floor === null) {
      throw new ValidationError('Floor is required');
    }

    if (!Array.isArray(request.amenities)) {
      throw new ValidationError('Amenities must be an array');
    }

    const room: Room = {
      id: uuidv4(),
      name: request.name.trim(),
      capacity: request.capacity,
      floor: request.floor,
      amenities: request.amenities
    };

    this.db.createRoom(room);
    return room;
  }

  getRoomById(id: string): Room {
    const room = this.db.getRoomById(id);
    if (!room) {
      throw new ValidationError('Room not found');
    }
    return room;
  }

  listRooms(minCapacity?: number, amenity?: string): Room[] {
    return this.db.listRooms(minCapacity, amenity);
  }
}