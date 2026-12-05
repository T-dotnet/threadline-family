import { Plus, Upload } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button, type ButtonProps } from "../ui/button";
import { Modal, ModalActions } from "../ui/modal";
import { SectionNavigation } from "../ui/section-navigation";
import { Disclosure } from "../ui/disclosure";
import { NavigatorEvidenceImport } from "./NavigatorEvidenceImport";
import { useNavigatorEvidenceTransfer, type NavigatorEvidenceTransfer } from "./navigator-transfer-state";
import { AddMeasureForm } from "./AddMeasureForm";
import { EvidenceImportActions } from "./EvidenceImportActions";
import { useDemo } from "./use-demo";

type RequestMeasureActionProps = { patientId: string; variant?: ButtonProps["variant"]; mode?: "collect" | "import"; handleNavigatorReturn?: boolean };

export function RequestMeasureAction(props: RequestMeasureActionProps) {
  const { user } = useDemo();
  if (user?.role !== "clinician") return null;
  return <CollectionAction key={`${props.patientId}:${user.id}`} {...props} />;
}

function CollectionAction({ patientId, variant = "secondary", mode = "collect", handleNavigatorReturn = false }: RequestMeasureActionProps) {
  const { state } = useDemo();
  const query = new URLSearchParams(window.location.search);
  const navigatorEnabled = import.meta.env.VITE_NAVIGATOR_IMPORT_ENABLED === "true";
  const openNavigatorOnReturn = handleNavigatorReturn && navigatorEnabled && Boolean(query.get("navigator_request") && query.get("navigator_code"));
  const [open, setOpen] = useState(openNavigatorOnReturn);
  const [navigatorReturnOpen, setNavigatorReturnOpen] = useState(openNavigatorOnReturn);
  const [formBusy, setFormBusy] = useState(false);
  const [requestDirty, setRequestDirty] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [method, setMethod] = useState<"request" | "import">(openNavigatorOnReturn ? "import" : "request");
  const methodId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const importOnly = mode === "import";
  const label = importOnly ? "Import evidence" : "Collect evidence";
  const transfer = useNavigatorEvidenceTransfer({ patientId, active: navigatorEnabled && open && !saved && (importOnly || method === "import") });
  const busy = formBusy || transfer.pending;
  const showNavigator = navigatorReturnOpen || Boolean(transfer.request || transfer.preview || transfer.imported);
  useEffect(() => { if (saved) status.current?.focus(); }, [saved]);
  useEffect(() => { if (openNavigatorOnReturn) { setNavigatorReturnOpen(true); setSaved(null); setOpen(true); setMethod("import"); } }, [openNavigatorOnReturn]);

  function acknowledge(message: string) { setRequestDirty(false); setSaved(message); }
  function openCollection() {
    if (busy) return;
    setSaved(null); setRequestDirty(false);
    if (openNavigatorOnReturn) { setNavigatorReturnOpen(true); setMethod("import"); }
    setOpen(true);
  }

  return <>
    <Button ref={trigger} variant={variant} aria-haspopup="dialog" onClick={openCollection}>{importOnly ? <Upload className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}{label}</Button>
    {open ? <Modal title={label} context={state.patients.find((item) => item.id === patientId)?.givenName} busy={busy} dirty={requestDirty} resetKey={saved ?? undefined} returnFocusRef={trigger} onClose={() => setOpen(false)}>
      {saved ? <div className="space-y-5"><p ref={status} role="status" tabIndex={-1} className="text-heading">{saved}</p><ModalActions cancelLabel={null}><Button onClick={() => setOpen(false)}>Done</Button></ModalActions></div> : importOnly ? <ImportOptions patientId={patientId} active openNavigator={showNavigator} transfer={transfer} busy={busy} onBusyChange={setFormBusy} onSaved={acknowledge} /> : <div className="space-y-5">
        <fieldset disabled={busy} className="min-w-0">
          <SectionNavigation<"request" | "import"> id={methodId} label="Evidence collection method" mode="tabs" value={method} onChange={(value) => setMethod(value === "import" ? "import" : "request")} panelId={`${methodId}-panel`} items={[{ value: "request", label: "Request measure" }, { value: "import", label: "Import evidence" }]} />
        </fieldset>
        <div id={`${methodId}-panel`} role="tabpanel" aria-labelledby={`${methodId}-${method}`}>
          <div hidden={method !== "request"} onChangeCapture={() => setRequestDirty(true)}><AddMeasureForm patientId={patientId} onBusyChange={setFormBusy} onSaved={acknowledge} actionsActive={method === "request"} /></div>
          <div hidden={method !== "import"}><ImportOptions patientId={patientId} active={method === "import"} openNavigator={showNavigator} transfer={transfer} busy={busy} onBusyChange={setFormBusy} onSaved={acknowledge} /></div>
        </div>
      </div>}
    </Modal> : null}
  </>;
}

function ImportOptions({ patientId, active, openNavigator, transfer, busy, onBusyChange, onSaved }: {
  patientId: string; active: boolean; openNavigator: boolean; transfer: NavigatorEvidenceTransfer; busy: boolean; onBusyChange(busy: boolean): void; onSaved(message: string): void;
}) {
  return <fieldset disabled={busy} className="min-w-0 space-y-5">
    <EvidenceImportActions patientId={patientId} onBusyChange={onBusyChange} onSaved={onSaved} actionsActive={active} showPreviewBack />
    {active && import.meta.env.VITE_NAVIGATOR_IMPORT_ENABLED === "true" ? <Disclosure open={openNavigator} className="py-4">
      <summary>Transfer from Navigator</summary>
      <NavigatorEvidenceImport patientId={patientId} embedded transfer={transfer} onBusyChange={onBusyChange} />
    </Disclosure> : null}
  </fieldset>;
}
