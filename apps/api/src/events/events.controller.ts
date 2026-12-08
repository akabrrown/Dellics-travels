import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Res,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { EventsService } from './events.service';
import { CreateEventDto, UpdateEventDto, RegisterEventDto } from './dto/event.dto';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  // PUBLIC: Published upcoming events only
  @Get()
  async getPublicEvents() {
    return this.eventsService.getPublicEvents();
  }

  // ADMIN ONLY: All events (including drafts and ended events)
  @Get('admin')
  @UseGuards(AdminAuthGuard)
  async getAdminEvents() {
    return this.eventsService.getAdminEvents();
  }

  // ADMIN ONLY: Create event
  @Post()
  @UseGuards(AdminAuthGuard)
  async createEvent(@Body() dto: CreateEventDto) {
    return this.eventsService.createEvent(dto);
  }

  // ADMIN ONLY: Update event details / publish status
  @Patch(':id')
  @UseGuards(AdminAuthGuard)
  async updateEvent(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.updateEvent(id, dto);
  }

  // ADMIN ONLY: Delete event (cascades registrations)
  @Delete(':id')
  @UseGuards(AdminAuthGuard)
  async deleteEvent(@Param('id') id: string) {
    return this.eventsService.deleteEvent(id);
  }

  // ADMIN ONLY: View event registrations
  @Get(':id/registrations')
  @UseGuards(AdminAuthGuard)
  async getRegistrations(@Param('id') id: string) {
    return this.eventsService.getEventRegistrations(id);
  }

  // ADMIN ONLY: Export event registrations CSV
  @Get(':id/registrations/csv')
  @UseGuards(AdminAuthGuard)
  async exportRegistrationsCsv(@Param('id') id: string, @Res() res: Response) {
    const { filename, csv } = await this.eventsService.getEventRegistrationsCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv);
  }

  // PUBLIC: Register an attendee for a published upcoming event
  @Post(':id/register')
  @HttpCode(201)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async register(@Param('id') id: string, @Body() dto: RegisterEventDto) {
    return this.eventsService.registerAttendee(id, dto);
  }
}
