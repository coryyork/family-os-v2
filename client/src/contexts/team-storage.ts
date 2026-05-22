export const LEGACY_KEY = "selectedTeamId";
export const perCompanyKey = (companyId: string) => `selectedTeamId:${companyId}`;

export function readStoredTeamId(companyId: string | null | undefined): string {
  if (!companyId) return "";
  try {
    const scoped = localStorage.getItem(perCompanyKey(companyId));
    if (scoped !== null) return scoped;
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      localStorage.setItem(perCompanyKey(companyId), legacy);
      localStorage.removeItem(LEGACY_KEY);
      return legacy;
    }
  } catch {
    // ignore storage failures
  }
  return "";
}
