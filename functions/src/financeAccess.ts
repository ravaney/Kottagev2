import type { EventIdentity } from './financeCore';

type Claims = Record<string, unknown>;
const normalize = (value: string) => value.toLowerCase().replace(/\./g, '').replace(/^saint /, 'st ').trim();
const verifiedRegionParishes: Record<string, string[]> = {
  'western jamaica': ['hanover', 'st james', 'westmoreland'],
  'jamaica north coast': ['trelawny', 'st ann'],
  'south coast': ['st elizabeth', 'manchester', 'clarendon', 'st catherine'],
  'capital': ['kingston'],
};
const array = (value: unknown): string[] => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
export function financeAccess(claims: Claims) {
  const employee = claims.isEmployee === true && claims.isActive !== false;
  const superAdmin = employee && claims.role === 'super_admin';
  const admin = employee && claims.role === 'admin';
  const permissions = array(claims.permissions);
  const view = superAdmin || (admin && (claims.canAccessFinancials === true || permissions.includes('read_financials')));
  const national = superAdmin || (admin && claims.territorialAccess === 'national');
  const parishes = new Set([
    ...array(claims.assignedParishes).map(normalize),
    ...array(claims.assignedRegions).flatMap(region => verifiedRegionParishes[normalize(region)] || []),
  ]);
  const organizers = new Set(array(claims.assignedOrganizerIds));
  return {
    view, national, superAdmin,
    operational: superAdmin || admin,
    export: view && (superAdmin || claims.canViewReports === true || permissions.includes('generate_reports')),
    payout: view && (superAdmin || claims.canProcessPayouts === true || permissions.includes('process_payouts')),
    refund: view && (superAdmin || permissions.includes('refund_payments')),
    eligible(event: EventIdentity) {
      return national || parishes.has(normalize(event.parish)) || organizers.has(event.organizerId);
    },
  };
}

