import { FamilyDropzone } from "../ui/family";
import { Download, FileText, FolderOpen, Search, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { addFamilyDocument, FAMILY_DOCUMENT_CATEGORIES, getFamilyDocument, listFamilyDocuments, removeFamilyDocument, validateFamilyDocument, type FamilyDocumentCategory, type FamilyLockerDocument } from "../domain/family-document-locker";
import { Button } from "../ui/button";
import { Checkbox, FileInput, Input, Select } from "../ui/input";
import { FamilySectionLabel, FamilySurface } from "../ui/family/surface";
import { EmptyState, PageHeader, SectionHeading } from "../ui/section";
import { useDemo } from "./use-demo";

/** Original Navigator DocumentsPage composition, with separate family-owned browser storage. */
export function FamilyDocumentLocker({ patientId }: { patientId: string }) {
  const { user, state } = useDemo();
  const patient = state.patients.find(item => item.id === patientId);
  const userId = user?.id ?? "";
  const scope = { userId, patientId };
  const [documents, setDocuments] = useState<FamilyLockerDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadCategory, setUploadCategory] = useState<FamilyDocumentCategory>("other");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const dropzone = useRef<HTMLButtonElement>(null);
  const confirmation = useRef<HTMLFormElement>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const heading = container.current?.querySelector("h1");
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError(""); setDocuments([]);
    void listFamilyDocuments({ userId, patientId }).then(files => { if (active) setDocuments(files); }).catch(cause => { if (active) setLoadError(message(cause)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, patientId, refresh]);
  useEffect(() => { if (pendingFile) confirmation.current?.focus(); }, [pendingFile]);
  const visibleDocuments = documents.filter(document => (category === "all" || document.category === category) && document.name.toLowerCase().includes(search.trim().toLowerCase()));
  function chooseFile(file?: File) {
    if (!file || busy || loading || loadError) return;
    setError(""); setNotice("");
    try { validateFamilyDocument(file); setPendingFile(file); setUploadCategory("other"); setRightsConfirmed(false); }
    catch (cause) { setError(message(cause)); }
  }
  function dropFile(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault(); setDragging(false);
    if (event.dataTransfer.files.length > 1) { setError("Choose one document at a time."); return; }
    chooseFile(event.dataTransfer.files[0]);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!pendingFile || !rightsConfirmed || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const document = await addFamilyDocument(scope, pendingFile, uploadCategory);
      if (!mounted.current) return;
      setDocuments(current => [document, ...current]); setSearch(""); setCategory("all"); setPendingFile(null);
      setNotice(`${document.name} was added to ${patient?.givenName ?? "your child"}'s Document Locker.`);
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function download(id: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const document = await getFamilyDocument(scope, id);
      if (!mounted.current) return;
      const url = URL.createObjectURL(document.content);
      const anchor = window.document.createElement("a"); anchor.href = url; anchor.download = document.name;
      window.document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function remove(id: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await removeFamilyDocument(scope, id);
      if (!mounted.current) return;
      setDocuments(current => current.filter(document => document.id !== id)); setRemoving(null); setNotice("Document removed from this browser.");
    } catch (cause) { if (mounted.current) setError(message(cause)); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <div ref={container} className="family-doclocker">
    <PageHeader title="Document Locker" context="Your family's documents" description={<p>Keep reports, school summaries and notes for {patient?.givenName ?? "your child"} together in one place.</p>} />
    <FamilySurface tone="mint" padding="upload-frame" className="family-doclocker-upload-panel" aria-labelledby="family-doclocker-upload-title">
      <FamilySurface padding="upload-content" className="family-doclocker-upload-content">
        <FamilySectionLabel>Add to locker</FamilySectionLabel>
        <SectionHeading id="family-doclocker-upload-title">Add a document for {patient?.givenName ?? "your child"}.</SectionHeading>
        <p className="family-section-description">Files stay in this browser on this device. They are not sent to your care team. Use synthetic documents in this preview.</p>
        <FileInput ref={input} accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt" className="sr-only" aria-label="Choose a document" onChange={event => { chooseFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} disabled={busy || loading || !!loadError} />
        <FamilyDropzone ref={dropzone} dragging={dragging} onClick={() => input.current?.click()} onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={dropFile} disabled={busy || loading || !!loadError}>
          <Upload aria-hidden="true" /><span>Choose a file or drop it here</span><small>PDF, Word, Excel, PNG, JPG or text · up to 25 MB</small>
        </FamilyDropzone>
        {pendingFile && <form ref={confirmation} tabIndex={-1} aria-labelledby="family-doclocker-confirm-title" className="family-doclocker-confirm" onSubmit={save}>
          <SectionHeading level={3} id="family-doclocker-confirm-title">Before you add this document</SectionHeading>
          <p className="family-doclocker-filename"><FileText aria-hidden="true" />{pendingFile.name}</p>
          <label className="family-doclocker-category-label">Document type<Select value={uploadCategory} onChange={event => setUploadCategory(event.target.value as FamilyDocumentCategory)} disabled={busy}>{FAMILY_DOCUMENT_CATEGORIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></label>
          <label className="family-doclocker-checkbox"><Checkbox checked={rightsConfirmed} onChange={event => setRightsConfirmed(event.target.checked)} disabled={busy} /><span>I have the right to store this document.</span></label>
          <div className="family-doclocker-confirm-actions"><Button variant="ghost" disabled={busy} onClick={() => { setPendingFile(null); dropzone.current?.focus(); }}><X className="size-4" aria-hidden="true" />Cancel</Button><Button type="submit" variant="primary" disabled={!rightsConfirmed} isLoading={busy}>Add document</Button></div>
        </form>}
      </FamilySurface>
    </FamilySurface>
    {error && <p role="alert" className="family-doclocker-error">{error}</p>}
    {notice && <p role="status" className="family-doclocker-notice">{notice}</p>}
    <section className="family-doclocker-files" aria-labelledby="family-doclocker-files-title">
      <FamilySectionLabel>Your documents</FamilySectionLabel>
      <SectionHeading id="family-doclocker-files-title">Everything in one place.</SectionHeading>
      <div className="family-doclocker-search"><Search aria-hidden="true" /><Input type="search" aria-label="Search documents" placeholder="Search documents…" value={search} onChange={event => setSearch(event.target.value)} disabled={loading || !!loadError} /></div>
      <div className="family-doclocker-filters" role="group" aria-label="Filter document type">
        {[{ value: "all", label: "All files" }, ...FAMILY_DOCUMENT_CATEGORIES].map(item => <Button key={item.value} variant={category === item.value ? "mint" : "ghost"} aria-pressed={category === item.value} onClick={() => setCategory(item.value)} disabled={loading || !!loadError}>{item.label}</Button>)}
      </div>
      {loading ? <p role="status" className="family-doclocker-count">Loading your documents…</p> : loadError ? <div role="alert" className="family-doclocker-error"><p>{loadError}</p><Button variant="secondary" onClick={() => setRefresh(value => value + 1)}>Try again</Button></div> : <>
        <p className="family-doclocker-count" aria-live="polite">{visibleDocuments.length} {visibleDocuments.length === 1 ? "file" : "files"} · newest first</p>
        {visibleDocuments.length ? <div className="family-doclocker-file-list">{visibleDocuments.map(document => <FamilySurface as="article" padding="compact" className="family-doclocker-file" key={document.id}>
          <div className="family-doclocker-file-icon"><FileText aria-hidden="true" /></div>
          <div className="family-doclocker-file-copy"><h3>{document.name}</h3><p className="family-doclocker-file-meta"><span>{FAMILY_DOCUMENT_CATEGORIES.find(item => item.value === document.category)?.label ?? "Other"}</span><span>{patient?.givenName}</span><time dateTime={document.addedAt}>{new Date(document.addedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}</time><span>{formatSize(document.size)}</span></p><p className="family-doclocker-file-storage">Added by you · stored on this device</p></div>
          <div className="family-doclocker-file-actions"><Button variant="secondary" onClick={() => void download(document.id)} disabled={busy} aria-label={`Download ${document.name}`}><Download className="size-4" aria-hidden="true" />Download</Button><Button variant="ghost" onClick={() => setRemoving(document.id)} disabled={busy} aria-label={`Remove ${document.name}`}><Trash2 className="size-4" aria-hidden="true" />Remove</Button></div>
          {removing === document.id && <div className="family-doclocker-remove" role="group" aria-label={`Confirm removal of ${document.name}`}><p>Remove this document from this browser? Keep a copy if you need it later.</p><div><Button variant="ghost" onClick={() => setRemoving(null)} disabled={busy}>Keep document</Button><Button variant="danger" onClick={() => void remove(document.id)} isLoading={busy}>Remove document</Button></div></div>}
        </FamilySurface>)}</div> : <EmptyState icon={FolderOpen} title={documents.length ? "No documents match your search" : "No documents added yet"} description={documents.length ? "Try a different name or document type." : `Add your first document for ${patient?.givenName ?? "your child"} using the area above.`} action={documents.length ? <Button variant="secondary" onClick={() => { setSearch(""); setCategory("all"); }}>Clear search and filters</Button> : undefined} />}
      </>}
      <p className="family-doclocker-storage-note">Keep your own copies. Clearing this browser's data removes documents from this locker.</p>
    </section>
  </div>;
}
function message(cause: unknown) { return cause instanceof Error ? cause.message : "The document could not be saved. Try again."; }
function formatSize(bytes: number) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.ceil(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
