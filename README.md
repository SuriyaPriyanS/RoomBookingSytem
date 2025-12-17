# Room Booking System

A comprehensive room booking API built with Node.js, Express, TypeScript, and SQLite. This system allows users to manage rooms, create bookings, and generate utilization reports.

## Table of Contents

- [Overview](#overview)
- [System Architecture](#system-architecture)
- [Database Design](#database-design)
- [API Design](#api-design)
- [Usage](#usage)
- [Installation and Setup](#installation-and-setup)
- [Testing](#testing)
- [Contributing](#contributing)

## Overview

The Room Booking System provides a RESTful API for managing meeting rooms and their bookings. Key features include:

- Room management (create, list, filter)
- Booking management (create, list, cancel)
- Idempotent booking creation
- Room utilization reporting
- Business hours validation
- Conflict detection for overlapping bookings

## System Architecture

The system follows a layered architecture with clear separation of concerns:

### Components

- **Server (server.ts)**: Express.js application with route definitions and error handling
- **Services**: Business logic layer
  - `RoomService`: Handles room operations
  - `BookingService`: Manages booking lifecycle
  - `ReportService`: Generates utilization reports
- **Database (database.ts)**: SQLite database abstraction with transaction support
- **Validators (validators.ts)**: Input validation and business rules
- **Types (types.ts)**: TypeScript interfaces and type definitions

### Technology Stack

- **Runtime**: Node.js with ES modules
- **Framework**: Express.js for HTTP server
- **Language**: TypeScript for type safety
- **Database**: SQLite with better-sqlite3
- **Testing**: Jest with Supertest
- **Development**: Nodemon for hot reloading

### Data Flow

1. HTTP requests are received by Express routes
2. Routes delegate to appropriate services
3. Services validate input and interact with database
4. Database operations are wrapped in transactions where needed
5. Responses are formatted and returned to clients

## Database Design

The system uses SQLite with three main tables:

### Tables

#### rooms
```sql
CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE COLLATE NOCASE NOT NULL,
  capacity INTEGER NOT NULL CHECK(capacity >= 1),
  floor INTEGER NOT NULL,
  amenities TEXT NOT NULL
);
```

- **id**: UUID primary key
- **name**: Unique room name (case-insensitive)
- **capacity**: Maximum number of people
- **floor**: Building floor number
- **amenities**: JSON array of amenities

#### bookings
```sql
CREATE TABLE bookings (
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
```

- **id**: UUID primary key
- **roomId**: Foreign key to rooms table
- **title**: Booking title/description
- **organizerEmail**: Email of booking organizer
- **startTime/endTime**: ISO 8601 datetime strings
- **status**: 'confirmed' or 'cancelled'
- **createdAt**: ISO 8601 creation timestamp
- **cancelledAt**: ISO 8601 cancellation timestamp (nullable)

#### idempotency_keys
```sql
CREATE TABLE idempotency_keys (
  key TEXT NOT NULL,
  organizerEmail TEXT NOT NULL,
  bookingId TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  PRIMARY KEY (key, organizerEmail),
  FOREIGN KEY (bookingId) REFERENCES bookings(id)
);
```

- **key**: Idempotency key provided by client
- **organizerEmail**: Email for scoping the key
- **bookingId**: Associated booking ID
- **createdAt**: ISO 8601 timestamp

### Indexes

- `idx_bookings_room_time`: Composite index on (roomId, startTime, endTime, status)
- `idx_bookings_time_range`: Index on (startTime, endTime)

### Design Decisions

- **SQLite**: Chosen for simplicity, no external dependencies, and ACID compliance
- **JSON for amenities**: Allows flexible amenity storage without schema changes
- **ISO 8601 timestamps**: Standard format for datetime handling
- **Composite primary key for idempotency**: Ensures uniqueness per user
- **Foreign key constraints**: Maintains referential integrity

## API Design

The API follows RESTful principles with JSON request/response bodies.

### Base URL
```
http://localhost:3000
```

### Endpoints

#### Rooms

##### POST /rooms
Create a new room.

**Request Body:**
```json
{
  "name": "Conference Room A",
  "capacity": 10,
  "floor": 1,
  "amenities": ["projector", "whiteboard"]
}
```

**Response (201):**
```json
{
  "id": "uuid-here",
  "name": "Conference Room A",
  "capacity": 10,
  "floor": 1,
  "amenities": ["projector", "whiteboard"]
}
```

**Error Responses:**
- 400: ValidationError (invalid input)
- 409: ConflictError (duplicate room name)

##### GET /rooms
List rooms with optional filtering.

**Query Parameters:**
- `minCapacity` (number): Minimum capacity filter
- `amenity` (string): Amenity filter (case-insensitive)

**Response (200):**
```json
[
  {
    "id": "uuid-here",
    "name": "Conference Room A",
    "capacity": 10,
    "floor": 1,
    "amenities": ["projector", "whiteboard"]
  }
]
```

#### Bookings

##### POST /bookings
Create a new booking.

**Headers:**
- `Idempotency-Key` (optional): UUID for idempotent requests

**Request Body:**
```json
{
  "roomId": "room-uuid",
  "title": "Team Meeting",
  "organizerEmail": "organizer@example.com",
  "startTime": "2024-01-01T10:00:00Z",
  "endTime": "2024-01-01T11:00:00Z"
}
```

**Response (201):**
```json
{
  "id": "booking-uuid",
  "roomId": "room-uuid",
  "title": "Team Meeting",
  "organizerEmail": "organizer@example.com",
  "startTime": "2024-01-01T10:00:00Z",
  "endTime": "2024-01-01T11:00:00Z",
  "status": "confirmed",
  "createdAt": "2024-01-01T09:00:00Z"
}
```

**Error Responses:**
- 400: ValidationError (invalid input, business hours violation, etc.)
- 404: NotFoundError (room not found)
- 409: ConflictError (booking conflict)

##### GET /bookings
List bookings with optional filtering and pagination.

**Query Parameters:**
- `roomId` (string): Filter by room
- `from` (ISO 8601): Start date filter
- `to` (ISO 8601): End date filter
- `limit` (number): Max results (default: 50)
- `offset` (number): Pagination offset (default: 0)

**Response (200):**
```json
{
  "items": [
    {
      "id": "booking-uuid",
      "roomId": "room-uuid",
      "title": "Team Meeting",
      "organizerEmail": "organizer@example.com",
      "startTime": "2024-01-01T10:00:00Z",
      "endTime": "2024-01-01T11:00:00Z",
      "status": "confirmed",
      "createdAt": "2024-01-01T09:00:00Z"
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

##### POST /bookings/:id/cancel
Cancel a booking.

**Response (200):**
```json
{
  "id": "booking-uuid",
  "roomId": "room-uuid",
  "title": "Team Meeting",
  "organizerEmail": "organizer@example.com",
  "startTime": "2024-01-01T10:00:00Z",
  "endTime": "2024-01-01T11:00:00Z",
  "status": "cancelled",
  "createdAt": "2024-01-01T09:00:00Z",
  "cancelledAt": "2024-01-01T12:00:00Z"
}
```

**Error Responses:**
- 400: ValidationError (too late to cancel)
- 404: NotFoundError (booking not found)

#### Reports

##### GET /reports/room-utilization
Generate room utilization report.

**Query Parameters:**
- `from` (ISO 8601): Report start date (required)
- `to` (ISO 8601): Report end date (required)

**Response (200):**
```json
[
  {
    "roomId": "room-uuid",
    "roomName": "Conference Room A",
    "totalBookingHours": 8.5,
    "utilizationPercent": 0.425
  }
]
```

**Error Responses:**
- 400: ValidationError (missing parameters, invalid dates)

### Error Handling

All errors follow a consistent format:

```json
{
  "error": "ErrorType",
  "message": "Human-readable error message"
}
```

**Error Types:**
- `ValidationError` (400): Invalid input or business rule violation
- `ConflictError` (409): Resource conflict (duplicate names, booking overlaps)
- `NotFoundError` (404): Resource not found
- `InternalServerError` (500): Unexpected server error

### Business Rules

- **Booking Duration**: 15 minutes to 4 hours
- **Business Hours**: Monday-Friday, 08:00-20:00
- **Cancellation**: Must be at least 1 hour before start time
- **Idempotency**: Supported for booking creation via `Idempotency-Key` header
- **Conflict Detection**: Prevents overlapping confirmed bookings in the same room

## Usage

### Starting the Server

```bash
npm start
```

The server will start on port 3000 (configurable via `PORT` environment variable).

### Development Mode

```bash
npm run dev
```

Uses nodemon for automatic restarts on file changes.

### Example API Usage

#### Create a Room
```bash
curl -X POST http://localhost:3000/rooms \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Conference Room A",
    "capacity": 10,
    "floor": 1,
    "amenities": ["projector", "whiteboard"]
  }'
```

#### Create a Booking
```bash
curl -X POST http://localhost:3000/bookings \
  -H "Content-Type: application/json" \
  -d '{
    "roomId": "room-uuid-here",
    "title": "Team Standup",
    "organizerEmail": "team@example.com",
    "startTime": "2024-01-01T09:00:00Z",
    "endTime": "2024-01-01T09:30:00Z"
  }'
```

#### Get Room Utilization
```bash
curl "http://localhost:3000/reports/room-utilization?from=2024-01-01T00:00:00Z&to=2024-01-02T00:00:00Z"
```

## Installation and Setup

### Prerequisites

- Node.js (v16 or higher)
- npm

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```

### Environment Variables

- `PORT`: Server port (default: 3000)
- `NODE_ENV`: Set to 'test' to disable server startup during testing

### Database

The SQLite database file (`booking.db`) is created automatically on first run. No additional setup required.

## Testing

Run the test suite:

```bash
npm test
```

### Test Structure

- **Unit Tests**: Service layer testing
- **Integration Tests**: API endpoint testing with Supertest
- **Test Coverage**: Includes room creation, booking management, conflict detection, and reporting

### Test Files

- `src/__tests__/server.test.ts`: Main API integration tests
- `src/__tests__/booking.test.ts`: Booking-specific tests
- `src/__tests__/room.test.ts`: Room management tests
- `src/__tests__/report.test.ts`: Report generation tests
- `src/__tests__/cancellation.test.ts`: Cancellation logic tests
- `src/__tests__/idempotency.test.ts`: Idempotency feature tests

## Contributing

1. Follow TypeScript best practices
2. Write tests for new features
3. Update documentation as needed
4. Use meaningful commit messages
5. Ensure all tests pass before submitting PRs

### Code Style

- Use TypeScript interfaces for all data structures
- Follow RESTful API conventions
- Handle errors consistently
- Use transactions for multi-step operations
- Validate input thoroughly
![alt text](<Decision Point Option-2025-12-16-100925.png>) ![alt text](<Decision Point Option-2025-12-16-101024.png>) ![alt text](<Decision Point Option-2025-12-16-100951.png>)