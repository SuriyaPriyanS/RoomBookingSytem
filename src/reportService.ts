import { DatabaseService } from './database.js';
import { RoomUtilizationReport } from './types.js';
import { ValidationError } from './validators.js';

export class ReportService {
  constructor(private db: DatabaseService) {}

  getRoomUtilization(from: string, to: string): RoomUtilizationReport[] {
    const fromDate = new Date(from);
    const toDate = new Date(to);

    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      throw new ValidationError('Invalid date format');
    }

    if (fromDate >= toDate) {
      throw new ValidationError('from must be before to');
    }

    const rooms = this.db.listRooms();
    const bookings = this.db.getBookingsByDateRange(from, to);

    return rooms.map(room => {
      const roomBookings = bookings.filter(b => b.roomId === room.id);
      
      let totalBookingHours = 0;

      for (const booking of roomBookings) {
        const bookingStart = new Date(booking.startTime);
        const bookingEnd = new Date(booking.endTime);

        
        const intersectionStart = bookingStart > fromDate ? bookingStart : fromDate;
        const intersectionEnd = bookingEnd < toDate ? bookingEnd : toDate;

        if (intersectionStart < intersectionEnd) {
          const hours = (intersectionEnd.getTime() - intersectionStart.getTime()) / (1000 * 60 * 60);
          totalBookingHours += hours;
        }
      }

      const totalBusinessHours = this.calculateBusinessHours(fromDate, toDate);
      const utilizationPercent = totalBusinessHours > 0 
        ? totalBookingHours / totalBusinessHours 
        : 0;

      return {
        roomId: room.id,
        roomName: room.name,
        totalBookingHours: Math.round(totalBookingHours * 100) / 100,
        utilizationPercent: Math.round(utilizationPercent * 10000) / 10000
      };
    });
  }

  private calculateBusinessHours(start: Date, end: Date): number {
    let totalHours = 0;
    const current = new Date(start);

    while (current < end) {
      const day = current.getDay();

      
      if (day !== 0 && day !== 6) {
        const dayStart = new Date(current);
        dayStart.setHours(8, 0, 0, 0);

        const dayEnd = new Date(current);
        dayEnd.setHours(20, 0, 0, 0);

        const effectiveStart = current > dayStart ? current : dayStart;
        const effectiveEnd = end < dayEnd ? end : dayEnd;

        if (effectiveStart < effectiveEnd) {
          const hours = (effectiveEnd.getTime() - effectiveStart.getTime()) / (1000 * 60 * 60);
          totalHours += hours;
        }
      }

      current.setDate(current.getDate() + 1);
      current.setHours(0, 0, 0, 0);
    }

    return Math.round(totalHours * 100) / 100;
  }
}