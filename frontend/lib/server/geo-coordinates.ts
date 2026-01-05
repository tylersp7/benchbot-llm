// Minimal lookup for common US state codes; extend as needed.
const STATE_CENTER: Record<string, { lat: number; lng: number }> = {
  AL: { lat: 32.7794, lng: -86.8287 },
  AK: { lat: 64.0685, lng: -152.2782 },
  AZ: { lat: 34.2744, lng: -111.6602 },
  AR: { lat: 34.8938, lng: -92.4426 },
  CA: { lat: 37.1841, lng: -119.4696 },
  CO: { lat: 38.9972, lng: -105.5478 },
  CT: { lat: 41.6219, lng: -72.7273 },
  DE: { lat: 38.9896, lng: -75.505 },
  FL: { lat: 28.6305, lng: -82.4497 },
  GA: { lat: 32.6415, lng: -83.4426 },
  HI: { lat: 20.2927, lng: -156.3737 },
  ID: { lat: 44.3509, lng: -114.613 },
  IL: { lat: 40.0417, lng: -89.1965 },
  IN: { lat: 39.8942, lng: -86.2816 },
  IA: { lat: 42.0751, lng: -93.496 },
  KS: { lat: 38.4937, lng: -98.3804 },
  KY: { lat: 37.5347, lng: -85.3021 },
  LA: { lat: 31.0689, lng: -91.9968 },
  ME: { lat: 45.3695, lng: -69.2428 },
  MD: { lat: 39.055, lng: -76.7909 },
  MA: { lat: 42.2596, lng: -71.8083 },
  MI: { lat: 44.3467, lng: -85.4102 },
  MN: { lat: 46.2807, lng: -94.3053 },
  MS: { lat: 32.7364, lng: -89.6678 },
  MO: { lat: 38.3566, lng: -92.458 },
  MT: { lat: 47.0527, lng: -109.6333 },
  NE: { lat: 41.5378, lng: -99.7951 },
  NV: { lat: 39.3289, lng: -116.6312 },
  NH: { lat: 43.6805, lng: -71.5811 },
  NJ: { lat: 40.1907, lng: -74.6728 },
  NM: { lat: 34.4071, lng: -106.1126 },
  NY: { lat: 42.9538, lng: -75.5268 },
  NC: { lat: 35.5557, lng: -79.3877 },
  ND: { lat: 47.4501, lng: -100.4659 },
  OH: { lat: 40.2862, lng: -82.7937 },
  OK: { lat: 35.5889, lng: -97.4943 },
  OR: { lat: 43.9336, lng: -120.5583 },
  PA: { lat: 40.8781, lng: -77.7996 },
  RI: { lat: 41.6762, lng: -71.5562 },
  SC: { lat: 33.9169, lng: -80.8964 },
  SD: { lat: 44.4443, lng: -100.2263 },
  TN: { lat: 35.858, lng: -86.3505 },
  TX: { lat: 31.4757, lng: -99.3312 },
  UT: { lat: 39.3055, lng: -111.6703 },
  VT: { lat: 44.0687, lng: -72.6658 },
  VA: { lat: 37.5215, lng: -78.8537 },
  WA: { lat: 47.3826, lng: -120.4472 },
  WV: { lat: 38.6409, lng: -80.6227 },
  WI: { lat: 44.6243, lng: -89.9941 },
  WY: { lat: 42.9957, lng: -107.5512 },
};

export function geoToLatLng(
  geoType: string,
  geoCode: string
): { lat?: number; lng?: number } {
  if (geoType === "state") {
    const coords = STATE_CENTER[geoCode.toUpperCase()];
    if (coords) return coords;
  }
  // Basic FIPS-based mapping: use state center and slight jitter for county/zip if code starts with state FIPS
  if (
    (geoType === "county" || geoType === "zip") &&
    /^[0-9]{5}$/.test(geoCode)
  ) {
    const fipsState = geoCode.slice(0, 2);
    const state = FIPS_STATE[fipsState];
    if (state) {
      const base = STATE_CENTER[state];
      if (base) {
        const jitter = (seed: string) => {
          const n = parseInt(seed, 10) % 100;
          return n / 1000 - 0.05; // -0.05..0.05 degrees
        };
        return {
          lat: base.lat + jitter(geoCode.slice(2)),
          lng: base.lng + jitter(geoCode.slice(3)),
        };
      }
    }
  }
  return {};
}

// Minimal FIPS → state code mapping
const FIPS_STATE: Record<string, keyof typeof STATE_CENTER> = {
  "01": "AL",
  "02": "AK",
  "04": "AZ",
  "05": "AR",
  "06": "CA",
  "08": "CO",
  "09": "CT",
  "10": "DE",
  "11": "DC",
  "12": "FL",
  "13": "GA",
  "15": "HI",
  "16": "ID",
  "17": "IL",
  "18": "IN",
  "19": "IA",
  "20": "KS",
  "21": "KY",
  "22": "LA",
  "23": "ME",
  "24": "MD",
  "25": "MA",
  "26": "MI",
  "27": "MN",
  "28": "MS",
  "29": "MO",
  "30": "MT",
  "31": "NE",
  "32": "NV",
  "33": "NH",
  "34": "NJ",
  "35": "NM",
  "36": "NY",
  "37": "NC",
  "38": "ND",
  "39": "OH",
  "40": "OK",
  "41": "OR",
  "42": "PA",
  "44": "RI",
  "45": "SC",
  "46": "SD",
  "47": "TN",
  "48": "TX",
  "49": "UT",
  "50": "VT",
  "51": "VA",
  "53": "WA",
  "54": "WV",
  "55": "WI",
  "56": "WY",
};
