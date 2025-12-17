export interface Room {
  id: string;
  name: string;
  capacity: number;
  floor: number;
  amenities: string[];
}

export interface Booking {
  id: string;
  roomId: string;
  title: string;
  organizerEmail: string;
  startTime: string;
  endTime: string;
  status: 'confirmed' | 'cancelled';
  createdAt: string;
  cancelledAt?: string;
}

export interface IdempotencyRecord {
  key: string;
  organizerEmail: string;
  bookingId: string;
  createdAt: string;
}

export interface CreateRoomRequest {
  name: string;
  capacity: number;
  floor: number;
  amenities: string[];
}

export interface CreateBookingRequest {
  roomId: string;
  title: string;
  organizerEmail: string;
  startTime: string;
  endTime: string;
}

export interface RoomUtilizationReport {
  roomId: string;
  roomName: string;
  totalBookingHours: number;
  utilizationPercent: number;
}

export interface PaginatedResponse {
  items: [];
  total: number;
  limit: number;
  offset: number;
}

export interface ApiError {
  error: string;
  message: string;
}