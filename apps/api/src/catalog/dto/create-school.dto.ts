export class CreateCatalogSchoolDto {
  name: string;
  country?: string;
  location?: string;
  city?: string;
  level?: string;
  flag?: string;
  programs_count?: number;
  tuition?: string;
  popular_programs?: string[];
  programmes?: string[] | string;
  applicationFee?: string;
  application_fee?: string;
  intake?: string;
  ranking?: string;
  scholarshipCoverage?: string;
  scholarship_coverage?: string;
  badges?: {
    highJobDemand?: boolean;
    noVisaCap?: boolean;
    loans?: boolean;
    prime?: boolean;
    top?: boolean;
    popular?: boolean;
    fastAcceptance?: boolean;
    [key: string]: any;
  };
}
