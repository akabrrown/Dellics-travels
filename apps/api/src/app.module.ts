import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { SearchModule } from './search/search.module';
import { BookingModule } from './booking/booking.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { CarsModule } from './cars/cars.module';
import { PaymentsModule } from './payments/payments.module';
import { EsimModule } from './esim/esim.module';
import { HotelsModule } from './hotels/hotels.module';
import { InquiriesModule } from './inquiries/inquiries.module';
import { ToursModule } from './tours/tours.module';
import { RolesModule } from './roles/roles.module';
import { ReviewsModule } from './reviews/reviews.module';
import { CacheModule } from './cache/cache.module';
import { ZohoModule } from './zoho/zoho.module';
import { CrmModule } from './crm/crm.module';
import { StudyModule } from './study/study.module';
import { HotelDumpModule } from './hotel-dump/hotel-dump.module';
import { ConsultationsModule } from './consultations/consultations.module';
import { CatalogModule } from './catalog/catalog.module';
import { EventsModule } from './events/events.module';
import { PartnersModule } from './partners/partners.module';
import { InvoicesModule } from './invoices/invoices.module';
import { FinanceModule } from './finance/finance.module';
import { AttachmentsModule } from './attachments/attachments.module';
import { VisaModule } from './visa/visa.module';
import { HrModule } from './hr/hr.module';
import { SalesModule } from './sales/sales.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    CacheModule,
    PrismaModule,
    AuthModule,
    SearchModule,
    BookingModule,
    WebhooksModule,
    CarsModule,
    PaymentsModule,
    EsimModule,
    HotelsModule,
    InquiriesModule,
    ToursModule,
    RolesModule,
    ReviewsModule,
    ZohoModule,
    CrmModule,
    StudyModule,
    HotelDumpModule,
    ConsultationsModule,
    CatalogModule,
    EventsModule,
    HrModule,
    SalesModule,
    PartnersModule,
    InvoicesModule,
    FinanceModule,
    AttachmentsModule,
    VisaModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
