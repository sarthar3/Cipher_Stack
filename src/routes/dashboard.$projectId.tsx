import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  getProject,
  type Severity,
  type RiskLevel,
  type ProjectDetail,
  type Dependency,
  type TimelineEvent,
} from "@/lib/mock-data";
import {
  scanDependencies,
  type ScanResult,
  type VulnFinding,
  type LicenseFinding,
} from "@/lib/scan.functions";
import {
  computeUpgrades,
  diffScans,
  diffToTimelineEvents,
  loadHistory,
  loadSchedule,
  migrateLocalHistoryOnce,
  saveScan,
  saveSchedule,
  type Schedule,
  type StoredScan,
} from "@/lib/scan-history";
import { downloadJson, downloadPdf } from "@/lib/export-report";
import { DependencyDrawer } from "@/components/DependencyDrawer";
import { UpgradePlan } from "@/components/UpgradePlan";
import { ScanScheduler } from "@/components/ScanScheduler";

export const Route = createFileRoute("/dashboard/$projectId")({
  loader: ({ params }) => {
    const project = getProject(params.projectId);
    if (!project) throw notFound();
    return { project };
  },
  component: ProjectDetailPage,
  notFoundComponent: ProjectNotFound,
});

const RISK_TEXT: Record<RiskLevel, string> = {
  Low: "text-emerald-600 dark:text-emerald-400",
  Medium: "text-yellow-600 dark:text-yellow-400",
  High: "text-red-600 dark:text-red-400",
};

const SEV_BADGE: Record<Severity, string> = {
  Critical: "bg-red-600/15 text-red-700 dark:text-red-400 border-red-600/30",
  High: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25",
  Medium: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/25",
  Low: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
};

const TIMELINE_DOT: Record<string, string> = {
  cve: "bg-red-500",
  upgrade: "bg-blue-500",
  add: "bg-purple-500",
  clear: "bg-emerald-500",
};

const LICENSE_BADGE: Record<LicenseFinding["category"], string> = {
  permissive: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  "weak-copyleft": "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/25",
  "strong-copyleft": "bg-red-600/15 text-red-700 dark:text-red-400 border-red-600/30",
  unknown: "bg-muted text-muted-foreground border-border",
  proprietary: "bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/25",
};

function ProjectNotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-xl font-semibold">Project not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We couldn't find that repository in your workspace.
      </p>
      <Link
        to="/dashboard"
        className="mt-6 inline-flex rounded-md border border-border px-4 py-2 text-sm hover:bg-muted"
      >
        ← Back to dashboard
      </Link>
    </div>
  );
}

