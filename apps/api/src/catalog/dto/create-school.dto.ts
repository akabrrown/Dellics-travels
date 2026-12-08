import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsArray,
  IsObject,
  IsIn,
} from 'class-validator';

export class CreateCatalogSchoolDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  level?: string;

  @IsOptional()
  @IsString()
  flag?: string;

  @IsOptional()
  @IsNumber()
  programs_count?: number;

  @IsOptional()
  @IsString()
  tuition?: string;

  @IsOptional()
  @IsArray()
  popular_programs?: string[];

  @IsOptional()
  programmes?: any;

  @IsOptional()
  @IsString()
  applicationFee?: string;

  @IsOptional()
  @IsString()
  application_fee?: string;

  @IsOptional()
  @IsString()
  intake?: string;

  @IsOptional()
  @IsString()
  ranking?: string;

  @IsOptional()
  @IsString()
  scholarshipCoverage?: string;

  @IsOptional()
  @IsString()
  scholarship_coverage?: string;

  @IsOptional()
  @IsObject()
  badges?: Record<string, any>;

  @IsOptional()
  @IsIn(['', 'High', 'Moderate', 'Low'])
  successChance?: string;

  @IsOptional()
  @IsIn(['', 'High', 'Moderate', 'Low'])
  success_chance?: string;
}
