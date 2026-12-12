from __future__ import annotations

import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from .models import Brief, Question

_INK = colors.HexColor("#171522")
_MUTED = colors.HexColor("#5B5770")
_COBALT = colors.HexColor("#2B4EFF")
_MINT = colors.HexColor("#046C45")
_AMBER = colors.HexColor("#92400E")
_CRIMSON = colors.HexColor("#9F1239")
_LIGHT_BG = colors.HexColor("#F5F6FA")
_BORDER = colors.HexColor("#DCDCE6")


def _safe(text: str) -> str:
    return escape((text or "").strip()).replace("\n", "<br/>")


def _categorize_question(q: Question, brief: Brief) -> tuple[str, str]:
    text = q.text.lower()
    is_missing = any(m.id == q.about for m in brief.missing)
    priority = "High" if is_missing or any(k in text for k in ("budget", "deadline", "date", "launch", "payment", "scope")) else "Standard"

    if any(k in text for k in ("budget", "price", "cost", "deadline", "date", "launch", "timeline", "when")):
        return "Timeline & Budget", priority
    if any(k in text for k in ("design", "modern", "style", "look", "theme", "color", "layout", "brand")):
        return "Design & UX", priority
    if any(k in text for k in ("integrat", "api", "connect", "hosting", "domain", "server", "payment", "checkout")):
        return "Integrations & Technical", priority
    if any(k in text for k in ("photo", "image", "content", "copy", "text", "asset", "logo")):
        return "Content & Assets", priority
    if any(k in text for k in ("page", "screen", "feature", "function", "order", "user", "audience", "form")):
        return "Functionality & Scope", priority
    return "General", priority


