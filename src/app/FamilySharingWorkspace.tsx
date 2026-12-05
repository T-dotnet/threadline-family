import { CareCommunication } from "./FamilyClinicianPanels";

export function FamilySharingWorkspace({ patientId }: { patientId: string }) {
  return <section aria-label="Family sharing"><CareCommunication patientId={patientId} appearance="page" showReadState /></section>;
}
