import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { INVOICE_CURRENCIES, PAYMENT_METHODS } from '../../invoices/dto/invoice.dto';
import { AttachmentDto } from '../../invoices/dto/receipt.dto';

export class CreateFinanceEntryDto {
  @IsString()
  @IsIn(['INCOME', 'EXPENSE'])
  entryType: 'INCOME' | 'EXPENSE';

  @IsString()
  @IsNotEmpty()
  category: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsOptional()
  @IsString()
  vendorOrPayer?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  @IsIn(INVOICE_CURRENCIES)
  currency?: string;

  @IsOptional()
  @IsString()
  @IsIn(PAYMENT_METHODS)
  method?: string;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsDateString()
  entryDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];
}

export class UpdateFinanceEntryDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  category?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  description?: string;

  @IsOptional()
  @IsString()
  vendorOrPayer?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @IsString()
  @IsIn(INVOICE_CURRENCIES)
  currency?: string;

  @IsOptional()
  @IsString()
  @IsIn(PAYMENT_METHODS)
  method?: string;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsDateString()
  entryDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];
}

export class VoidFinanceEntryDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}
