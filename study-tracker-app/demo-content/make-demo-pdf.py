from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


base_dir = Path(__file__).resolve().parent
source_path = base_dir / "pdf-source-biology-transport.txt"
pdf_path = base_dir / "biology-transport-demo-upload.pdf"

styles = getSampleStyleSheet()
title_style = styles["Title"]
heading_style = styles["Heading2"]
body_style = styles["BodyText"]
body_style.fontName = "Helvetica"
body_style.fontSize = 11
body_style.leading = 16

text = source_path.read_text(encoding="utf-8").strip()
lines = text.splitlines()

story = [
    Paragraph("Biology Demo Notes", title_style),
    Paragraph("Cell Membranes and Transport", heading_style),
    Spacer(1, 6 * mm),
]

for paragraph in "\n".join(lines[2:]).split("\n\n"):
    story.append(Paragraph(paragraph.strip(), body_style))
    story.append(Spacer(1, 4 * mm))

doc = SimpleDocTemplate(
    str(pdf_path),
    pagesize=A4,
    rightMargin=18 * mm,
    leftMargin=18 * mm,
    topMargin=18 * mm,
    bottomMargin=18 * mm,
)
doc.build(story)
print(pdf_path)
