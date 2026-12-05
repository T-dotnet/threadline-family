import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "./button";
import { Modal, ModalActions } from "./modal";
export function HistoryModalRow({label,children,className="",busy=false}:{label:string;children:ReactNode;className?:string;busy?:boolean}) {
 const [open,setOpen]=useState(false);
 return <><Button variant="ghost" className={`w-full justify-between rounded-none px-0 py-6 text-left font-semibold ${className}`} aria-haspopup="dialog" onClick={()=>setOpen(true)}>{label}<ChevronRight className="size-4 shrink-0" aria-hidden="true" /></Button>{open?<Modal title={label} busy={busy} onClose={()=>setOpen(false)}>{children}<ModalActions cancelLabel={null}><Button variant="secondary" disabled={busy} onClick={()=>setOpen(false)}>Close</Button></ModalActions></Modal>:null}</>;
}
