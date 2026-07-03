import { createServerFn } from "@tanstack/react-start";
import type { Ecosystem, Severity } from "./mock-data";

// ---- Cache & retry helpers ----
// In-process TTL cache. Persists between server function invocations on the
// same worker instance — cuts repeat OSV/npm/PyPI calls during recurring scans.

const OSV_TTL_MS = 30 * 60 * 1000; // 30 min
const LICENSE_TTL_MS = 24 * 60 * 60 * 1000; // 24 h
const CACHE_MAX = 2000;

type CacheEntry<T> = { value: T; expiresAt: number };
const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) return hit.value;

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = fn()
    .then((value) => {
      if (memoryCache.size >= CACHE_MAX) {
        // drop the oldest ~10%
        const drop = Math.ceil(CACHE_MAX * 0.1);
        let i = 0;
        for (const k of memoryCache.keys()) {
          memoryCache.delete(k);
          if (++i >= drop) break;
        }
      }
      memoryCache.set(key, { value, expiresAt: Date.now() + ttl });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p as Promise<unknown>);
  return p;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  { attempts = 3, baseDelayMs = 300 }: { attempts?: number; baseDelayMs?: number } = {},
): Promise<Response | null> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, init);
      // Retry on 429 / 5xx; respect Retry-After when present.
      if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
        if (i === attempts - 1) return res;
        const retryAfter = Number(res.headers.get("retry-after"));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 5000)
          : baseDelayMs * 2 ** i + Math.random() * 100;
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i === attempts - 1) break;
      await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** i + Math.random() * 100));
    }
  }
  if (lastErr) console.warn("fetchWithRetry failed:", lastErr);
  return null;
}



// ---- Types ----

export type ScanInput = {
  ecosystem: Ecosystem;
  packages: Array<{ name: string; version: string }>;
};

export type VulnFinding = {
  pkg: string;
  version: string;
  id: string;
  aliases: string[];
  summary: string;
  severity: Severity;
  cvss?: number;
  fixedVersion?: string;
  url: string;
};

export type LicenseFinding = {
  pkg: string;
  version: string;
  license: string;
  category: "permissive" | "weak-copyleft" | "strong-copyleft" | "unknown" | "proprietary";
  suggestedAlternative?: string;
  note?: string;
};

export type ScanResult = {
  scannedAt: string;
  ecosystem: Ecosystem;
  packageCount: number;
  vulnerabilities: VulnFinding[];
  licenses: LicenseFinding[];
  riskScore: number;
  aiSummary: string;
  aiError?: string;
};

// ---- OSV.dev ----

type OsvVuln = {
  id: string;
  aliases?: string[];
  summary?: string;
  details?: string;
  severity?: Array<{ type: string; score: string }>;
  affected?: Array<{
    package?: { name?: string; ecosystem?: string };
    ranges?: Array<{ type?: string; events?: Array<{ introduced?: string; fixed?: string }> }>;
  }>;
  database_specific?: { severity?: string };
};

async function queryOsv(
  ecosystem: Ecosystem,
  name: string,
  version: string,
): Promise<OsvVuln[]> {
  return cached(`osv:${ecosystem}:${name}:${version}`, OSV_TTL_MS, async () => {
    const res = await fetchWithRetry("https://api.osv.dev/v1/query", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ version, package: { name, ecosystem } }),
    });
    if (!res || !res.ok) return [];
    const data = (await res.json()) as { vulns?: OsvVuln[] };
    return data.vulns ?? [];
  });
}


function parseCvssScore(vuln: OsvVuln): number | undefined {
  const entry = vuln.severity?.find((s) => s.type?.startsWith("CVSS"));
  if (!entry) return undefined;
  // CVSS vector, extract base score by looking for /S:… no — the API returns full vector.
  // We can't compute the score from vector without a lib; use database_specific severity as fallback.
  const match = entry.score.match(/CVSS:[\d.]+\/([^/]+)/);
  // Try numeric score directly if provided as bare number.
  const asNum = Number(entry.score);
  if (!Number.isNaN(asNum)) return asNum;
  return match ? undefined : undefined;
}

function severityFromVuln(vuln: OsvVuln, cvss?: number): Severity {
  if (cvss !== undefined) {
    if (cvss >= 9) return "Critical";
    if (cvss >= 7) return "High";
    if (cvss >= 4) return "Medium";
    return "Low";
  }
  const s = (vuln.database_specific?.severity ?? "").toUpperCase();
  if (s === "CRITICAL") return "Critical";
  if (s === "HIGH") return "High";
  if (s === "MODERATE" || s === "MEDIUM") return "Medium";
  if (s === "LOW") return "Low";
  return "Medium";
}

