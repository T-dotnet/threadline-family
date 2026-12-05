import {
  assertFreshStatusAssertion,
  assertItemEligible,
  assertSyntheticDocument,
  type ConnectionGrant,
  type SourceStatusAssertion,
  type ThreadChangeEvent,
  type ThreadItem,
} from "./thread-contracts";

export type ThreadConnectionStatus = "active" | "suspended_authority" | "suspended_identity" | "suspended_failure" | "disconnected";
export type InboxStatus = "pending" | "processing" | "retry_wait" | "dead_letter" | "committed" | "cancelled";

export interface ReceiverConnection {
  connectionId: string;
  sourceSystem: "snap5" | "navigator";
  receiverSystem: "monitor";
  localRecordId: string;
  sourceNamespace: string;
  sourceSubjectRef: string;
  status: ThreadConnectionStatus;
  grant: ConnectionGrant;
  feedCursor: number;
  lastSuccessfulSyncAt: string | null;
  disconnectedAt: string | null;
}

export interface InboxEntry {
  event: ThreadChangeEvent;
  status: InboxStatus;
  attempts: number;
  availableAt: string;
  lastError: string | null;
}

export interface ReceivedVersion {
  localRecordId: string;
  connectionId: string;
  itemKey: string;
  itemVersion: number;
  originSystem: "snap5" | "navigator";
  originNamespace: string;
  originRecordId: string;
  originVersion: number;
  originContentSha256: string;
  routes: Array<{ connectionId: string; receivedAt: string }>;
  status: "current" | "superseded" | "withdrawn" | "quarantined";
  clinicalStatus: "family_provided_history" | "awaiting_clinician_review" | "clinician_confirmed";
  baselineStatus: "not_baseline" | "historical_reference" | "treatment_baseline";
  derivativeReviewRequired: boolean;
  receivedAt: string;
}

export interface ThreadActivity {
  connectionId: string;
  event: string;
  actor: string;
  at: string;
  detail: Record<string, string | number | boolean | null>;
}

export class ThreadReceiver {
  readonly connections = new Map<string, ReceiverConnection>();
  readonly inbox = new Map<string, InboxEntry>();
  readonly received = new Map<string, ReceivedVersion>();
  readonly activity: ThreadActivity[] = [];

  establish(connection: ReceiverConnection) {
    if (this.connections.has(connection.connectionId)) return this.connections.get(connection.connectionId)!;
    const conflict = [...this.connections.values()].find((candidate) => candidate.status !== "disconnected" && candidate.sourceSystem === connection.sourceSystem && candidate.sourceNamespace === connection.sourceNamespace && candidate.sourceSubjectRef === connection.sourceSubjectRef && candidate.localRecordId !== connection.localRecordId);
    if (conflict) throw new Error("The source child is already linked to a different Monitor record.");
    this.connections.set(connection.connectionId, structuredClone(connection));
    this.record(connection.connectionId, "connection.established", "family", { grantVersion: connection.grant.grantVersion });
    return this.connections.get(connection.connectionId)!;
  }

  enqueue(event: ThreadChangeEvent, now = new Date()) {
    const connection = this.requireConnection(event.connectionId);
    if (connection.status !== "active") throw new Error("The connection is not active.");
    if (event.seq > connection.feedCursor + 1) {
      this.record(event.connectionId, "sync.sequence_gap", "system", { expected: connection.feedCursor + 1, received: event.seq });
    }
    if (this.inbox.has(event.eventId)) return this.inbox.get(event.eventId)!;
    const entry: InboxEntry = { event: structuredClone(event), status: "pending", attempts: 0, availableAt: now.toISOString(), lastError: null };
    this.inbox.set(event.eventId, entry);
    this.record(event.connectionId, "sync.received", "source", { seq: event.seq, type: event.type });
    return entry;
  }

