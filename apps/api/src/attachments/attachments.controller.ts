import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { AttachmentsService } from './attachments.service';

@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('upload')
  @UseGuards(AdminAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  async upload(
    @UploadedFile()
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    @Query('entityType') entityType: string,
    @Query('entityId') entityId: string,
    @Req() req: any,
  ) {
    return this.attachmentsService.uploadFile(
      file,
      entityType,
      entityId || 'draft',
      req.user,
    );
  }

  @Get('download')
  async downloadLocal(
    @Query('id') id: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    const file = await this.attachmentsService.verifyAndReadLocalFile(
      id,
      exp,
      sig,
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${file.fileName.replace(/"/g, '')}"`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(file.buffer);
  }

  @Get(':id/signed-url')
  @UseGuards(AdminAuthGuard)
  async getSignedUrl(@Param('id') id: string, @Req() req: any) {
    return this.attachmentsService.getSignedUrl(id, req.user);
  }
}
