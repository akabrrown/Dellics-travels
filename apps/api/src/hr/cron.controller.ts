import { Controller, Get, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { HrAttendanceService } from './hr-attendance.service';

@Controller('cron')
export class CronController {
  constructor(private readonly hrAttendance: HrAttendanceService) {}

  private assertCronSecret(authHeader?: string, cronSecretHeader?: string) {
    const expected = process.env.CRON_SECRET;
    if (!expected) {
      throw new UnauthorizedException('CRON_SECRET is not configured on the server.');
    }
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const provided = bearer || cronSecretHeader?.trim() || '';
    if (!provided || provided !== expected) {
      throw new UnauthorizedException('Invalid cron secret.');
    }
  }

  @Get('attendance-reminders')
  async attendanceRemindersGet(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronSecretHeader?: string,
  ) {
    this.assertCronSecret(authHeader, cronSecretHeader);
    return this.hrAttendance.runAttendanceReminders();
  }

  @Post('attendance-reminders')
  async attendanceRemindersPost(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronSecretHeader?: string,
  ) {
    this.assertCronSecret(authHeader, cronSecretHeader);
    return this.hrAttendance.runAttendanceReminders();
  }

  @Get('attendance-midnight')
  async attendanceMidnightGet(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronSecretHeader?: string,
  ) {
    this.assertCronSecret(authHeader, cronSecretHeader);
    return this.hrAttendance.runAttendanceMidnight();
  }

  @Post('attendance-midnight')
  async attendanceMidnightPost(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronSecretHeader?: string,
  ) {
    this.assertCronSecret(authHeader, cronSecretHeader);
    return this.hrAttendance.runAttendanceMidnight();
  }

  @Get('document-reminders')
  async documentRemindersGet(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronSecretHeader?: string,
  ) {
    this.assertCronSecret(authHeader, cronSecretHeader);
    return this.hrAttendance.runDocumentReminders();
  }

  @Post('document-reminders')
  async documentRemindersPost(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronSecretHeader?: string,
  ) {
    this.assertCronSecret(authHeader, cronSecretHeader);
    return this.hrAttendance.runDocumentReminders();
  }
}
