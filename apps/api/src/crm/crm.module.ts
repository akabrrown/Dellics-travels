import { Module } from '@nestjs/common';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { EnquiriesService } from './enquiries.service';
import { RolesModule } from '../roles/roles.module';
import { AttachmentsModule } from '../attachments/attachments.module';

@Module({
  imports: [RolesModule, AttachmentsModule],
  controllers: [CrmController],
  providers: [CrmService, EnquiriesService],
  exports: [CrmService, EnquiriesService],
})
export class CrmModule {}
