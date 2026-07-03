import { useState } from "react";
import type { Ecosystem, Severity } from "@/lib/mock-data";
import { renderPatchPlan, type UpgradeSuggestion } from "@/lib/scan-history";

const SEV_BADGE: Record<Severity, string> = {
  Critical: "bg-red-600/15 text-red-700 dark:text-red-400 border-red-600/30",
  High: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25",
  Medium: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/25",
  Low: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
};

export function UpgradePlan({
  upgrades,
  ecosystem,
}: {
  upgrades: UpgradeSuggestion[];
  ecosystem: Ecosystem;
}) {
  const [showPatch, setShowPatch] = useState(false);
  const [copied, setCopied] = useState(false);

  if (upgrades.length === 0) {
    return (
      <div className="mt-8 rounded-xl border border-border bg-card p-5">
        <h3 className="font-semibold">Upgrade recommendations</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          No fixable advisories in the latest scan. Nothing to bump.
        </p>
      </div>
    );
  }

  const patch = renderPatchPlan(ecosystem, upgrades);

  const copyPatch = async () => {
    await navigator.clipboard.writeText(patch.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mt-8 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Upgrade recommendations</h3>
          <p className="text-xs text-muted-foreground">
            Concrete semver targets pulled from OSV "fixed" ranges.
          </p>
        </div>
        <button
          onClick={() => setShowPatch((v) => !v)}
          className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
        >
          {showPatch ? "Hide patch plan" : `Show patch (${patch.filename})`}
        </button>
      </div>

      <ul className="mt-4 space-y-2">
        {upgrades.map((u) => (
          <li
            key={u.pkg}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 p-3"
          >
            <div className="min-w-0">
              <div className="font-mono text-sm">
                {u.pkg}{" "}
                <span className="text-muted-foreground">{u.current}</span>{" "}
                <span className="text-muted-foreground">→</span>{" "}
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  {u.suggested}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">{u.reason}</div>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${SEV_BADGE[u.severity]}`}
            >
              {u.severity}
            </span>
          </li>
        ))}
      </ul>

      {showPatch && (
        <div className="mt-4 overflow-hidden rounded-md border border-border/60">
          <div className="flex items-center justify-between border-b border-border/60 bg-muted/50 px-3 py-1.5">
            <span className="font-mono text-xs">{patch.filename}</span>
            <button
              onClick={copyPatch}
              className="rounded border border-border bg-background px-2 py-0.5 text-[11px] hover:bg-muted"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="max-h-64 overflow-auto bg-background p-3 text-xs">
            <code>{patch.content}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
