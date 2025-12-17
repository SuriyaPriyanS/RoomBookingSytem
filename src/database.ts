import Database from 'better-sqlite3';
import { Room, Booking, IdempotencyRecord } from './types.js';

export class DatabaseService {
  public db: Database.Database;

  constructor(dbPath: string = './booking.db') {
    this.db = new Database(dbPath);
    this.initializeTables();
  }

  private initializeTables(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE COLLATE NOCASE NOT NULL,
        capacity INTEGER NOT NULL CHECK(capacity >= 1),
        floor INTEGER NOT NULL,
        amenities TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        roomId TEXT NOT NULL,
        title TEXT NOT NULL,
        organizerEmail TEXT NOT NULL,
        startTime TEXT NOT NULL,
        endTime TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('confirmed', 'cancelled')),
        createdAt TEXT NOT NULL,
        cancelledAt TEXT,
        FOREIGN KEY (roomId) REFERENCES rooms(id)
      );

      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT NOT NULL,
        organizerEmail TEXT NOT NULL,
        bookingId TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        PRIMARY KEY (key, organizerEmail),
        FOREIGN KEY (bookingId) REFERENCES bookings(id)
      );

      CREATE INDEX IF NOT EXISTS idx_bookings_room_time 
        ON bookings(roomId, startTime, endTime, status);
      
      CREATE INDEX IF NOT EXISTS idx_bookings_time_range
        ON bookings(startTime, endTime);
    `);
  }

  
  createRoom(room: Room): void {
    const stmt = this.db.prepare(`
      INSERT INTO rooms (id, name, capacity, floor, amenities)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(room.id, room.name, room.capacity, room.floor, JSON.stringify(room.amenities));
  }

  getRoomById(id: string): Room | null {
    const stmt = this.db.prepare('SELECT * FROM rooms WHERE id = ?');
    const row = stmt.get(id) as any;
    if (!row) return null;
    return {
      ...row,
      amenities: JSON.parse(row.amenities)
    };
  }

  listRooms(minCapacity?: number, amenity?: string): Room[] {
    let query = 'SELECT * FROM rooms WHERE 1=1';
    const params: any[] = [];

    if (minCapacity !== undefined) {
      query += ' AND capacity >= ?';
      params.push(minCapacity);
    }

    query += ' ORDER BY name';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];
    
    let rooms = rows.map(row => ({
      ...row,
      amenities: JSON.parse(row.amenities)
    }));

    if (amenity) {
      rooms = rooms.filter(room => 
        room.amenities.some((a: string) => 
          a.toLowerCase() === amenity.toLowerCase()
        )
      );
    }

    return rooms;
  }

  
  createBooking(booking: Booking): void {
    const stmt = this.db.prepare(`
      INSERT INTO bookings (id, roomId, title, organizerEmail, startTime, endTime, status, createdAt, cancelledAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      booking.id,
      booking.roomId,
      booking.title,
      booking.organizerEmail,
      booking.startTime,
      booking.endTime,
      booking.status,
      booking.createdAt,
      booking.cancelledAt || null
    );
  }

  getBookingById(id: string): Booking | null {
    const stmt = this.db.prepare('SELECT * FROM bookings WHERE id = ?');
    return stmt.get(id) as Booking | null;
  }

  updateBookingStatus(id: string, status: 'confirmed' | 'cancelled', cancelledAt?: string): void {
    const stmt = this.db.prepare(`
      UPDATE bookings 
      SET status = ?, cancelledAt = ?
      WHERE id = ?
    `);
    stmt.run(status, cancelledAt || null, id);
  }

  checkBookingConflict(roomId: string, startTime: string, endTime: string, excludeBookingId?: string): boolean {
    let query = `
      SELECT COUNT(*) as count FROM bookings
      WHERE roomId = ? 
        AND status = 'confirmed'
        AND startTime < ?
        AND endTime > ?
    `;
    
    const params: any[] = [roomId, endTime, startTime];

    if (excludeBookingId) {
      query += ' AND id != ?';
      params.push(excludeBookingId);
    }

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params) as { count: number };
    return result.count > 0;
  }

  listBookings(
    roomId?: string,
    from?: string,
    to?: string,
    limit: number = 50,
    offset: number = 0
  ): { items: Booking[], total: number } {
    let query = 'SELECT * FROM bookings WHERE 1=1';
    let countQuery = 'SELECT COUNT(*) as count FROM bookings WHERE 1=1';
    const params: any[] = [];

    if (roomId) {
      query += ' AND roomId = ?';
      countQuery += ' AND roomId = ?';
      params.push(roomId);
    }

    if (from) {
      query += ' AND endTime > ?';
      countQuery += ' AND endTime > ?';
      params.push(from);
    }

    if (to) {
      query += ' AND startTime < ?';
      countQuery += ' AND startTime < ?';
      params.push(to);
    }

    const countStmt = this.db.prepare(countQuery);
    const { count } = countStmt.get(...params) as { count: number };

    query += ' ORDER BY startTime LIMIT ? OFFSET ?';
    const stmt = this.db.prepare(query);
    const items = stmt.all(...params, limit, offset) as Booking[];

    return { items, total: count };
  }

  getBookingsByDateRange(startDate: string, endDate: string): Booking[] {
    const stmt = this.db.prepare(`
      SELECT * FROM bookings
      WHERE status = 'confirmed'
        AND startTime < ?
        AND endTime > ?
      ORDER BY startTime
    `);
    return stmt.all(endDate, startDate) as Booking[];
  }

  
  getIdempotencyRecord(key: string, organizerEmail: string): IdempotencyRecord | null {
    const stmt = this.db.prepare(`
      SELECT * FROM idempotency_keys 
      WHERE key = ? AND organizerEmail = ?
    `);
    return stmt.get(key, organizerEmail) as IdempotencyRecord | null;
  }

  saveIdempotencyRecord(record: IdempotencyRecord): void {
    const stmt = this.db.prepare(`
      INSERT INTO idempotency_keys (key, organizerEmail, bookingId, createdAt)
      VALUES (?, ?, ?, ?)
    `);
    stmt.run(record.key, record.organizerEmail, record.bookingId, record.createdAt);
  }

  // Transaction support
  beginTransaction(): void {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION');
  }

  commit(): void {
    this.db.exec('COMMIT');
  }

  rollback(): void {
    this.db.exec('ROLLBACK');
  }

  close(): void {
    this.db.close();
  }
}

export default new DatabaseService();