import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthTokenService } from '../auth/auth-token.service';

@Module({
  imports: [PrismaModule],
  controllers: [EventsController],
  providers: [EventsService, AuthTokenService],
  exports: [EventsService],
})
export class EventsModule {}
