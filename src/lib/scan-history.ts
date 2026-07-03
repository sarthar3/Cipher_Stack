import { supabase } from "@/integrations/supabase/client";
import type { ScanResult, VulnFinding, LicenseFinding } from "./scan.functions";
import type { Ecosystem, TimelineEvent } from "./mock-data";

const LEGACY_HISTORY_KEY = (id: string) => `cipherstack.history.${id}`;
const SCHEDULE_KEY = (id: string) => `cipherstack.schedule.${id}`;
const MIGRATION_FLAG = "cipherstack.db-migrated.v1";

export type StoredScan = ScanResult & { id: string; source?: string };

export type Schedule = {
  frequency: "off" | "daily" | "weekly";
  lastRunAt?: string;
};

export type ScanDiff = {
  newVulns: VulnFinding[];
  resolvedVulns: VulnFinding[];
  scoreDelta: number;
  newLicenseIssues: LicenseFinding[];
};

const isBrowser = () => typeof window !== "undefined";

// ---- DB-backed history ----

type Row = {
  id: string;
  project_id: string;
  scanned_at: string;
  risk_score: number;
  payload: unknown;
  source: string | null;
};

function rowToStored(r: Row): StoredScan {
  const p = r.payload as ScanResult;
  return { ...p, id: r.id, source: r.source ?? "manual" };
}

export async function loadHistory(projectId: string): Promise<StoredScan[]> {
  const { data, error } = await supabase
    .from("scans")
    .select("id, project_id, scanned_at, risk_score, payload, source")
    .eq("project_id", projectId)
    .order("scanned_at", { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return (data as Row[]).map(rowToStored);
}

export async function saveScan(
  projectId: string,
  scan: ScanResult,
  source: "manual" | "scheduled" | "github-pr" | "migration" = "manual",
): Promise<StoredScan[]> {
  await supabase.from("scans").insert({
    project_id: projectId,
    scanned_at: scan.scannedAt,
    risk_score: scan.riskScore,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    payload: scan as any,
    source,
  });
  return loadHistory(projectId);
}

/** One-time migration: move localStorage scan history into the DB, then clear it. */
export async function migrateLocalHistoryOnce(): Promise<{ moved: number } | null> {
  if (!isBrowser()) return null;
  if (localStorage.getItem(MIGRATION_FLAG)) return null;

  let moved = 0;
  const legacyKeys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith("cipherstack.history.")) legacyKeys.push(k);
  }

  for (const key of legacyKeys) {
    const projectId = key.slice("cipherstack.history.".length);
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const scans = JSON.parse(raw) as StoredScan[];
      if (!Array.isArray(scans) || scans.length === 0) continue;
      const rows = scans.map((s) => ({
        project_id: projectId,
        scanned_at: s.scannedAt,
        risk_score: s.riskScore,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        payload: s as any,
        source: "migration",
      }));
      const { error } = await supabase.from("scans").insert(rows);
      if (!error) moved += rows.length;
    } catch {
      // ignore corrupt rows
    }
  }

  // Clear legacy keys regardless — flag prevents re-runs
  for (const key of legacyKeys) localStorage.removeItem(key);
  localStorage.setItem(MIGRATION_FLAG, new Date().toISOString());
  return { moved };
}

// ---- Schedule (still local; per-device toggle) ----

export function loadSchedule(projectId: string): Schedule {
  if (!isBrowser()) return { frequency: "off" };
  try {
    const raw = localStorage.getItem(SCHEDULE_KEY(projectId));
    return raw ? (JSON.parse(raw) as Schedule) : { frequency: "off" };
  } catch {
    return { frequency: "off" };
  }
}

export function saveSchedule(projectId: string, schedule: Schedule): void {
  if (!isBrowser()) return;
  localStorage.setItem(SCHEDULE_KEY(projectId), JSON.stringify(schedule));
}

// ---- Diff / timeline (unchanged logic) ----

export function diffScans(prev: ScanResult | undefined, next: ScanResult): ScanDiff {
  if (!prev) {
    return {
      newVulns: next.vulnerabilities,
      resolvedVulns: [],
      scoreDelta: next.riskScore,
      newLicenseIssues: next.licenses.filter(
        (l) => l.category === "strong-copyleft" || l.category === "weak-copyleft",
      ),
    };
  }
  const key = (v: VulnFinding) => `${v.pkg}@${v.version}::${v.id}`;
  const prevSet = new Set(prev.vulnerabilities.map(key));
  const nextSet = new Set(next.vulnerabilities.map(key));
  const newVulns = next.vulnerabilities.filter((v) => !prevSet.has(key(v)));
  const resolvedVulns = prev.vulnerabilities.filter((v) => !nextSet.has(key(v)));

  const prevLic = new Set(
    prev.licenses.filter((l) => l.category !== "permissive").map((l) => `${l.pkg}::${l.category}`),
  );
  const newLicenseIssues = next.licenses.filter(
    (l) =>
      (l.category === "strong-copyleft" || l.category === "weak-copyleft") &&
      !prevLic.has(`${l.pkg}::${l.category}`),
  );

  return {
    newVulns,
    resolvedVulns,
    scoreDelta: next.riskScore - prev.riskScore,
    newLicenseIssues,
  };
}

