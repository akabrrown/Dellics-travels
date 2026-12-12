import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { IsNotDisposableEmail } from '../common/validators/is-not-disposable-email.validator';

export interface PermissionDefinition {
  key: string;
  label: string;
  category: string;
  description: string;
}

export interface AdminRole {
  id: string;
  title: string;
  description: string;
  badgeColor: string;
  isCustom: boolean;
  permissions: Record<string, boolean>;
}

export interface AdminTeamMember {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleTitle: string;
  status: 'ACTIVE' | 'INVITED' | 'DEACTIVATED';
  otpEnabled: boolean;
  mustChangePassword: boolean;
  lastLogin: string;
  lastLoginAt?: string | null;
}

export class CreateRoleDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  badgeColor?: string;

  @IsObject()
  permissions: Record<string, boolean>;
}

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  badgeColor?: string;

  @IsOptional()
  @IsObject()
  permissions?: Record<string, boolean>;

  @IsOptional()
  @IsBoolean()
  isCustom?: boolean;
}

export class InviteTeamMemberDto {
  @IsString()
  name: string;

  @IsEmail()
  @IsNotDisposableEmail()
  email: string;

  @IsString()
  roleId: string;

  @IsOptional()
  @IsIn(['invite', 'temp_password'])
  mode?: 'invite' | 'temp_password';

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Temporary password must be at least 8 characters.' })
  tempPassword?: string;
}

export class ResetMemberPasswordDto {
  @IsIn(['link', 'temp_password'])
  mode: 'link' | 'temp_password';

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Temporary password must be at least 8 characters.' })
  tempPassword?: string;
}

export class UpdateMemberStatusDto {
  @IsIn(['ACTIVE', 'DEACTIVATED'])
  status: 'ACTIVE' | 'DEACTIVATED';
}
