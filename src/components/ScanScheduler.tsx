import { useEffect, useRef } from "react";
import { loadSchedule, saveSchedule, type Schedule } from "@/lib/scan-history";

const INTERVAL_MS: Record<Schedule["frequency"], number> = {
  off: 0,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
};

// For live-polling while page is open (checks every 5 min if it's time)
const POLL_MS = 5 * 60 * 1000;

export function ScanScheduler({
  projectId,
  schedule,
  onScheduleChange,
  onTrigger,
  lastRunAt,
  isScanning,
}: {
  projectId: string;
  schedule: Schedule;
  onScheduleChange: (s: Schedule) => void;
  onTrigger: () => void;
  lastRunAt?: string;
  isScanning: boolean;
}) {
  const triggerRef = useRef(onTrigger);
  triggerRef.current = onTrigger;

  // Recurring: poll periodically and fire if interval elapsed
  useEffect(() => {
    if (schedule.frequency === "off") return;
    const interval = INTERVAL_MS[schedule.frequency];
    const check = () => {
      const current = loadSchedule(projectId);
      const last = current.lastRunAt ? new Date(current.lastRunAt).getTime() : 0;
      if (Date.now() - last >= interval) {
        triggerRef.current();
      }
    };
    check();
    const id = setInterval(check, POLL_MS);
    return () => clearInterval(id);
  }, [projectId, schedule.frequency]);

  const setFreq = (freq: Schedule["frequency"]) => {
    const next: Schedule = { ...schedule, frequency: freq };
    saveSchedule(projectId, next);
    onScheduleChange(next);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Recurring scans
          </div>
          <div className="mt-0.5 text-sm">
            {schedule.frequency === "off"
              ? "Off — scan manually"
              : `Auto-refresh ${schedule.frequency} while this tab is open`}
          </div>
          {lastRunAt && (
            <div className="mt-1 text-[11px] text-muted-foreground">
              Last auto-run: {new Date(lastRunAt).toLocaleString()}
              {isScanning && " · refreshing…"}
            </div>
          )}
        </div>
        <div className="inline-flex overflow-hidden rounded-md border border-border text-xs">
          {(["off", "daily", "weekly"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFreq(f)}
              className={`px-3 py-1.5 ${
                schedule.frequency === f
                  ? "bg-foreground text-background"
                  : "bg-background hover:bg-muted"
              }`}
            >
              {f === "off" ? "Off" : f === "daily" ? "Daily" : "Weekly"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
