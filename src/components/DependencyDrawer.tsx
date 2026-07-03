import { useMemo, useState } from "react";
import type { Dependency, Severity } from "@/lib/mock-data";
import type { LicenseFinding, ScanResult, VulnFinding } from "@/lib/scan.functions";


const SEV_BADGE: Record<Severity, string> = {
  Critical: "bg-red-600/15 text-red-700 dark:text-red-400 border-red-600/30",
  High: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25",
  Medium: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/25",
  Low: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
};

const LICENSE_BADGE: Record<LicenseFinding["category"], string> = {
  permissive: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  "weak-copyleft": "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/25",
  "strong-copyleft": "bg-red-600/15 text-red-700 dark:text-red-400 border-red-600/30",
  unknown: "bg-muted text-muted-foreground border-border",
  proprietary: "bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/25",
};

export function DependencyDrawer({
  dep,
  scan,
  onClose,
}: {
  dep: Dependency;
  scan: ScanResult | null;
  onClose: () => void;
}) {
  const [sevFilter, setSevFilter] = useState<Severity | "All">("All");
  const allMatches: VulnFinding[] = scan
    ? scan.vulnerabilities.filter((v) => v.pkg.toLowerCase() === dep.name.toLowerCase())
    : [];
  const matches = useMemo(
    () => (sevFilter === "All" ? allMatches : allMatches.filter((v) => v.severity === sevFilter)),
    [allMatches, sevFilter],
  );
  const license = scan?.licenses.find((l) => l.pkg.toLowerCase() === dep.name.toLowerCase()) ?? null;


  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <button
        aria-label="Close drawer"
        onClick={onClose}
        className="flex-1 bg-black/40 backdrop-blur-sm"
      />
      <aside className="flex h-full w-full max-w-xl flex-col overflow-hidden bg-background shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Dependency</div>
            <h2 className="mt-1 font-mono text-xl font-semibold">{dep.name}</h2>
            <div className="mt-1 text-sm text-muted-foreground">
              <span className="font-mono">{dep.current}</span> · latest{" "}
              <span className="font-mono">{dep.latest}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md border border-border px-3 py-1 text-sm hover:bg-muted"
          >
            Close
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              SPDX license
            </h3>
            {license ? (
              <div className="mt-3 rounded-md border border-border/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm">{license.license || "unknown"}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${LICENSE_BADGE[license.category]}`}
                  >
                    {license.category.replace("-", " ")}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {licenseNote(license.category)}
                </p>
                {license.suggestedAlternative && (
                  <p className="mt-2 text-xs">
                    Alternative: <span className="font-medium">{license.suggestedAlternative}</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Run a live scan to fetch the SPDX classification for this package.
              </p>
            )}
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                OSV.dev matches
              </h3>
              <span className="text-xs text-muted-foreground">
                {scan
                  ? `${matches.length} of ${allMatches.length} at v${dep.current}`
                  : "no scan yet"}
              </span>
            </div>
            {scan && allMatches.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {(["All", "Critical", "High", "Medium", "Low"] as const).map((s) => {
                  const count =
                    s === "All"
                      ? allMatches.length
                      : allMatches.filter((v) => v.severity === s).length;
                  const active = sevFilter === s;
                  return (
                    <button
                      key={s}
                      onClick={() => setSevFilter(s)}
                      disabled={s !== "All" && count === 0}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background hover:bg-muted disabled:opacity-40 disabled:hover:bg-background"
                      }`}
                    >
                      {s} {count > 0 && <span className="opacity-70">({count})</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {!scan ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Run a live scan to fetch OSV vulnerability matches.
              </p>
            ) : matches.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                {allMatches.length === 0
                  ? `No known advisories affect ${dep.name}@${dep.current}.`
                  : `No ${sevFilter.toLowerCase()}-severity advisories in the current matches.`}
              </p>

            ) : (
              <ul className="mt-3 space-y-3">
                {matches.map((v) => (
                  <li key={v.id} className="rounded-md border border-border/60 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={v.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-sm font-medium hover:underline"
                      >
                        {v.id}
                      </a>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${SEV_BADGE[v.severity]}`}
                      >
                        {v.severity}
                        {v.cvss ? ` · ${v.cvss.toFixed(1)}` : ""}
                      </span>
                    </div>
                    {v.aliases.length > 0 && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        Aliases: {v.aliases.slice(0, 4).join(", ")}
                      </div>
                    )}
                    <div className="mt-1 text-xs">
                      Affected version: <span className="font-mono">{v.version}</span>
                    </div>
                    <div className="mt-1 text-xs">
                      {v.fixedVersion ? (
                        <>
                          Fixed in{" "}
                          <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                            {v.fixedVersion}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">No fixed version published yet</span>
                      )}
                    </div>
                    {v.summary && <p className="mt-2 text-xs leading-relaxed">{v.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function licenseNote(cat: LicenseFinding["category"]): string {
  switch (cat) {
    case "permissive":
      return "Compatible with proprietary and commercial distribution.";
    case "weak-copyleft":
      return "Modifications to the library itself must remain open; safe for dynamic linking.";
    case "strong-copyleft":
      return "May require your product's source to be open-sourced under the same license.";
    case "proprietary":
      return "Custom terms — review manually before shipping.";
    case "unknown":
      return "License metadata missing — verify with the package maintainer.";
  }
}
