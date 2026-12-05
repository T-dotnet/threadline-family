import { ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { FamilySectionLabel, FamilySurface } from "../ui/family/surface";
import { SectionHeading } from "../ui/section";
import "../family-understanding.css";

/** One note action inside the shared family prompt. */
export function FamilyNotePrompt({ childName, headingLevel = 2, onAddNote }: { childName: string; headingLevel?: 2 | 3; onAddNote(): void }) {
  return <section className="family-understanding-note-panel" aria-label="Everyday updates"><FamilySurface padding="inherit" className="family-understanding-note-inner"><div className="family-understanding-note-copy"><FamilySectionLabel>Something new to add?</FamilySectionLabel><SectionHeading level={headingLevel}>A small note can keep the picture growing.</SectionHeading><p className="family-section-description">When something new happens at home, school or in a report, keep a moment, a question or something that has changed for {childName}.</p><Button variant="brand" aria-haspopup="dialog" onClick={onAddNote}>Add a note<ArrowRight className="size-4" aria-hidden="true" /></Button></div></FamilySurface></section>;
}
