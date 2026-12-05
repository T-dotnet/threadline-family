import { describe, it, expect } from 'vitest';
import { initialDemoState } from '../src/data/fixtures';
import { seedEvidenceExamples } from '../preview/ux/evidence-examples';
import { seedElliotFamily } from '../preview/ux/elliot-family';
import { seedLongitudinalPatient } from '../preview/ux/longitudinal-patient';
import { seedElliotResultsAndReviews } from '../preview/ux/elliot-results-reviews';
function base() { const s=structuredClone(initialDemoState); seedEvidenceExamples(s,'ux-client-anika'); return s; }
describe('Elliot family fixture',()=>{
 it('matches clinician records and preserves existing records',()=>{
  const s=base(),before=structuredClone(s),reference=base();
  seedLongitudinalPatient(reference,'ux-clinician');seedElliotResultsAndReviews(reference,'ux-clinician');
  expect(seedElliotFamily(s)).toBe(true);
  for(const [key,value] of Object.entries(reference)) if(Array.isArray(value)) {
   const expected=value.filter((r:any)=>r.patientId==='ux-client-elliot');
   expect((s as any)[key].filter((r:any)=>r.patientId==='ux-client-elliot'&&r.id!=='elliot-preview-family')).toEqual(expected);
  }
  for(const [key,value] of Object.entries(before)) if(Array.isArray(value)) for(const row of value) expect((s as any)[key]).toContainEqual(row);
  expect(s.measurementResults.filter(r=>r.patientId==='ux-client-elliot')).toHaveLength(12);
 });
 it('does not duplicate data or replace later family edits',()=>{const s=base();seedElliotFamily(s);s.patients.find(p=>p.id==='ux-client-elliot')!.givenName='Edited';const saved=structuredClone(s);expect(seedElliotFamily(s)).toBe(false);expect(s).toEqual(saved);});
});
