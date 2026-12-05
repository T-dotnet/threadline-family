const instrumentNames: Record<string, string> = {
  swan: "SWAN",
  "snap-5": "SNAP-5",
  "rcads-25-youth": "RCADS-25 Youth",
  "rcads-25-caregiver": "RCADS-25 Caregiver",
  "wfirs-p": "WFIRS-P",
  "cgi-s": "CGI-S",
  "cgi-i": "CGI-I",
};

const scoreNames: Record<string, string> = {
  swan_domain_mean: "domain mean",
  rcads25_raw_tscore: "raw score and T-score",
  clinician_entered_rating: "clinician rating",
};

export function instrumentName(value: string): string {
  return instrumentNames[value.toLowerCase()] ?? titleCase(value);
}

export function scoreMethodName(value: string): string {
  return scoreNames[value.toLowerCase()] ?? titleCase(value);
}

export function roleName(value: string): string {
  const roles: Record<string, string> = { parent: "Caregiver", child: "Youth", teacher: "Teacher", clinician: "Clinician", family: "Family" };
  return roles[value.toLowerCase()] ?? titleCase(value);
}

export function titleCase(value: string): string {
  return value.replaceAll("_", " ").replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Display scores consistently without inventing precision or changing stored values. */
export function formatMeasurementValue(value: number): string {
  return new Intl.NumberFormat("en-AU", { maximumFractionDigits: 2 }).format(value);
}
