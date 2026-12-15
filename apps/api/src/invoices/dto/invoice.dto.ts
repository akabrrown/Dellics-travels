import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export const INVOICE_CURRENCIES = ['GHS', 'USD', 'GBP', 'EUR'] as const;
export const INVOICE_ITEM_TYPES = [
  'FLIGHT',
  'HOTEL',
  'TOUR',
  'VISA_SERVICE',
  'SERVICE_FEE',
  'OTHER',
] as const;
export const PAYMENT_METHODS = [
  'CASH',
  'BANK_TRANSFER',
  'MOMO',
  'CARD',
] as const;

export class InvoiceItemDto {
  @IsOptional()
  @IsString()
  @IsIn(INVOICE_ITEM_TYPES)
  itemType?: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsOptional()
  @IsString()
  passengerName?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice: number;

  @IsOptional()
  @IsString()
  airline?: string;

  @IsOptional()
  @IsString()
  route?: string;

  @IsOptional()
  @IsString()
  travelDate?: string;

  @IsOptional()
  @IsString()
  ticketNumber?: string;
}

export class TaxLineDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  rate: number;
}

export class CreateInvoiceDto {
  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsDateString()
  dueDate: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsString()
  @IsNotEmpty()
  customerName: string;

  @IsOptional()
  @ValidateIf((o) => o.customerEmail !== undefined && o.customerEmail !== '')
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  customerAddress?: string;

  @IsOptional()
  @IsString()
  partnerId?: string;

  @IsOptional()
  @IsString()
  bookingReference?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ticketNumbers?: string[];

  @IsOptional()
  @IsString()
  @IsIn(INVOICE_CURRENCIES)
  currency?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaxLineDto)
  taxLines?: TaxLineDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items: InvoiceItemDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  @IsIn(['DRAFT', 'SENT'])
  status?: 'DRAFT' | 'SENT';
}

export class UpdateInvoiceDto {
  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  customerName?: string;

  @IsOptional()
  @ValidateIf((o) => o.customerEmail !== undefined && o.customerEmail !== '')
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  customerAddress?: string;

  @IsOptional()
  @IsString()
  partnerId?: string;

  @IsOptional()
  @IsString()
  bookingReference?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ticketNumbers?: string[];

  @IsOptional()
  @IsString()
  @IsIn(INVOICE_CURRENCIES)
  currency?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaxLineDto)
  taxLines?: TaxLineDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  @IsIn(['DRAFT', 'SENT'])
  status?: 'DRAFT' | 'SENT';
}

export class RecordPaymentDto {
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsString()
  @IsIn(PAYMENT_METHODS)
  method: string;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class VoidInvoiceDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}