  async process(eventId: string, loadItem: () => Promise<ThreadItem>, getStatus: () => Promise<SourceStatusAssertion>, options: { now?: Date; clinicianConnected: boolean; expectedSourceSubjectRef?: string } = { clinicianConnected: false }) {
    const now = options.now ?? new Date();
    const entry = this.inbox.get(eventId);
    if (!entry) throw new Error("Inbox entry not found.");
    if (entry.status === "committed" || entry.status === "cancelled") return entry;
    const connection = this.requireConnection(entry.event.connectionId);
    if (connection.status !== "active") return this.cancel(entry, "connection_not_active");
    entry.status = "processing";
    entry.attempts += 1;
    try {
      if (entry.event.type === "connection.disconnected") {
        this.disconnect(connection.connectionId, "source_system", now);
        return this.commitControl(entry, connection, now);
      }
      if (entry.event.type === "subject.identity_changed") {
        connection.status = "suspended_identity";
        return this.commitControl(entry, connection, now);
      }
      if (entry.event.type === "item.withdrawn") {
        for (const received of this.received.values()) if (received.connectionId === connection.connectionId && received.itemKey === entry.event.itemKey) received.status = "withdrawn";
        return this.commitControl(entry, connection, now);
      }
      const item = await loadItem();
      assertItemEligible(item, connection.grant);
      if (item.document) assertSyntheticDocument(item.document);
      if (item.origin.originSystem === "snap5" && connection.sourceSystem === "navigator" && !item.onwardAuthorisation) throw new Error("Relayed SNAP-5 information lacks onward authorisation.");
      if (options.expectedSourceSubjectRef && item.origin.originSubjectRef && item.origin.originSubjectRef !== options.expectedSourceSubjectRef) throw new Error("Cross-route child identity conflict.");
      const assertion = await getStatus();
      assertFreshStatusAssertion(assertion, { connectionId: connection.connectionId, itemKey: item.itemKey, itemVersion: item.itemVersion, grantVersion: connection.grant.grantVersion }, now);
      const originIdentity = [connection.localRecordId, item.origin.originSystem, item.origin.originNamespace, item.origin.originRecordId, item.origin.originVersion].join(":");
      const existing = this.received.get(originIdentity);
      if (existing) {
        if (!existing.routes.some((route) => route.connectionId === connection.connectionId)) existing.routes.push({ connectionId: connection.connectionId, receivedAt: now.toISOString() });
        this.record(connection.connectionId, "duplicate_prevented", "system", { itemKey: item.itemKey, originSystem: item.origin.originSystem });
      } else {
        for (const version of this.received.values()) {
          if (version.localRecordId === connection.localRecordId && version.originSystem === item.origin.originSystem && version.originNamespace === item.origin.originNamespace && version.originRecordId === item.origin.originRecordId && version.status === "current") {
            version.status = "superseded";
            if (version.clinicalStatus === "clinician_confirmed" || version.baselineStatus !== "not_baseline") version.derivativeReviewRequired = true;
          }
        }
        this.received.set(originIdentity, {
          localRecordId: connection.localRecordId,
          connectionId: connection.connectionId,
          itemKey: item.itemKey,
          itemVersion: item.itemVersion,
          originSystem: item.origin.originSystem,
          originNamespace: item.origin.originNamespace,
          originRecordId: item.origin.originRecordId,
          originVersion: item.origin.originVersion,
          originContentSha256: item.origin.originContentSha256,
          routes: [{ connectionId: connection.connectionId, receivedAt: now.toISOString() }],
          status: "current",
          clinicalStatus: options.clinicianConnected ? "awaiting_clinician_review" : "family_provided_history",
          baselineStatus: "not_baseline",
          derivativeReviewRequired: false,
          receivedAt: now.toISOString(),
        });
      }
      entry.status = "committed";
      connection.feedCursor = Math.max(connection.feedCursor, entry.event.seq);
      connection.lastSuccessfulSyncAt = now.toISOString();
      this.record(connection.connectionId, "sync.committed", "system", { seq: entry.event.seq, itemKey: item.itemKey });
      return entry;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sync processing failed.";
      entry.lastError = message;
      entry.status = entry.attempts >= 3 ? "dead_letter" : "retry_wait";
      entry.availableAt = new Date(now.getTime() + 2 ** entry.attempts * 60_000).toISOString();
      this.record(connection.connectionId, entry.status === "dead_letter" ? "sync.dead_letter" : "sync.retry_scheduled", "system", { seq: entry.event.seq, attempts: entry.attempts, reason: message });
      if (entry.status === "dead_letter") connection.status = "suspended_failure";
      return entry;
    }
  }

