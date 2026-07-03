import { jsPDF } from "jspdf";
import type { ScanResult } from "./scan.functions";
import type { UpgradeSuggestion } from "./scan-history";

export function downloadJson(projectName: string, scan: ScanResult, upgrades: UpgradeSuggestion[]) {
  const payload = {
    project: projectName,
    generatedAt: new Date().toISOString(),
    scan,
    upgrades,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  triggerDownload(blob, `${slug(projectName)}-cipherstack-report.json`);
}

export function downloadPdf(projectName: string, scan: ScanResult, upgrades: UpgradeSuggestion[]) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const marginX = 48;
  let y = 56;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - marginX * 2;

  const ensure = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 56;
    }
  };
  const text = (str: string, opts: { size?: number; bold?: boolean; color?: [number, number, number] } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.size ?? 10);
    doc.setTextColor(...(opts.color ?? [30, 30, 30]));
    const lines = doc.splitTextToSize(str, contentWidth);
    ensure(lines.length * (opts.size ?? 10) * 1.2);
    doc.text(lines, marginX, y);
    y += lines.length * (opts.size ?? 10) * 1.2 + 4;
  };
  const rule = () => {
    ensure(10);
    doc.setDrawColor(220);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 10;
  };

  text("CipherStack Risk Report", { size: 20, bold: true });
  text(projectName, { size: 14, bold: true, color: [80, 80, 80] });
  text(
    `Generated ${new Date().toLocaleString()} · Ecosystem: ${scan.ecosystem} · Packages scanned: ${scan.packageCount}`,
    { size: 9, color: [110, 110, 110] },
  );
  rule();

  text("Risk score", { size: 11, bold: true });
  text(`${scan.riskScore} / 100`, { size: 22, bold: true, color: scoreColor(scan.riskScore) });
  y += 4;

  text("Summary", { size: 11, bold: true });
  text(scan.aiSummary || "No AI summary available for this scan.", { size: 10 });
  rule();

  text(`Vulnerabilities (${scan.vulnerabilities.length})`, { size: 12, bold: true });
  if (scan.vulnerabilities.length === 0) {
    text("No known vulnerabilities across scanned packages.", { size: 10, color: [100, 100, 100] });
  } else {
    for (const v of scan.vulnerabilities.slice(0, 30)) {
      text(`• [${v.severity}] ${v.pkg}@${v.version} — ${v.id}`, { size: 10, bold: true });
      if (v.fixedVersion) text(`  Fixed in ${v.fixedVersion}`, { size: 9, color: [90, 140, 90] });
      if (v.summary) text(`  ${v.summary}`, { size: 9, color: [80, 80, 80] });
    }
    if (scan.vulnerabilities.length > 30) {
      text(`… and ${scan.vulnerabilities.length - 30} more`, { size: 9, color: [110, 110, 110] });
    }
  }
  rule();

  const licenseIssues = scan.licenses.filter(
    (l) => l.category === "strong-copyleft" || l.category === "weak-copyleft" || l.category === "unknown",
  );
  text(`License conflicts (${licenseIssues.length})`, { size: 12, bold: true });
  if (licenseIssues.length === 0) {
    text("No copyleft or unknown-license packages detected.", { size: 10, color: [100, 100, 100] });
  } else {
    for (const l of licenseIssues) {
      text(`• ${l.pkg}@${l.version} — ${l.license} (${l.category})`, { size: 10 });
      if (l.suggestedAlternative) text(`  Alternative: ${l.suggestedAlternative}`, { size: 9, color: [80, 80, 80] });
    }
  }
  rule();

  text(`Upgrade recommendations (${upgrades.length})`, { size: 12, bold: true });
  if (upgrades.length === 0) {
    text("No upgrades required.", { size: 10, color: [100, 100, 100] });
  } else {
    for (const u of upgrades) {
      text(`• ${u.pkg}: ${u.current} → ${u.suggested}  [${u.severity}]`, { size: 10, bold: true });
      text(`  ${u.reason}`, { size: 9, color: [80, 80, 80] });
    }
  }

  doc.save(`${slug(projectName)}-cipherstack-report.pdf`);
}

function scoreColor(score: number): [number, number, number] {
  if (score >= 70) return [200, 40, 40];
  if (score >= 35) return [200, 140, 30];
  return [40, 140, 70];
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