function firstFixedVersion(vuln: OsvVuln, pkgName: string): string | undefined {
  for (const a of vuln.affected ?? []) {
    if (a.package?.name && a.package.name.toLowerCase() !== pkgName.toLowerCase()) continue;
    for (const r of a.ranges ?? []) {
      for (const e of r.events ?? []) {
        if (e.fixed) return e.fixed;
      }
    }
  }
  return undefined;
}

// ---- License lookup ----

const PERMISSIVE = new Set([
  "MIT",
  "MIT-0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "BSD-3-Clause-Clear",
  "Apache-2.0",
  "ISC",
  "0BSD",
  "Unlicense",
  "CC0-1.0",
  "Zlib",
  "Python-2.0",
  "PSF-2.0",
]);
const WEAK_COPYLEFT = new Set(["LGPL-2.1", "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-3.0", "LGPL-3.0-only", "LGPL-3.0-or-later", "MPL-2.0", "EPL-2.0", "EPL-1.0"]);
const STRONG_COPYLEFT = new Set(["GPL-2.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0", "GPL-3.0-only", "GPL-3.0-or-later", "AGPL-3.0", "AGPL-3.0-only", "AGPL-3.0-or-later"]);

function categorizeLicense(raw: string): LicenseFinding["category"] {
  const l = raw.trim();
  if (!l || l.toUpperCase() === "UNKNOWN") return "unknown";
  if (/proprietary|commercial|see-license/i.test(l)) return "proprietary";
  const upper = l.replace(/^\(|\)$/g, "");
  const parts = upper.split(/\s+(?:OR|AND)\s+/i).map((p) => p.trim());
  for (const p of parts) {
    if (STRONG_COPYLEFT.has(p)) return "strong-copyleft";
  }
  for (const p of parts) {
    if (WEAK_COPYLEFT.has(p)) return "weak-copyleft";
  }
  for (const p of parts) {
    if (PERMISSIVE.has(p)) return "permissive";
  }
  return "unknown";
}

async function fetchLicense(
  ecosystem: Ecosystem,
  name: string,
  version: string,
): Promise<string> {
  return cached(`lic:${ecosystem}:${name}:${version}`, LICENSE_TTL_MS, async () => {
    try {
      if (ecosystem === "npm") {
        const res = await fetchWithRetry(
          `https://registry.npmjs.org/${encodeURIComponent(name)}/${encodeURIComponent(version)}`,
          { method: "GET" },
        );
        if (!res || !res.ok) return "";
        const j = (await res.json()) as { license?: string | { type?: string } };
        if (typeof j.license === "string") return j.license;
        if (j.license && typeof j.license === "object") return j.license.type ?? "";
        return "";
      }
      // PyPI
      const res = await fetchWithRetry(
        `https://pypi.org/pypi/${encodeURIComponent(name)}/${encodeURIComponent(version)}/json`,
        { method: "GET" },
      );
      if (!res || !res.ok) return "";
      const j = (await res.json()) as {
        info?: { license?: string; classifiers?: string[] };
      };
      if (j.info?.license && j.info.license.trim()) return j.info.license.trim();
      const cls = j.info?.classifiers ?? [];
      const licCls = cls.find((c) => c.startsWith("License ::"));
      if (licCls) {
        if (licCls.includes("MIT")) return "MIT";
        if (licCls.includes("Apache")) return "Apache-2.0";
        if (licCls.includes("BSD")) return "BSD-3-Clause";
        if (licCls.includes("GNU General Public") && licCls.includes("v3")) return "GPL-3.0";
        if (licCls.includes("GNU Lesser")) return "LGPL-3.0";
        if (licCls.includes("Mozilla")) return "MPL-2.0";
      }
      return "";
    } catch {
      return "";
    }
  });
}


function suggestAlternative(name: string, category: LicenseFinding["category"]): string | undefined {
  if (category !== "strong-copyleft" && category !== "weak-copyleft") return undefined;
  const map: Record<string, string> = {
    "readline-sync": "prompts (MIT)",
    "gnu-parallel": "p-map / p-limit (MIT)",
    "node-gettext": "i18next (MIT)",
  };
  return map[name];
}

// ---- Risk score ----

function computeRiskScore(vulns: VulnFinding[], licenses: LicenseFinding[]): number {
  let score = 0;
  for (const v of vulns) {
    score += v.severity === "Critical" ? 25 : v.severity === "High" ? 15 : v.severity === "Medium" ? 7 : 2;
  }
  for (const l of licenses) {
    if (l.category === "strong-copyleft") score += 20;
    else if (l.category === "weak-copyleft") score += 6;
    else if (l.category === "unknown") score += 2;
  }
  return Math.max(1, Math.min(100, score || 5));
}