def _draw_page_footer(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(_MUTED)
    canvas.drawString(0.75 * inch, 0.45 * inch, "BriefReady — Client Requirements & Clarification Document")
    canvas.drawRightString(LETTER[0] - 0.75 * inch, 0.45 * inch, f"Page {doc.page}")
    canvas.restoreState()


def build_brief_pdf(brief: Brief, original_text: str, title: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.7 * inch,
        title=title[:120] or "Project Brief",
    )

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=_INK,
        spaceAfter=4,
    )
    meta_style = ParagraphStyle(
        "Meta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=_MUTED,
        spaceAfter=10,
    )
    h2 = ParagraphStyle(
        "SectionH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12.5,
        leading=16,
        textColor=_COBALT,
        spaceBefore=14,
        spaceAfter=6,
    )
    body = ParagraphStyle(
        "BodyText",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13.5,
        textColor=_INK,
        spaceAfter=5,
    )
    small_muted = ParagraphStyle(
        "SmallMuted",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8.5,
        leading=12,
        textColor=_MUTED,
    )

    story: list = []
    generated_date = datetime.now(timezone.utc).strftime("%B %d, %Y")

    # 1. Document Header
    story.append(Paragraph(_safe(title or "Project Requirements Brief"), h1))
    story.append(
        Paragraph(
            f"Generated: {generated_date} &nbsp;|&nbsp; Version: 1.0 &nbsp;|&nbsp; Status: Draft for Client Review",
            meta_style,
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=_BORDER, spaceAfter=10))

    # 2. Project Understanding
    story.append(Paragraph("1. Project Understanding", h2))
    story.append(Paragraph(f"<b>Objective &amp; Overview:</b> {_safe(brief.overview or 'Project scope derived from client request.')}", body))
    story.append(
        Paragraph(
            f"<b>Original Client Request:</b> &ldquo;{_safe(original_text)}&rdquo;",
            small_muted,
        )
    )
    story.append(
        Paragraph(
            f"<b>Scope Snapshot:</b> {len(brief.confirmed)} Confirmed &nbsp;&bull;&nbsp; "
            f"{len(brief.unclear)} Unclear / To Be Confirmed &nbsp;&bull;&nbsp; "
            f"{len(brief.missing)} Missing Decisions",
            body,
        )
    )

    # 3. Confirmed Requirements
    story.append(Paragraph("2. Confirmed Requirements", h2))
    if brief.confirmed:
        rows = [[Paragraph("<b>Requirement</b>", body), Paragraph("<b>Client Evidence (Exact Quote)</b>", body)]]
        for item in brief.confirmed:
            rows.append([
                Paragraph(_safe(item.text), body),
                Paragraph(f"&ldquo;{_safe(item.quote)}&rdquo;" if item.quote else "—", small_muted),
            ])
        table = Table(rows, colWidths=[3.4 * inch, 3.6 * inch], repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), _LIGHT_BG),
                    ("GRID", (0, 0), (-1, -1), 0.5, _BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
        story.append(table)
    else:
        story.append(Paragraph("No confirmed requirements have been finalized yet.", small_muted))

    # 4. Deliverables
    story.append(Paragraph("3. Expected Deliverables", h2))
    if brief.deliverables:
        rows = [[
            Paragraph("<b>Status</b>", body),
            Paragraph("<b>Deliverable</b>", body),
            Paragraph("<b>Completion Criteria</b>", body),
        ]]
        for d in brief.deliverables:
            status = "[x] Done" if d.done else "[ ] Pending"
            rows.append([
                Paragraph(status, body),
                Paragraph(_safe(d.text), body),
                Paragraph("Implemented, reviewed, and approved against confirmed scope.", small_muted),
            ])
        table = Table(rows, colWidths=[1.0 * inch, 3.3 * inch, 2.7 * inch], repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), _LIGHT_BG),
                    ("GRID", (0, 0), (-1, -1), 0.5, _BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
        story.append(table)
    else:
        story.append(Paragraph("Deliverables will be finalized once core requirements are confirmed.", small_muted))

    # 5. Clarification Questions for the Client
    story.append(Paragraph("4. Clarification Questions for the Client", h2))
    if brief.questions:
        grouped: dict[str, list[tuple[str, Question]]] = {}
        for q in brief.questions:
            cat, prio = _categorize_question(q, brief)
            grouped.setdefault(cat, []).append((prio, q))

        for category, items in grouped.items():
            story.append(Paragraph(f"<b>{_safe(category)}</b>", body))
            rows = [[
                Paragraph("<b>Priority</b>", body),
                Paragraph("<b>Question</b>", body),
                Paragraph("<b>Client Response</b>", body),
            ]]
            for prio, q in items:
                rows.append([
                    Paragraph(_safe(prio), body),
                    Paragraph(_safe(q.text), body),
                    Paragraph("<br/><br/>", body),
                ])
            table = Table(rows, colWidths=[0.85 * inch, 3.45 * inch, 2.7 * inch], repeatRows=1)
            table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), _LIGHT_BG),
                        ("GRID", (0, 0), (-1, -1), 0.5, _BORDER),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                        ("LEFTPADDING", (0, 0), (-1, -1), 7),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                    ]
                )
            )
            story.append(table)
            story.append(Spacer(1, 6))
    else:
        story.append(Paragraph("All open questions have been resolved.", small_muted))

    # 6. Assumptions & Pending Decisions
    story.append(Paragraph("5. Assumptions &amp; Pending Decisions", h2))
    story.append(
        Paragraph(
            "Items below are <b>not</b> confirmed requirements. They require explicit client confirmation before execution.",
            small_muted,
        )
    )
    if brief.unclear:
        story.append(Paragraph("<b>Ambiguous / Needs Clarification:</b>", body))
        for item in brief.unclear:
            quote_part = f" (&ldquo;{_safe(item.quote)}&rdquo;)" if item.quote else ""
            story.append(Paragraph(f"&bull; {_safe(item.text)}{quote_part}", body))
    if brief.missing:
        story.append(Paragraph("<b>Missing Decisions Requiring Client Approval:</b>", body))
        for item in brief.missing:
            story.append(Paragraph(f"&bull; {_safe(item.text)}", body))
    if not brief.unclear and not brief.missing:
        story.append(Paragraph("No pending assumptions or missing decisions.", body))

    # 7. Next Steps
    story.append(Paragraph("6. Next Steps", h2))
    steps = [
        "Review Confirmed Requirements and Deliverables above for accuracy.",
        "Provide written answers to the Clarification Questions in Section 4.",
        "Approve pending scope, timeline, and budget decisions before development begins.",
    ]
    for idx, step in enumerate(steps, start=1):
        story.append(Paragraph(f"{idx}. {step}", body))

    doc.build(story, onFirstPage=_draw_page_footer, onLaterPages=_draw_page_footer)
    return buf.getvalue()
