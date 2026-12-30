import { Module } from '@nestjs/common';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { EnquiriesService } from './enquiries.service';
import { TourPackagesController } from './tour-packages.controller';
import { TourPackagesService } from './tour-packages.service';
import { RolesModule } from '../roles/roles.module';
import { AttachmentsModule } from '../attachments/attachments.module';

@Module({
  imports: [RolesModule, AttachmentsModule],
  controllers: [CrmController, TourPackagesController],
  providers: [CrmService, EnquiriesService, TourPackagesService],
  exports: [CrmService, EnquiriesService, TourPackagesService],
})
export class CrmModule {}
