export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export function validateBookingTimes(startTime: Date, endTime: Date): void {
  if (startTime >= endTime) {
    throw new ValidationError('startTime must be before endTime');
  }

  const durationMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
  
  if (durationMinutes < 15) {
    throw new ValidationError('Booking duration must be at least 15 minutes');
  }
  
  if (durationMinutes > 240) {
    throw new ValidationError('Booking duration must not exceed 4 hours');
  }
}

export function validateBusinessHours(date: Date): void {
  const day = date.getDay();
  const hour = date.getHours();
  
  if (day === 0 || day === 6) {
    throw new ValidationError('Bookings only allowed Monday to Friday');
  }
  
  if (hour < 8 || hour >= 20) {
    throw new ValidationError('Bookings only allowed between 08:00 and 20:00');
  }
}