// ---- AI summary via Lovable AI Gateway ----

async function summarize(
  ecosystem: Ecosystem,
  vulns: VulnFinding[],
  licenses: LicenseFinding[],
): Promise<{ text: string; error?: string }> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) return { text: "", error: "LOVABLE_API_KEY missing" };

  const topVulns = vulns
    .slice()
    .sort((a, b) => severityRank(b.severity) - severityRank(a.severity))
    .slice(0, 8)
    .map((v) => ({
      pkg: v.pkg,
      version: v.version,
      id: v.id,
      severity: v.severity,
      fix: v.fixedVersion ?? "no fixed version yet",
      summary: v.summary.slice(0, 240),
    }));

  const licenseIssues = licenses.filter(
    (l) => l.category === "strong-copyleft" || l.category === "weak-copyleft",
  );

  const prompt = `You are a security engineer writing for a busy developer.
Ecosystem: ${ecosystem}
Vulnerabilities: ${JSON.stringify(topVulns)}
License concerns: ${JSON.stringify(licenseIssues.map((l) => ({ pkg: l.pkg, license: l.license, category: l.category })))}

Write ONE paragraph (max 5 sentences) in plain English:
- Lead with the single highest risk (package, version, what it enables).
- Recommend the concrete upgrade version if known.
- Mention any license conflict (e.g. GPL in a proprietary app) only if present.
- Be specific. No preamble. No bullet points.`;

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You explain dependency risk in plain, concrete English." },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (res.status === 429) return { text: "", error: "AI rate limit — try again shortly." };
    if (res.status === 402) return { text: "", error: "AI credits exhausted for this workspace." };
    if (!res.ok) return { text: "", error: `AI gateway error ${res.status}` };
    const j = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = j.choices?.[0]?.message?.content?.trim() ?? "";
    return { text };
  } catch (e) {
    return { text: "", error: e instanceof Error ? e.message : "AI request failed" };
  }
}

function severityRank(s: Severity): number {
  return s === "Critical" ? 4 : s === "High" ? 3 : s === "Medium" ? 2 : 1;
}

// ---- Server function ----

export const scanDependencies = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => {
    const d = raw as ScanInput;
    if (!d || (d.ecosystem !== "npm" && d.ecosystem !== "PyPI")) {
      throw new Error("Invalid ecosystem");
    }
    if (!Array.isArray(d.packages) || d.packages.length === 0) {
      throw new Error("packages required");
    }
    if (d.packages.length > 40) throw new Error("Too many packages (max 40)");
    return {
      ecosystem: d.ecosystem,
      packages: d.packages.map((p) => ({
        name: String(p.name),
        version: String(p.version),
      })),
    } satisfies ScanInput;
  })
  .handler(async ({ data }): Promise<ScanResult> => {
    const results = await Promise.all(
      data.packages.map(async ({ name, version }) => {
        const [vulns, licenseRaw] = await Promise.all([
          queryOsv(data.ecosystem, name, version),
          fetchLicense(data.ecosystem, name, version),
        ]);
        return { name, version, vulns, licenseRaw };
      }),
    );

    const vulnerabilities: VulnFinding[] = [];
    const licenses: LicenseFinding[] = [];

    for (const r of results) {
      const licenseStr = r.licenseRaw || "UNKNOWN";
      const category = categorizeLicense(licenseStr);
      licenses.push({
        pkg: r.name,
        version: r.version,
        license: licenseStr,
        category,
        suggestedAlternative: suggestAlternative(r.name, category),
      });

      for (const v of r.vulns) {
        const cvss = parseCvssScore(v);
        const severity = severityFromVuln(v, cvss);
        vulnerabilities.push({
          pkg: r.name,
          version: r.version,
          id: v.id,
          aliases: v.aliases ?? [],
          summary: (v.summary ?? v.details ?? "").slice(0, 400),
          severity,
          cvss,
          fixedVersion: firstFixedVersion(v, r.name),
          url: `https://osv.dev/vulnerability/${encodeURIComponent(v.id)}`,
        });
      }
    }

    const riskScore = computeRiskScore(vulnerabilities, licenses);
    const { text: aiSummary, error: aiError } = await summarize(
      data.ecosystem,
      vulnerabilities,
      licenses,
    );

    return {
      scannedAt: new Date().toISOString(),
      ecosystem: data.ecosystem,
      packageCount: data.packages.length,
      vulnerabilities,
      licenses,
      riskScore,
      aiSummary,
      aiError,
    };
  });
