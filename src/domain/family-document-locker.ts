/** Family-owned files are stored separately from protected clinical source documents. */
export const FAMILY_DOCUMENT_CATEGORIES = [
  { value: "report", label: "Report" },
  { value: "schoolpack", label: "School Pack" },
  { value: "school", label: "School" },
  { value: "clinical", label: "Clinical" },
  { value: "other", label: "Other" },
] as const;
export type FamilyDocumentCategory = typeof FAMILY_DOCUMENT_CATEGORIES[number]["value"];
export interface FamilyDocumentScope { userId: string; patientId: string }
export interface FamilyLockerDocument extends FamilyDocumentScope {
  id: string;
  name: string;
  category: FamilyDocumentCategory;
  addedAt: string;
  mimeType: string;
  size: number;
  content: Blob;
}
interface StoredDocument extends FamilyLockerDocument { storageKey: string; scopeKey: string }
const DATABASE_NAME = "threadline-family-document-locker";
const STORE_NAME = "documents";
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const EXTENSIONS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "png", "jpg", "jpeg", "txt"]);

export function familyDocumentScopeKey(scope: FamilyDocumentScope) {
  if (!scope.userId || !scope.patientId) throw new Error("Select a child before opening the Document Locker.");
  return JSON.stringify([scope.userId, scope.patientId]);
}
function recordKey(scope: FamilyDocumentScope, id: string) { return JSON.stringify([scope.userId, scope.patientId, id]); }
export function validateFamilyDocument(file: Pick<File, "name" | "size">) {
  if (!EXTENSIONS.has(file.name.split(".").pop()?.toLowerCase() ?? "")) throw new Error("Choose a PDF, Word, Excel, PNG, JPG or text file.");
  if (!file.size) throw new Error("This file is empty. Choose a document with some content.");
  if (file.size > MAX_FILE_SIZE) throw new Error("Choose a file smaller than 25 MB.");
}
function storageError() { return new Error("The Document Locker could not access this browser's storage. Try again, or check that browser storage is allowed."); }
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(storageError()); return; }
    const request = indexedDB.open(DATABASE_NAME, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE_NAME, { keyPath: "storageKey" });
      store.createIndex("scopeKey", "scopeKey", { unique: false });
    };
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(storageError());
    request.onblocked = () => { blocked = true; reject(new Error("Close other Document Locker tabs, then try again.")); };
  });
}
async function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let result: T;
    let finished = false;
    function fail() {
      if (finished) return;
      finished = true;
      database.close();
      reject(storageError());
    }
    try {
      const tx = database.transaction(STORE_NAME, mode);
      const request = operation(tx.objectStore(STORE_NAME));
      request.onsuccess = () => { result = request.result; };
      tx.oncomplete = () => { if (!finished) { finished = true; database.close(); resolve(result); } };
      tx.onabort = fail;
      tx.onerror = fail;
    } catch { fail(); }
  });
}
function belongsTo(document: StoredDocument, scope: FamilyDocumentScope): boolean {
  return document.userId === scope.userId && document.patientId === scope.patientId && document.scopeKey === familyDocumentScopeKey(scope);
}
export async function listFamilyDocuments(scope: FamilyDocumentScope): Promise<FamilyLockerDocument[]> {
  const scopeKey = familyDocumentScopeKey(scope);
  const documents = await transaction<StoredDocument[]>("readonly", store => store.index("scopeKey").getAll(IDBKeyRange.only(scopeKey)));
  return documents.filter(document => belongsTo(document, scope)).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}
export async function addFamilyDocument(scope: FamilyDocumentScope, file: File, category: FamilyDocumentCategory): Promise<FamilyLockerDocument> {
  const scopeKey = familyDocumentScopeKey(scope);
  validateFamilyDocument(file);
  if (!FAMILY_DOCUMENT_CATEGORIES.some(item => item.value === category)) throw new Error("Choose a document type.");
  const id = crypto.randomUUID();
  const document: StoredDocument = {
    ...scope, id, storageKey: recordKey(scope, id), scopeKey, name: file.name,
    category, addedAt: new Date().toISOString(), mimeType: file.type || "application/octet-stream", size: file.size,
    content: file.slice(0, file.size, file.type || "application/octet-stream"),
  };
  await transaction("readwrite", store => store.add(document));
  return document;
}
export async function getFamilyDocument(scope: FamilyDocumentScope, id: string): Promise<FamilyLockerDocument> {
  familyDocumentScopeKey(scope);
  const document = await transaction<StoredDocument | undefined>("readonly", store => store.get(recordKey(scope, id)));
  if (!document || !belongsTo(document, scope)) throw new Error("This document is no longer in this child's locker. Refresh the list and try again.");
  return document;
}
export async function removeFamilyDocument(scope: FamilyDocumentScope, id: string): Promise<void> {
  familyDocumentScopeKey(scope);
  // A compound identity makes it impossible to delete another child's file by ID.
  await transaction("readwrite", store => store.delete(recordKey(scope, id)));
}
