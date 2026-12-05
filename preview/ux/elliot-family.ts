import { seedLongitudinalPatient } from './longitudinal-patient';
import { seedElliotResultsAndReviews } from './elliot-results-reviews';
/** Add the clinician 5198 fixture once, preserving all existing family records. */
export function seedElliotFamily(state: any): boolean {
 if (state.patients.some((p: any) => p.id === 'ux-client-elliot')) return false;
 seedLongitudinalPatient(state, 'ux-clinician');
 seedElliotResultsAndReviews(state, 'ux-clinician');
 state.relationships.push({id:'elliot-preview-family',patientId:'ux-client-elliot',userId:'ux-family',displayName:'Local family reviewer',role:'guardian',status:'active',createdAt:'2025-06-12T00:00:00Z'});
 return true;
}
export const familyPreviewPatientIds = ['ux-client-anika', 'ux-client-elliot'];
