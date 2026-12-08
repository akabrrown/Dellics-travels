import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto, UpdateEventDto, RegisterEventDto } from './dto/event.dto';

function parseEventTimestamps(eventDate: string, startTime: string, endTime: string) {
  const startsAt = new Date(`${eventDate}T${startTime}:00.000Z`);
  const endsAt = new Date(`${eventDate}T${endTime}:00.000Z`);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new BadRequestException('Invalid event date or time.');
  }
  if (endsAt <= startsAt) {
    throw new BadRequestException('End time must be after start time.');
  }
  return { startsAt, endsAt };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  private formatEvent(e: any) {
    const seatsLeft = Math.max(0, (e.total_seats ?? 0) - (e.seats_taken ?? 0));
    return {
      id: e.id,
      title: e.title,
      format: e.format,
      location: e.location,
      eventDate: e.event_date,
      startTime: e.start_time,
      endTime: e.end_time,
      startsAt: e.starts_at instanceof Date ? e.starts_at.toISOString() : e.starts_at,
      endsAt: e.ends_at instanceof Date ? e.ends_at.toISOString() : e.ends_at,
      description: e.description,
      totalSeats: e.total_seats,
      seatsTaken: e.seats_taken,
      seatsLeft,
      buttonText: e.button_text || 'Register Free',
      isPublished: Boolean(e.is_published),
      registrationsCount: e._count?.registrations ?? e.seats_taken ?? 0,
      createdAt: e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
      updatedAt: e.updated_at instanceof Date ? e.updated_at.toISOString() : e.updated_at,
    };
  }

  async getPublicEvents() {
    const now = new Date();
    const events = await this.prisma.consultEvent.findMany({
      where: {
        is_published: true,
        ends_at: { gte: now },
      },
      orderBy: { starts_at: 'asc' },
    });
    return {
      success: true,
      data: events.map((e) => this.formatEvent(e)),
    };
  }

  async getAdminEvents() {
    const events = await this.prisma.consultEvent.findMany({
      include: {
        _count: {
          select: { registrations: true },
        },
      },
      orderBy: [{ starts_at: 'desc' }, { created_at: 'desc' }],
    });
    return {
      success: true,
      data: events.map((e) => this.formatEvent(e)),
    };
  }

  async createEvent(dto: CreateEventDto) {
    const { startsAt, endsAt } = parseEventTimestamps(
      dto.eventDate,
      dto.startTime,
      dto.endTime,
    );

    const created = await this.prisma.consultEvent.create({
      data: {
        title: dto.title.trim(),
        format: dto.format,
        location: dto.location.trim(),
        event_date: dto.eventDate,
        start_time: dto.startTime,
        end_time: dto.endTime,
        starts_at: startsAt,
        ends_at: endsAt,
        description: dto.description.trim(),
        total_seats: dto.totalSeats,
        button_text: dto.buttonText?.trim() || 'Register Free',
        is_published: Boolean(dto.isPublished),
      },
    });

    return {
      success: true,
      data: this.formatEvent(created),
    };
  }

  async updateEvent(id: string, dto: UpdateEventDto) {
    const existing = await this.prisma.consultEvent.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Event not found.');
    }

    const nextDate = dto.eventDate ?? existing.event_date;
    const nextStart = dto.startTime ?? existing.start_time;
    const nextEnd = dto.endTime ?? existing.end_time;
    const { startsAt, endsAt } = parseEventTimestamps(nextDate, nextStart, nextEnd);

    if (dto.totalSeats !== undefined && dto.totalSeats < existing.seats_taken) {
      throw new BadRequestException(
        `Total seats cannot be reduced below current registrations (${existing.seats_taken}).`,
      );
    }

    const updated = await this.prisma.consultEvent.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : existing.title,
        format: dto.format ?? existing.format,
        location: dto.location !== undefined ? dto.location.trim() : existing.location,
        event_date: nextDate,
        start_time: nextStart,
        end_time: nextEnd,
        starts_at: startsAt,
        ends_at: endsAt,
        description: dto.description !== undefined ? dto.description.trim() : existing.description,
        total_seats: dto.totalSeats ?? existing.total_seats,
        button_text:
          dto.buttonText !== undefined ? dto.buttonText.trim() || 'Register Free' : existing.button_text,
        is_published:
          dto.isPublished !== undefined ? Boolean(dto.isPublished) : existing.is_published,
      },
      include: {
        _count: { select: { registrations: true } },
      },
    });

    return {
      success: true,
      data: this.formatEvent(updated),
    };
  }

  async deleteEvent(id: string) {
    const existing = await this.prisma.consultEvent.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Event not found.');
    }
    await this.prisma.consultEvent.delete({ where: { id } });
    return {
      success: true,
      message: `Event "${existing.title}" and its registrations have been deleted.`,
    };
  }

  async registerAttendee(eventId: string, dto: RegisterEventDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanName = dto.fullName.trim();
    const cleanPhone = dto.phone.trim();

    return this.prisma.$transaction(async (tx) => {
      const event = await tx.consultEvent.findUnique({ where: { id: eventId } });
      if (!event || !event.is_published) {
        throw new NotFoundException('Event is not available for registration.');
      }
      if (event.ends_at < new Date()) {
        throw new BadRequestException('This event has already ended.');
      }

      const duplicate = await tx.consultEventRegistration.findUnique({
        where: {
          event_id_email: {
            event_id: eventId,
            email: cleanEmail,
          },
        },
      });
      if (duplicate) {
        throw new ConflictException(
          'This email address is already registered for this event.',
        );
      }

      // Atomic conditional increment ensures concurrent requests never oversell total_seats
      const updatedRows = await tx.$queryRaw<
        Array<{ id: string; seats_taken: number; total_seats: number }>
      >`
        UPDATE consult_events
        SET seats_taken = seats_taken + 1,
            updated_at = NOW()
        WHERE id = ${eventId}
          AND is_published = true
          AND ends_at >= NOW()
          AND seats_taken < total_seats
        RETURNING id, seats_taken, total_seats
      `;

      if (!updatedRows || updatedRows.length === 0) {
        throw new BadRequestException('All seats for this event have been filled.');
      }

      const registration = await tx.consultEventRegistration.create({
        data: {
          event_id: eventId,
          full_name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
        },
      });

      const updatedSeatState = updatedRows[0];
      return {
        success: true,
        data: {
          registration: {
            id: registration.id,
            fullName: registration.full_name,
            email: registration.email,
            phone: registration.phone,
            createdAt: registration.created_at.toISOString(),
          },
          seatsLeft: Math.max(0, updatedSeatState.total_seats - updatedSeatState.seats_taken),
          seatsTaken: updatedSeatState.seats_taken,
        },
      };
    });
  }

  async getEventRegistrations(eventId: string) {
    const event = await this.prisma.consultEvent.findUnique({
      where: { id: eventId },
      include: {
        registrations: {
          orderBy: { created_at: 'desc' },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    return {
      success: true,
      event: this.formatEvent(event),
      data: event.registrations.map((r) => ({
        id: r.id,
        eventId: r.event_id,
        fullName: r.full_name,
        email: r.email,
        phone: r.phone,
        createdAt: r.created_at.toISOString(),
      })),
    };
  }

  async getEventRegistrationsCsv(eventId: string) {
    const { event, data } = await this.getEventRegistrations(eventId);
    const headers = ['Full Name', 'Email', 'Phone', 'Registered At (UTC)', 'Event Title'];
    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const r of data) {
      lines.push(
        [r.fullName, r.email, r.phone, r.createdAt, event.title]
          .map(escapeCsvCell)
          .join(','),
      );
    }

    const safeSlug = event.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'event';

    return {
      filename: `${safeSlug}-registrations.csv`,
      csv: lines.join('\r\n'),
    };
  }
}
