import { beforeEach, describe, expect, it } from 'vitest';
import { createLocalAccountActions } from '../preview/ux/local-account-actions';

let state: any;
const user = { id: 'family', role: 'family' };
function actions() {
  return createLocalAccountActions({ user, currentState: () => state,
    setState: update => { state = JSON.parse(JSON.stringify(update(state))); },
    access: patientId => { if (patientId !== 'child' || state.previewAccessWithdrawn?.['family:child']) throw new Error('No access'); } });
}
beforeEach(() => {
  state = { users: [user], patients: [{ id: 'child' }, { id: 'other' }], notificationPreferences: [],
    personalisedGoals: [{ patientId: 'child', title: 'Our goal' }, { patientId: 'other', title: 'Private goal' }],
    measurementSessions: [{ patientId: 'child', contributorId: 'family', id: 'own' }, { patientId: 'child', contributorId: 'teacher', id: 'other-response' }],
    reviewReports: [
      { patientId: 'child', id: 'shared', audience: 'family', status: 'approved', sharingStatus: 'shared' },
      { patientId: 'child', id: 'draft', audience: 'family', status: 'draft', sharingStatus: 'shared' },
      { patientId: 'child', id: 'clinical', audience: 'clinician', status: 'approved', sharingStatus: 'shared' },
      { patientId: 'child', id: 'revoked', audience: 'family', status: 'approved', sharingStatus: 'shared', revokedAt: '2026-12-01' },
    ] };
});
describe('Local checkpoint account actions', () => {
  it('persists profile and preferences without accepting role changes or claiming SMS delivery', async () => {
    await actions().updateOwnProfile({ displayName: 'Family reviewer', phone: 'test', role: 'clinician' });
    expect(state.users[0]).toMatchObject({ role: 'family', displayName: 'Family reviewer' });
    await actions().setNotificationPreferences({ preferredChannel: 'email', optionalReminders: false, emailEnabled: false, timezone: 'Australia/Melbourne' });
    expect(state.notificationPreferences[0]).toMatchObject({ localOnly: true, timezone: 'Australia/Melbourne', optionalRemindersEnabled: false, smsAvailable: false });
    await expect(actions().requestSmsContactVerification()).rejects.toThrow('No code has been sent');
  });
  it('exports only the selected child, shared family reports and own questionnaire responses', async () => {
    const data = await actions().exportPatientRecord('child');
    expect(data.records.personalisedGoals).toHaveLength(1);
    expect(data.records.reviewReports.map((item: any) => item.id)).toEqual(['shared']);
    expect(data.records.measurementSessions.map((item: any) => item.id)).toEqual(['own']);
    expect(state.auditEvents.at(-1).action).toBe('record.exported');
    await expect(actions().exportPatientRecord('other')).rejects.toThrow('No access');
  });
  it('preserves decisions and enforces withdrawn export and patient access', async () => {
    await actions().recordConsentEvent({ patientId: 'child', purpose: 'data_export', decision: 'withdrawn' });
    await expect(actions().exportPatientRecord('child')).rejects.toThrow('withdrawn');
    await actions().recordConsentEvent({ patientId: 'child', purpose: 'data_export', decision: 'granted' });
    expect((await actions().exportPatientRecord('child')).patient.id).toBe('child');
    await actions().recordConsentEvent({ patientId: 'child', purpose: 'care_team_access', decision: 'withdrawn' });
    await expect(actions().exportPatientRecord('child')).rejects.toThrow('No access');
    expect(state.localConsentEvents).toHaveLength(3);
  });
  it('records cancellable local closure requests without deleting records', async () => {
    const id = await actions().requestAccountClosure('Review request');
    await expect(actions().requestAccountClosure('Duplicate')).rejects.toThrow('already');
    await actions().cancelAccountClosureRequest(id);
    expect(state.accountClosureRequests[0].status).toBe('cancelled');
    expect(state.personalisedGoals).toHaveLength(2);
  });
});
