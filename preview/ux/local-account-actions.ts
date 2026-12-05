// Persistent, origin-scoped actions for the offline checkpoint. No external service is called.
type Context = { currentState(): any; setState(update: (state: any) => any): void; user: any; access(patientId: string): void };
export function createLocalAccountActions({ currentState, setState, user, access }: Context) {
  function signedIn() { if (!user) throw new Error('Sign in to your local account first.'); }
  function audit(state: any, action: string, patientId?: string) {
    return [...(state.auditEvents ?? []), { id: crypto.randomUUID(), actorId: user.id, action, patientId, createdAt: new Date().toISOString(), details: { localOnly: true } }];
  }
  function record(collection: string, input: any) {
    signedIn(); const id = crypto.randomUUID();
    setState(state => ({ ...state, [collection]: [...(state[collection] ?? []), { ...input, id, userId: user.id, localOnly: true, createdAt: new Date().toISOString() }], auditEvents: audit(state, collection, input.patientId) }));
    return id;
  }
  return {
    async updateOwnProfile(input: any) {
      signedIn(); if (!input.displayName?.trim()) throw new Error('Enter your name.');
      // Explicit fields only: profile editing cannot change the account role or identity.
      const profile = { displayName: input.displayName.trim(), phone: String(input.phone ?? '') };
      setState(state => ({ ...state, previewProfiles: { ...state.previewProfiles, [user.id]: profile }, users: state.users.map((item: any) => item.id === user.id ? { ...item, ...profile } : item), auditEvents: audit(state, 'profile.updated') }));
    },
    async setNotificationPreferences(input: any) {
      signedIn();
      if (input.smsEnabled || input.preferredChannel !== 'email') throw new Error('SMS delivery requires the connected service. No message has been sent.');
      if (!['Australia/Sydney','Australia/Melbourne','Australia/Brisbane','Australia/Adelaide','Australia/Perth'].includes(input.timezone)) throw new Error('Choose a supported time zone.');
      setState(state => ({ ...state, notificationPreferences: [...state.notificationPreferences.filter((item: any) => item.userId !== user.id), { id: `local-preferences-${user.id}`, userId: user.id, preferredChannel: 'email', optionalRemindersEnabled: Boolean(input.optionalReminders), emailRemindersEnabled: Boolean(input.emailEnabled), smsRemindersEnabled: false, smsAvailable: false, emailAvailable: false, smsContactLast4: '', timezone: input.timezone, localOnly: true, suspended: false, upcomingDays: 3, updatedAt: new Date().toISOString() }], auditEvents: audit(state, 'preferences.updated') }));
    },
    async recordConsentEvent(input: any) {
      signedIn(); access(input.patientId);
      if (user.role !== 'family' || !['care_team_access','questionnaire_sharing','data_export'].includes(input.purpose) || !['granted','withdrawn'].includes(input.decision)) throw new Error('This authority decision is unavailable.');
      const id = crypto.randomUUID(), now = new Date().toISOString();
      setState(state => ({ ...state, localConsentEvents: [{ id, patient_id: input.patientId, subject_user_id: user.id, purpose: input.purpose, decision: input.decision, authority_basis: input.authorityBasis, occurred_at: now, supersedes_id: input.supersedesId, localOnly: true }, ...(state.localConsentEvents ?? [])], previewAccessWithdrawn: input.purpose === 'care_team_access' && input.decision === 'withdrawn' ? { ...state.previewAccessWithdrawn, [`${user.id}:${input.patientId}`]: true } : state.previewAccessWithdrawn, auditEvents: audit(state, 'authority.recorded', input.patientId) }));
      return id;
    },
    async exportPatientRecord(patientId: string) {
      signedIn(); access(patientId); const state = currentState();
      const authority = (state.localConsentEvents ?? []).find((item: any) => item.patient_id === patientId && item.subject_user_id === user.id && item.purpose === 'data_export');
      if (authority?.decision === 'withdrawn') throw new Error('Structured export authority has been withdrawn. Record authority before exporting.');
      const scoped = (key: string) => (state[key] ?? []).filter((item: any) => item.patientId === patientId);
      const records: Record<string, any> = {};
      for (const key of ['everydayObservations','strengthReflections','personalisedGoals','goalProgress','goalStatusEvents','measurementResults','measurementRequests','interventionEvents','careActivityRecords','sleepObservations','sleepDiaryEntries']) records[key] = structuredClone(scoped(key));
      records.measurementSessions = structuredClone(scoped('measurementSessions').filter((item: any) => item.contributorId === user.id));
      records.reviewReports = structuredClone(scoped('reviewReports').filter((item: any) => item.audience === 'family' && item.status === 'approved' && item.sharingStatus === 'shared' && !item.revokedAt));
      records.documentManifest = scoped('patientDocuments').map(({ id, title, originalFilename, mimeType, byteLength, contentSha256, sourceDate }: any) => ({ id, title, originalFilename, mimeType, byteLength, contentSha256, sourceDate }));
      const payload = { schemaVersion: '1.0', localOnly: true, syntheticOnly: true, exportedAt: new Date().toISOString(), patient: structuredClone(state.patients.find((item: any) => item.id === patientId)), records };
      setState(latest => ({ ...latest, auditEvents: audit(latest, 'record.exported', patientId) }));
      return payload;
    },
    async requestAccountClosure(reason: string) {
      signedIn(); if ((currentState().accountClosureRequests ?? []).some((item: any) => item.userId === user.id && item.status === 'pending')) throw new Error('A closure request is already recorded.');
      return record('accountClosureRequests', { reason, status: 'pending', requestedAt: new Date().toISOString(), resolvedAt: null });
    },
    async cancelAccountClosureRequest(id: string) {
      signedIn();
      setState(state => {
        if (!(state.accountClosureRequests ?? []).some((item: any) => item.id === id && item.userId === user.id && item.status === 'pending')) throw new Error('This pending request is unavailable.');
        return { ...state, accountClosureRequests: state.accountClosureRequests.map((item: any) => item.id === id ? { ...item, status: 'cancelled', resolvedAt: new Date().toISOString() } : item), auditEvents: audit(state, 'closure.cancelled') };
      });
    },
    async requestClinicianConnection(patientId: string, email: string, sharingScope: any) {
      signedIn(); access(patientId);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid clinician email.');
      return record('careModeTransitions', { patientId, requestedClinicianEmail: email, sharingScope, fromMode: 'family_independent', toMode: 'clinician_connected', status: 'requested', requestedAt: new Date().toISOString(), preservationSnapshot: { localOnly: true } });
    },
    async createSupportRequest(input: any) { return record('localSupportRequests', input); },
    async requestDataCorrection(input: any) { return record('localCorrectionRequests', input); },
    async recordOperationalEvent(action: string) { signedIn(); setState(state => ({ ...state, auditEvents: audit(state, action) })); },
    async resendEmailVerification() { return 'Email verification requires the connected service. No email has been sent.'; },
    async requestSmsContactVerification() { throw new Error('SMS verification requires the connected service. No code has been sent.'); },
    async confirmSmsContactVerification() { throw new Error('SMS verification is unavailable in this local checkpoint.'); },
    async revokeDeliveryContact() { throw new Error('Delivery contacts must be managed in the connected service.'); },
  };
}