export function diffToTimelineEvents(diff: ScanDiff, at: Date): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const date = at.toLocaleDateString(undefined, { month: "short", day: "2-digit" });

  if (diff.newVulns.length > 0) {
    const top = [...diff.newVulns].sort((a, b) => sevRank(b.severity) - sevRank(a.severity))[0];
    events.push({
      date,
      kind: "cve",
      title: `${diff.newVulns.length} new ${diff.newVulns.length === 1 ? "advisory" : "advisories"} detected`,
      detail: `Includes ${top.id} in ${top.pkg}@${top.version} (${top.severity})`,
    });
  }
  if (diff.resolvedVulns.length > 0) {
    events.push({
      date,
      kind: "clear",
      title: `${diff.resolvedVulns.length} ${diff.resolvedVulns.length === 1 ? "advisory" : "advisories"} resolved`,
      detail: diff.resolvedVulns.slice(0, 3).map((v) => v.id).join(", "),
    });
  }
  if (diff.newLicenseIssues.length > 0) {
    events.push({
      date,
      kind: "cve",
      title: `${diff.newLicenseIssues.length} new license concern${diff.newLicenseIssues.length === 1 ? "" : "s"}`,
      detail: diff.newLicenseIssues.map((l) => `${l.pkg} (${l.license})`).join(", "),
    });
  }
  if (events.length === 0) {
    events.push({
      date,
      kind: "clear",
      title: "Scan complete — no changes",
      detail: `Risk score stable at ${Math.round(diff.scoreDelta)} delta`,
    });
  }
  return events;
}

function sevRank(s: string): number {
  return s === "Critical" ? 4 : s === "High" ? 3 : s === "Medium" ? 2 : 1;
}

// ---- semver ----

export function compareSemver(a: string, b: string): number {
  const pa = parseVer(a);
  const pb = parseVer(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function parseVer(v: string): [number, number, number] {
  const clean = v.replace(/^[^\d]+/, "").split(/[-+]/)[0];
  const parts = clean.split(".").map((p) => Number.parseInt(p, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

// ---- upgrade plan ----

export type UpgradeSuggestion = {
  pkg: string;
  current: string;
  suggested: string;
  reason: string;
  severity: "Critical" | "High" | "Medium" | "Low";
};

export function computeUpgrades(scan: ScanResult): UpgradeSuggestion[] {
  const byPkg = new Map<string, VulnFinding[]>();
  for (const v of scan.vulnerabilities) {
    if (!v.fixedVersion) continue;
    const arr = byPkg.get(v.pkg) ?? [];
    arr.push(v);
    byPkg.set(v.pkg, arr);
  }
  const out: UpgradeSuggestion[] = [];
  for (const [pkg, vulns] of byPkg) {
    let best = vulns[0].fixedVersion!;
    for (const v of vulns) {
      if (v.fixedVersion && compareSemver(v.fixedVersion, best) > 0) best = v.fixedVersion;
    }
    const top = [...vulns].sort((a, b) => sevRank(b.severity) - sevRank(a.severity))[0];
    out.push({
      pkg,
      current: vulns[0].version,
      suggested: best,
      severity: top.severity,
      reason: `Fixes ${vulns.length} advisor${vulns.length === 1 ? "y" : "ies"} (top: ${top.id})`,
    });
  }
  return out.sort((a, b) => sevRank(b.severity) - sevRank(a.severity));
}

export function renderPatchPlan(
  ecosystem: Ecosystem,
  upgrades: UpgradeSuggestion[],
): { filename: string; content: string } {
  if (ecosystem === "npm") {
    const deps = upgrades.reduce<Record<string, string>>((acc, u) => {
      acc[u.pkg] = `^${u.suggested}`;
      return acc;
    }, {});
    return {
      filename: "package.json.patch",
      content: JSON.stringify({ dependencies: deps }, null, 2),
    };
  }
  const lines = upgrades.map((u) => `${u.pkg}>=${u.suggested}`);
  return {
    filename: "requirements.txt.patch",
    content: lines.join("\n") + "\n",
  };
}