function ProjectDetailPage() {
  const { project } = Route.useLoaderData() as { project: ProjectDetail };
  const [query, setQuery] = useState("");
  const [sev, setSev] = useState<Severity | "All">("All");
  const [lic, setLic] = useState<LicenseFinding["category"] | "All">("All");

  const [openDep, setOpenDep] = useState<Dependency | null>(null);
  const [history, setHistory] = useState<StoredScan[]>([]);
  const [schedule, setSchedule] = useState<Schedule>({ frequency: "off" });
  const [autoNotice, setAutoNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const migration = await migrateLocalHistoryOnce();
      const rows = await loadHistory(project.id);
      if (cancelled) return;
      setHistory(rows);
      setSchedule(loadSchedule(project.id));
      if (migration && migration.moved > 0) {
        setAutoNotice(`Migrated ${migration.moved} scan${migration.moved === 1 ? "" : "s"} from this browser into the shared workspace.`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [project.id]);

  const scanFn = useServerFn(scanDependencies);
  const scan = useMutation<ScanResult, Error, void>({
    mutationFn: () =>
      scanFn({
        data: {
          ecosystem: project.ecosystem,
          packages: project.dependencies.map((d: Dependency) => ({
            name: d.name,
            version: d.current,
          })),
        },
      }),
    onSuccess: async (result) => {
      const prev = history[0];
      const diff = diffScans(prev, result);
      const next = await saveScan(project.id, result, "manual");
      setHistory(next);
      const updatedSchedule: Schedule = { ...schedule, lastRunAt: new Date().toISOString() };
      saveSchedule(project.id, updatedSchedule);
      setSchedule(updatedSchedule);
      if (diff.newVulns.length > 0) {
        setAutoNotice(
          `${diff.newVulns.length} new advisor${diff.newVulns.length === 1 ? "y" : "ies"} since last scan.`,
        );
      } else if (diff.resolvedVulns.length > 0) {
        setAutoNotice(`${diff.resolvedVulns.length} advisories resolved since last scan.`);
      } else {
        setAutoNotice(null);
      }
    },
  });


  const latest: ScanResult | null = scan.data ?? history[0] ?? null;
  const upgrades = useMemo(
    () => (latest ? computeUpgrades(latest) : []),
    [latest],
  );

  const licenseByPkg = useMemo(() => {
    const map = new Map<string, LicenseFinding["category"]>();
    if (latest) {
      for (const l of latest.licenses) map.set(l.pkg.toLowerCase(), l.category);
    }
    return map;
  }, [latest]);

  const filtered = useMemo<Dependency[]>(
    () =>
      project.dependencies.filter((d: Dependency) => {
        if (sev !== "All" && d.severity !== sev) return false;
        if (query !== "" && !d.name.toLowerCase().includes(query.toLowerCase())) return false;
        if (lic !== "All") {
          const cat = licenseByPkg.get(d.name.toLowerCase());
          if (cat !== lic) return false;
        }
        return true;
      }),
    [project.dependencies, query, sev, lic, licenseByPkg],
  );


  const mergedTimeline: TimelineEvent[] = useMemo(() => {
    const historyEvents: TimelineEvent[] = [];
    for (let i = 0; i < history.length; i++) {
      const current = history[i];
      const prev = history[i + 1];
      const diff = diffScans(prev, current);
      historyEvents.push(...diffToTimelineEvents(diff, new Date(current.scannedAt)));
    }
    return [...historyEvents, ...project.timeline];
  }, [history, project.timeline]);

  return (
    <>
      <Link
        to="/dashboard"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Back to projects
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.language} · Last scanned {project.lastScanned} · {project.dependencyCount} dependencies
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <button
            onClick={() => scan.mutate()}
            disabled={scan.isPending}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-60"
          >
            {scan.isPending ? "Scanning…" : "Run live scan"}
          </button>
          <button
            onClick={() => latest && downloadJson(project.name, latest, upgrades)}
            disabled={!latest}
            className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-40"
          >
            Export JSON
          </button>
          <button
            onClick={() => latest && downloadPdf(project.name, latest, upgrades)}
            disabled={!latest}
            className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-40"
          >
            Export PDF
          </button>
          <div className="rounded-xl border border-border bg-card px-6 py-4 text-right">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              Risk score
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-4xl font-semibold ${RISK_TEXT[project.riskLevel]}`}>
                {latest ? latest.riskScore : project.riskScore}
              </span>
              <span className="text-sm text-muted-foreground">/100</span>
              <span className={`ml-2 text-sm font-medium ${RISK_TEXT[project.riskLevel]}`}>
                {latest ? liveRiskLevel(latest.riskScore) : project.riskLevel}
              </span>
            </div>
            {latest && (
              <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                {scan.data ? "Live" : "Cached"} · {new Date(latest.scannedAt).toLocaleTimeString()}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6">
        <ScanScheduler
          projectId={project.id}
          schedule={schedule}
          onScheduleChange={setSchedule}
          onTrigger={() => {
            if (!scan.isPending) scan.mutate();
          }}
          lastRunAt={schedule.lastRunAt}
          isScanning={scan.isPending}
        />
      </div>

      {autoNotice && (
        <div className="mt-4 rounded-md border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
          {autoNotice}
        </div>
      )}

      {scan.error && (
        <div className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-400">
          Scan failed: {scan.error.message}
        </div>
      )}

      <div className="mt-8 rounded-xl border border-border bg-gradient-to-br from-primary/5 to-transparent p-5">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <span className="grid h-5 w-5 place-items-center rounded bg-primary/15 text-primary">
            AI
          </span>
          Risk Summary
          {latest && !latest.aiError && (
            <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
              Live · OSV + SPDX
            </span>
          )}
        </div>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">
          {latest?.aiSummary || project.aiSummary}
        </p>
        {latest?.aiError && (
          <p className="mt-2 text-xs text-muted-foreground">AI note: {latest.aiError}</p>
        )}
      </div>

      {latest && <LiveFindings result={latest} />}
      {latest && <UpgradePlan upgrades={upgrades} ecosystem={project.ecosystem} />}

      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Dependencies</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search packages…"
                className="w-52 rounded-md border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
              />
              <select
                value={sev}
                onChange={(e) => setSev(e.target.value as Severity | "All")}
                className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                aria-label="Filter by severity"
              >
                <option value="All">All severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <select
                value={lic}
                onChange={(e) => setLic(e.target.value as LicenseFinding["category"] | "All")}
                disabled={!latest}
                title={latest ? "Filter by license category" : "Run a scan first"}
                className="rounded-md border border-border bg-background px-2 py-1.5 text-sm disabled:opacity-50"
                aria-label="Filter by license category"
              >
                <option value="All">All licenses</option>
                <option value="permissive">Permissive</option>
                <option value="weak-copyleft">Weak copyleft</option>
                <option value="strong-copyleft">Strong copyleft</option>
                <option value="proprietary">Proprietary</option>
                <option value="unknown">Unknown</option>
              </select>

            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Current</th>
                  <th className="px-4 py-3">Latest</th>
                  <th className="px-4 py-3">Severity</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">
                      No packages match your filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((d: Dependency) => (
                    <tr
                      key={d.name}
                      onClick={() => setOpenDep(d)}
                      className="cursor-pointer border-t border-border/60 hover:bg-muted/40"
                    >
                      <td className="px-4 py-3 font-mono text-xs">
                        {d.name}
                        {d.advisory && (
                          <div className="mt-0.5 text-[10px] text-muted-foreground">
                            {d.advisory}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{d.current}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {d.latest}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${SEV_BADGE[d.severity]}`}
                        >
                          {d.severity}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Click any package to see its OSV matches and SPDX license.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Risk Timeline</h2>
          <ol className="mt-4 space-y-5 border-l border-border pl-5">
            {mergedTimeline.map((e: TimelineEvent, i: number) => (
              <li key={i} className="relative">
                <span
                  className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-background ${TIMELINE_DOT[e.kind]}`}
                />
                <div className="text-xs text-muted-foreground">{e.date}</div>
                <div className="mt-0.5 text-sm font-medium">{e.title}</div>
                <div className="text-xs text-muted-foreground">{e.detail}</div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {openDep && (
        <DependencyDrawer
          dep={openDep}
          scan={latest}
          onClose={() => setOpenDep(null)}
        />
      )}
    </>
  );
}

function liveRiskLevel(score: number): RiskLevel {
  if (score >= 70) return "High";
  if (score >= 35) return "Medium";
  return "Low";
}

function LiveFindings({ result }: { result: ScanResult }) {
  const sortedVulns = [...result.vulnerabilities].sort(
    (a, b) => rank(b.severity) - rank(a.severity),
  );
  const licenseIssues = result.licenses.filter(
    (l) =>
      l.category === "strong-copyleft" ||
      l.category === "weak-copyleft" ||
      l.category === "unknown",
  );

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Live vulnerabilities</h3>
          <span className="text-xs text-muted-foreground">
            {sortedVulns.length} from OSV.dev
          </span>
        </div>
        {sortedVulns.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No known vulnerabilities across scanned packages.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {sortedVulns.slice(0, 10).map((v: VulnFinding) => (
              <li key={`${v.pkg}-${v.id}`} className="rounded-md border border-border/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <a
                    href={v.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs hover:underline"
                  >
                    {v.pkg}@{v.version}
                  </a>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${SEV_BADGE[v.severity]}`}
                  >
                    {v.severity}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {v.id}
                  {v.fixedVersion ? ` · fixed in ${v.fixedVersion}` : " · no fix published"}
                </div>
                {v.summary && (
                  <p className="mt-2 line-clamp-2 text-xs">{v.summary}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">License audit</h3>
          <span className="text-xs text-muted-foreground">
            SPDX · {result.licenses.length} packages
          </span>
        </div>
        {licenseIssues.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No copyleft or unknown-license packages detected.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {licenseIssues.slice(0, 10).map((l: LicenseFinding) => (
              <li key={l.pkg} className="rounded-md border border-border/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs">
                    {l.pkg}@{l.version}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${LICENSE_BADGE[l.category]}`}
                  >
                    {l.license || "unknown"}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {l.category.replace("-", " ")}
                  {l.suggestedAlternative ? ` · try ${l.suggestedAlternative}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function rank(s: Severity): number {
  return s === "Critical" ? 4 : s === "High" ? 3 : s === "Medium" ? 2 : 1;
}