  confirmCompatibleSeries(originIdentity: string, compatible: boolean) {
    const item = this.received.get(originIdentity);
    if (!item || item.status !== "current") throw new Error("Current received measurement not found.");
    if (!compatible) throw new Error("The instrument identity, definition, scoring method, subscale or respondent is incompatible.");
    item.clinicalStatus = "clinician_confirmed";
    this.record(item.connectionId, "measurement.series_confirmed", "clinician", { itemKey: item.itemKey });
  }

  confirmBaseline(originIdentity: string, kind: "historical_reference" | "treatment_baseline") {
    const item = this.received.get(originIdentity);
    if (!item || item.clinicalStatus !== "clinician_confirmed") throw new Error("Clinical confirmation is required before baseline selection.");
    item.baselineStatus = kind;
    this.record(item.connectionId, "measurement.baseline_confirmed", "clinician", { itemKey: item.itemKey, kind });
  }

  disconnect(connectionId: string, actor: "source_user" | "receiver_user" | "source_system" | "receiver_system", now = new Date()) {
    const connection = this.requireConnection(connectionId);
    connection.status = "disconnected";
    connection.disconnectedAt = now.toISOString();
    for (const entry of this.inbox.values()) if (entry.event.connectionId === connectionId && ["pending", "retry_wait", "processing"].includes(entry.status)) this.cancel(entry, "connection_disconnected");
    this.record(connectionId, "connection.disconnected", actor, {});
  }

  suspendAuthority(connectionId: string) {
    const connection = this.requireConnection(connectionId);
    connection.status = "suspended_authority";
    for (const entry of this.inbox.values()) if (entry.event.connectionId === connectionId && ["pending", "retry_wait", "processing"].includes(entry.status)) this.cancel(entry, "authority_withdrawn");
    this.record(connectionId, "connection.suspended_authority", "system", {});
  }

  abandonDeadLetter(eventId: string, reason: string) {
    const entry = this.inbox.get(eventId);
    if (!entry || entry.status !== "dead_letter") throw new Error("A dead-letter entry is required.");
    if (!reason.trim()) throw new Error("An abandonment reason is required.");
    entry.status = "cancelled";
    this.record(entry.event.connectionId, "sync.dead_letter_abandoned", "administrator", { seq: entry.event.seq, reason: reason.trim() });
  }

  syncHealth(connectionId: string, now = new Date()) {
    const connection = this.requireConnection(connectionId);
    if (!connection.lastSuccessfulSyncAt) return "not_yet_synced" as const;
    const age = now.getTime() - new Date(connection.lastSuccessfulSyncAt).getTime();
    if (age > 7 * 24 * 60 * 60 * 1000) return "suspended_failure" as const;
    if (age > 24 * 60 * 60 * 1000) return "delayed" as const;
    return "current" as const;
  }

  private requireConnection(connectionId: string) {
    const connection = this.connections.get(connectionId);
    if (!connection) throw new Error("Connection not found.");
    return connection;
  }

  private cancel(entry: InboxEntry, reason: string) {
    entry.status = "cancelled";
    entry.lastError = reason;
    this.record(entry.event.connectionId, "sync.cancelled", "system", { seq: entry.event.seq, reason });
    return entry;
  }

  private commitControl(entry: InboxEntry, connection: ReceiverConnection, now: Date) {
    entry.status = "committed";
    connection.feedCursor = Math.max(connection.feedCursor, entry.event.seq);
    connection.lastSuccessfulSyncAt = now.toISOString();
    this.record(connection.connectionId, "sync.control_committed", "system", { seq: entry.event.seq, type: entry.event.type });
    return entry;
  }

  private record(connectionId: string, event: string, actor: string, detail: ThreadActivity["detail"]) {
    this.activity.push({ connectionId, event, actor, at: new Date().toISOString(), detail });
  }
}
