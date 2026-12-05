from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf"
OUTPUT.mkdir(parents=True, exist_ok=True)

EMERALD = colors.HexColor("#108560")
INK = colors.HexColor("#17221F")
MUTED = colors.HexColor("#586762")
PALE = colors.HexColor("#EAF5F1")
LINE = colors.HexColor("#D8E3DF")
WHITE = colors.white

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="Brand", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=21, leading=24, textColor=INK, spaceAfter=2))
styles.add(ParagraphStyle(name="ReportTitle", parent=styles["Heading2"], fontName="Helvetica", fontSize=14, leading=18, textColor=EMERALD, spaceAfter=14))
styles.add(ParagraphStyle(name="Section", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=INK, spaceBefore=11, spaceAfter=6))
styles.add(ParagraphStyle(name="BodySmall", parent=styles["BodyText"], fontName="Helvetica", fontSize=9, leading=13, textColor=INK, spaceAfter=5))
styles.add(ParagraphStyle(name="Label", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=8, leading=11, textColor=MUTED, spaceAfter=2))
styles.add(ParagraphStyle(name="Callout", parent=styles["BodyText"], fontName="Helvetica", fontSize=9, leading=13, textColor=INK, leftIndent=7, rightIndent=7, spaceBefore=5, spaceAfter=5, borderColor=LINE, borderWidth=0.6, borderPadding=8, backColor=PALE))
styles.add(ParagraphStyle(name="Footer", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.5, leading=9, textColor=MUTED, alignment=TA_RIGHT))
styles.add(ParagraphStyle(name="Centre", parent=styles["BodyText"], fontName="Helvetica", fontSize=8.5, leading=12, textColor=MUTED, alignment=TA_CENTER))


def header_footer(canvas, doc):
    canvas.saveState()
    width, height = A4
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.6)
    canvas.line(18 * mm, 15 * mm, width - 18 * mm, 15 * mm)
    canvas.setFillColor(MUTED)
    canvas.setFont("Helvetica", 7.5)
    canvas.drawString(18 * mm, 10.5 * mm, "Synthetic demonstrator | Not clinically approved | No real patient data")
    canvas.drawRightString(width - 18 * mm, 10.5 * mm, f"Page {doc.page}")
    canvas.restoreState()


def metadata_table(rows):
    table = Table(
        [[Paragraph(label, styles["Label"]), Paragraph(value, styles["BodySmall"])] for label, value in rows],
        colWidths=[43 * mm, 118 * mm],
        hAlign="LEFT",
    )
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (0, -1), PALE),
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.35, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    return table


def bullets(items):
    return [Paragraph(f"- {item}", styles["BodySmall"]) for item in items]


def opening(title, subtitle):
    return [
        Paragraph("Threadline", styles["Brand"]),
        Paragraph(title, styles["ReportTitle"]),
        Paragraph(subtitle, styles["Callout"]),
    ]


