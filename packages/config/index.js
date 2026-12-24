const data = require("./company.json");
const CATALOG_BADGES = require("./badges.json");
const PERMISSION_CATALOG = require("./permissions.json");

const { lat, lng } = data.hq.coordinates;

const DELLICS_SHARED = {
  iataNumber: data.iataNumber || "",
  accreditationLabel: data.accreditationLabel || "IATA Accredited",
  hq: {
    ...data.hq,
    maps: {
      embedUrl: `https://www.google.com/maps?q=${lat},${lng}&output=embed`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
      appleMapsUrl: `https://maps.apple.com/?ll=${lat},${lng}&q=Dellics`,
    },
  },
  phones: data.phones,
  emails: data.emails,
};

/**
 * Legacy badge key aliases merged into the canonical badge keys so existing data is preserved
 * without duplicate "Prime" / "Top" / "Loans" badges.
 */
const LEGACY_BADGE_MAP = {
  top: "topRanked",
  topTier: "topRanked",
  "Top Tier": "topRanked",
  Top: "topRanked",
  prime: "featured",
  primePartner: "featured",
  "Prime Partner": "featured",
  Prime: "featured",
  loans: "loansAvailable",
  Loans: "loansAvailable",
};

function createEmptyCatalogBadges() {
  const result = {};
  for (const badge of CATALOG_BADGES) {
    result[badge.key] = false;
  }
  return result;
}

function normalizeCatalogBadges(raw) {
  const normalized = createEmptyCatalogBadges();
  if (!raw || typeof raw !== "object") {
    return normalized;
  }

  for (const [rawKey, value] of Object.entries(raw)) {
    if (!value) continue;
    const mappedKey = LEGACY_BADGE_MAP[rawKey] || rawKey;
    if (Object.prototype.hasOwnProperty.call(normalized, mappedKey)) {
      normalized[mappedKey] = true;
    }
  }

  return normalized;
}

function getActiveCatalogBadges(raw) {
  const normalized = normalizeCatalogBadges(raw);
  return CATALOG_BADGES.filter((badge) => Boolean(normalized[badge.key]));
}

module.exports = {
  DELLICS_SHARED,
  CATALOG_BADGES,
  PERMISSION_CATALOG,
  LEGACY_BADGE_MAP,
  createEmptyCatalogBadges,
  normalizeCatalogBadges,
  getActiveCatalogBadges,
};
