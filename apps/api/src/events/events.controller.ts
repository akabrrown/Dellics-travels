import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { EventsService } from './events.service';
import { CreateEventDto, UpdateEventDto, RegisterEventDto } from './dto/event.dto';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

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
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.manage')
  async getAdminEvents(@Query('format') format?: string) {
    return this.eventsService.getAdminEvents(format);
  }

  // ADMIN ONLY: Webinars list (virtual events)
  @Get('webinars')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.webinars.view')
  async getWebinars() {
    return this.eventsService.getAdminEvents('Virtual');
  }

  // ADMIN ONLY: Create webinar
  @Post('webinars')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.webinars.manage')
  async createWebinar(@Body() dto: CreateEventDto) {
    return this.eventsService.createEvent({ ...dto, format: 'Virtual' });
  }

  // ADMIN ONLY: Update webinar
  @Patch('webinars/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.webinars.manage')
  async updateWebinar(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.updateEvent(id, { ...dto, format: 'Virtual' });
  }

  // ADMIN ONLY: View webinar registrations
  @Get('webinars/:id/registrations')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.webinars.view')
  async getWebinarRegistrations(@Param('id') id: string) {
    return this.eventsService.getEventRegistrations(id);
  }

  // ADMIN ONLY: Export webinar registrations CSV
  @Get('webinars/:id/registrations/csv')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.webinars.view')
  async exportWebinarRegistrationsCsv(@Param('id') id: string, @Res() res: Response) {
    const { filename, csv } = await this.eventsService.getEventRegistrationsCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv);
  }

  // ADMIN ONLY: Email join link to all registrants
  @Post('webinars/:id/send-join-link')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.webinars.manage')
  async sendWebinarJoinLinks(@Param('id') id: string, @Req() req: any) {
    return this.eventsService.sendWebinarJoinLinks(id, req.user);
  }

  // ADMIN ONLY: Email join link (also accessible via /events/:id/send-join-link)
  @Post(':id/send-join-link')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.manage')
  async sendEventJoinLinks(@Param('id') id: string, @Req() req: any) {
    return this.eventsService.sendWebinarJoinLinks(id, req.user);
  }

  // ADMIN ONLY: Create event
  @Post()
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.manage')
  async createEvent(@Body() dto: CreateEventDto) {
    return this.eventsService.createEvent(dto);
  }

  // ADMIN ONLY: Update event details / publish status
  @Patch(':id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.manage')
  async updateEvent(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.updateEvent(id, dto);
  }

  // ADMIN ONLY: Delete event (cascades registrations)
  @Delete(':id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.delete')
  async deleteEvent(@Param('id') id: string) {
    return this.eventsService.deleteEvent(id);
  }

  // ADMIN ONLY: View event registrations
  @Get(':id/registrations')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.manage')
  async getRegistrations(@Param('id') id: string) {
    return this.eventsService.getEventRegistrations(id);
  }

  // ADMIN ONLY: Export event registrations CSV
  @Get(':id/registrations/csv')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.events.manage')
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
