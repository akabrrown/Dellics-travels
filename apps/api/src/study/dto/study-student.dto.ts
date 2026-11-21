import {
  IsString,
  IsEmail,
  IsOptional,
  IsBoolean,
  IsNotEmpty,
  ValidateIf,
  Equals,
  IsNumber,
} from 'class-validator';

export class SendCodeDto {
  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;

  @IsOptional()
  @IsString()
  name?: string;
}

export class VerifyCodeDto {
  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;

  @IsNotEmpty({ message: 'Verification code is required' })
  @IsString()
  code: string;
}

export class StudentSignupDto {
  @IsNotEmpty({ message: 'First name is required' })
  @IsString({ message: 'First name must be a string' })
  firstName: string;

  @IsNotEmpty({ message: 'Last name is required' })
  @IsString({ message: 'Last name must be a string' })
  lastName: string;

  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsNotEmpty({ message: 'Password is required' })
  @IsString({ message: 'Password must be a string' })
  password: string;

  @IsOptional()
  @IsString()
  confirmPassword?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsBoolean()
  isUnder18?: boolean;

  @ValidateIf((o: StudentSignupDto) => o.isUnder18 === true)
  @IsNotEmpty({ message: 'Parent or legal guardian name is required for applicants under 18' })
  @IsString({ message: 'Parent or legal guardian name must be a string' })
  parentName?: string;

  @ValidateIf((o: StudentSignupDto) => o.isUnder18 === true)
  @IsNotEmpty({ message: 'Parent or legal guardian email is required for applicants under 18' })
  @IsEmail({}, { message: 'A valid parent or legal guardian email is required for applicants under 18' })
  parentEmail?: string;

  @ValidateIf((o: StudentSignupDto) => o.isUnder18 === true)
  @Equals(true, { message: 'Parental or legal guardian consent is required for applicants under 18' })
  parentConsent?: boolean;
}

export class StudentLoginDto {
  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;

  @IsNotEmpty({ message: 'Password is required' })
  @IsString({ message: 'Password must be a string' })
  password: string;

  @IsOptional()
  @IsString()
  confirmPassword?: string;

  @IsOptional()
  @IsString()
  code?: string;
}

export class StudentForgotPasswordDto {
  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;
}

export class StudentResetPasswordDto {
  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;

  @IsNotEmpty({ message: 'Reset token is required' })
  @IsString()
  token: string;

  @IsNotEmpty({ message: 'New password is required' })
  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  confirmPassword?: string;
}

export class StudentOnboardingDto {
  @IsNotEmpty({ message: 'Email address is required' })
  @IsEmail({}, { message: 'A valid email address is required' })
  email: string;

  @IsOptional()
  profile?: any;
}

export class CreatePastQuestionDto {
  @IsNotEmpty()
  @IsString()
  exam: string;

  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsNumber()
  year?: number;

  @IsNotEmpty()
  @IsString()
  file_url: string;

  @IsOptional()
  @IsString()
  resource_type?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdatePastQuestionDto {
  @IsOptional()
  @IsString()
  exam?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsNumber()
  year?: number;

  @IsOptional()
  @IsString()
  file_url?: string;

  @IsOptional()
  @IsString()
  resource_type?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateStudentTestDto {
  @IsNotEmpty()
  @IsString()
  test_type: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  test_date?: string;

  @IsOptional()
  @IsString()
  score?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}

export class UpdateStudentTestDto {
  @IsOptional()
  @IsString()
  test_type?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  test_date?: string;

  @IsOptional()
  @IsString()
  score?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}
