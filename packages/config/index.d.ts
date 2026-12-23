export interface DellicsSharedConfig {
  readonly iataNumber?: string;
  readonly accreditationLabel: string;
  readonly hq: {
    readonly address: string;
    readonly postalAddress: string;
    readonly addressParts: {
      readonly street: string;
      readonly city: string;
      readonly region: string;
      readonly country: string;
      readonly countryCode: string;
    };
    readonly coordinates: {
      readonly lat: string;
      readonly lng: string;
    };
    readonly maps: {
      readonly embedUrl: string;
      readonly directionsUrl: string;
      readonly appleMapsUrl: string;
    };
  };
  readonly phones: {
    readonly primary: string;
    readonly primaryRaw: string;
    readonly whatsappNumber: string;
    readonly whatsappUrl: string;
    readonly visaCompliance: string;
    readonly visaComplianceRaw: string;
  };
  readonly emails: {
    readonly travelsInfo: string;
    readonly consultInfo: string;
    readonly consultAdmissions: string;
    readonly consultSupport: string;
    readonly consultPartnerships: string;
  };
}

export type CatalogBadgeKey =
  | "topRanked"
  | "featured"
  | "popular"
  | "fastAcceptance"
  | "highJobDemand"
  | "scholarshipsAvailable"
  | "loansAvailable"
  | "noVisaCap"
  | "postStudyWorkVisa"
  | "affordableTuition"
  | "noApplicationFee"
  | "englishTestWaiver"
  | "stemProgrammes"
  | "onlineHybrid"
  | "applicationsOpen"
  | "accommodationAvailable";

export type CatalogBadgeIconName =
  | "Trophy"
  | "Sparkles"
  | "Heart"
  | "Zap"
  | "Briefcase"
  | "GraduationCap"
  | "Landmark"
  | "Globe"
  | "Plane"
  | "BadgeDollarSign"
  | "Tag"
  | "Languages"
  | "FlaskConical"
  | "Laptop"
  | "CalendarCheck"
  | "Home";

export type CatalogBadgeColor =
  | "amber"
  | "orange"
  | "rose"
  | "emerald"
  | "blue"
  | "violet"
  | "teal"
  | "sky"
  | "indigo"
  | "green"
  | "cyan"
  | "fuchsia"
  | "slate"
  | "purple"
  | "lime"
  | "yellow";

export interface CatalogBadgeDefinition {
  readonly key: CatalogBadgeKey;
  readonly label: string;
  readonly icon: CatalogBadgeIconName;
  readonly color: CatalogBadgeColor;
}

export type CatalogBadgesMap = Record<CatalogBadgeKey, boolean>;

export type PermissionCategory =
  | "Core"
  | "Content & Commerce"
  | "Operations & Support"
  | "Finance & System"
  | "Invoices"
  | "Travel Partners"
  | "Administration"
  | "Consult";

export interface SharedPermissionDefinition {
  readonly key: string;
  readonly label: string;
  readonly category: PermissionCategory;
  readonly description: string;
}

export declare const DELLICS_SHARED: DellicsSharedConfig;
export declare const CATALOG_BADGES: readonly CatalogBadgeDefinition[];
export declare const PERMISSION_CATALOG: readonly SharedPermissionDefinition[];
export declare const LEGACY_BADGE_MAP: Readonly<Record<string, CatalogBadgeKey>>;
export declare function createEmptyCatalogBadges(): CatalogBadgesMap;
export declare function normalizeCatalogBadges(
  raw?: Record<string, unknown> | null
): CatalogBadgesMap;
export declare function getActiveCatalogBadges(
  raw?: Record<string, unknown> | null
): CatalogBadgeDefinition[];