def build_clinician_report():
    path = OUTPUT / "phase5-priya-clinical-review-v1.pdf"
    doc = SimpleDocTemplate(str(path), pagesize=A4, rightMargin=18 * mm, leftMargin=18 * mm, topMargin=17 * mm, bottomMargin=21 * mm, title="Synthetic clinical review report", author="Threadline Monitor")
    story = opening("Clinical review report", "This document is a synthetic product demonstration. It records clinician-confirmed findings and decisions, not automated clinical advice or prescribing guidance.")
    story += [
        metadata_table([
            ("Patient", "Priya Shah (synthetic)"),
            ("Review type", "Continuing care review"),
            ("Review date", "26 November 2026"),
            ("Report version", "1.0, approved"),
            ("Prepared by", "Dr Synthetic Clinician"),
            ("Next review", "24 February 2027"),
        ]),
        Paragraph("Review preparation", styles["Section"]),
        Paragraph("The review used a frozen, versioned source snapshot assembled when the review began. Corrected duplicate measurements were retained in the correction ledger and excluded from active calculations and presentation.", styles["BodySmall"]),
        Paragraph("Evidence considered", styles["Section"]),
    ]
    evidence = [
        [Paragraph("Source", styles["Label"]), Paragraph("Date", styles["Label"]), Paragraph("Informant", styles["Label"]), Paragraph("Use in review", styles["Label"])],
        [Paragraph("Historical evidence package", styles["BodySmall"]), Paragraph("14 July 2026", styles["BodySmall"]), Paragraph("Parent", styles["BodySmall"]), Paragraph("Historical context only", styles["BodySmall"])],
        [Paragraph("Interim SWAN measurement", styles["BodySmall"]), Paragraph("12 November 2026", styles["BodySmall"]), Paragraph("Parent", styles["BodySmall"]), Paragraph("Current contribution", styles["BodySmall"])],
        [Paragraph("Interim SWAN measurement", styles["BodySmall"]), Paragraph("13 November 2026", styles["BodySmall"]), Paragraph("Teacher", styles["BodySmall"]), Paragraph("Current contribution", styles["BodySmall"])],
        [Paragraph("Everyday observation", styles["BodySmall"]), Paragraph("18 November 2026", styles["BodySmall"]), Paragraph("Family", styles["BodySmall"]), Paragraph("Functional context", styles["BodySmall"])],
    ]
    table = Table(evidence, colWidths=[52 * mm, 31 * mm, 28 * mm, 50 * mm], repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), EMERALD),
        ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.45, LINE),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, colors.HexColor("#F7FAF9")]),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story += [table, Paragraph("Informant perspectives", styles["Section"])]
    story += bullets([
        "Parent and teacher contributions were reviewed separately and were not averaged or treated as equivalent.",
        "The parent contribution described progress with the visual first-step homework routine.",
        "The teacher contribution remained a distinct school-context observation.",
        "A child contribution was not available and is explicitly recorded as missing.",
    ])
    story += [
        Paragraph("Treatment, tolerability and physical health", styles["Section"]),
        Paragraph("The clinician reviewed the recorded treatment history, adherence notes, tolerability observations and available raw physical health measurements. Threadline Monitor did not generate thresholds, dose advice, recommendations or prescribing decisions.", styles["BodySmall"]),
        PageBreak(),
    ]
    story.append(KeepTogether(opening("Clinical review report, continued", "Approved version 1.0")))
    story += [
        Paragraph("Goals, strengths and functioning", styles["Section"]),
    ]
    story += bullets([
        "Goal: start homework with one reminder.",
        "Strength: Priya responds positively to a clear visual first step.",
        "Functional context: progress and barriers were discussed using recorded family observations.",
    ])
    story += [
        Paragraph("Clinician-confirmed findings", styles["Section"]),
        Paragraph("Synthetic clinical review finding recorded by the clinician. Parent and teacher perspectives remained distinct. The available evidence was discussed alongside goals, strengths, treatment records and missing information.", styles["BodySmall"]),
        Paragraph("Decisions and agreed actions", styles["Section"]),
    ]
    story += bullets([
        "Continue the recorded care plan for demonstration purposes.",
        "Collect parent and teacher contributions before the next review.",
        "Family records relevant everyday observations.",
        "Clinician reviews submitted measures and confirms subsequent decisions.",
    ])
    story += [
        Paragraph("Care plan version", styles["Section"]),
        metadata_table([
            ("Care plan version", "3, approved with this review"),
            ("Current recorded treatment", "Synthetic medicine A"),
            ("Agreed support strategy", "Continue the recorded visual first-step routine"),
            ("Next measurement cycle", "Parent and teacher contributions before 24 February 2027"),
        ]),
        Paragraph("Information not available", styles["Section"]),
    ]
    story += bullets([
        "Child contribution was not available for this review.",
        "No live SNAP-5 result was available. Interim SWAN and SNAP-5 remain separate instrument identities.",
        "No external professional registration verification is represented by this demonstrator account.",
    ])
    story += [
        Paragraph("Provenance and limitations", styles["Section"]),
        Paragraph("Synthesis method: deterministic, provider-independent factual assembly from a frozen source snapshot. No external AI service was used. Original responses and derived-score provenance remain available in Threadline Monitor. Historical and current evidence remain explicitly distinguished. Reported change is not presented as a proven treatment effect.", styles["BodySmall"]),
        Paragraph("Governance status: clinical protocols, scoring methodologies and instrument selections are provisional pending appropriate clinical review. This synthetic demonstrator is not clinically approved and is not suitable for patient care.", styles["Callout"]),
        Spacer(1, 10),
        Paragraph("Approved by Dr Synthetic Clinician on 26 November 2026", styles["Centre"]),
    ]
    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    return path


def build_family_summary():
    path = OUTPUT / "phase5-priya-family-summary-v1.pdf"
    doc = SimpleDocTemplate(str(path), pagesize=A4, rightMargin=18 * mm, leftMargin=18 * mm, topMargin=17 * mm, bottomMargin=21 * mm, title="Synthetic family review summary", author="Threadline Monitor")
    story = opening("Family review summary", "A clear summary of what was discussed and agreed. This is a synthetic demonstration and does not provide clinical advice.")
    story += [
        metadata_table([
            ("For", "Priya Shah (synthetic)"),
            ("Review date", "26 November 2026"),
            ("Summary version", "1.0, approved"),
            ("Next review", "24 February 2027"),
        ]),
        Paragraph("What we discussed", styles["Section"]),
        Paragraph("We discussed progress, strengths, the recorded treatment experience, tolerability and the next steps. Parent and teacher information was kept separate so each perspective stayed clear.", styles["BodySmall"]),
        Paragraph("Progress and strengths", styles["Section"]),
    ]
    story += bullets([
        "Progress with the homework routine was discussed.",
        "Priya's response to a clear visual first step was recognised as a strength.",
        "Family observations were considered alongside the separate teacher contribution.",
    ])
    story += [
        Paragraph("What we agreed", styles["Section"]),
        Paragraph("Continue the recorded care plan for this synthetic demonstration and collect the next parent and teacher contributions before the next review.", styles["Callout"]),
        Paragraph("Your next steps", styles["Section"]),
    ]
    story += bullets([
        "Complete the next parent measure when it is issued.",
        "Continue the agreed visual first-step routine.",
        "Record relevant everyday observations to discuss at the next review.",
    ])
    story += [
        Paragraph("Next review", styles["Section"]),
        Paragraph("24 February 2027", styles["BodySmall"]),
        Paragraph("Important", styles["Section"]),
        Paragraph("This family summary includes only information approved for family sharing. Detailed clinician working notes are not included. The demonstrator uses synthetic data, is not clinically approved and is not suitable for patient care.", styles["Callout"]),
        Spacer(1, 14),
        Paragraph("Approved by Dr Synthetic Clinician on 26 November 2026", styles["Centre"]),
    ]
    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    return path


if __name__ == "__main__":
    for generated in (build_clinician_report(), build_family_summary()):
        print(generated)
