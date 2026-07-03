import { createFileRoute, Link } from "@tanstack/react-router";
import { PROJECTS, type Project, type RiskLevel } from "@/lib/mock-data";

export const Route = createFileRoute("/dashboard/")({
  component: DashboardHome,
});

const RISK_STYLES: Record<RiskLevel, { bar: string; badge: string }> = {
  Low: {
    bar: "bg-emerald-500",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  Medium: {
    bar: "bg-yellow-500",
    badge: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400",
  },
  High: {
    bar: "bg-red-500",
    badge: "bg-red-500/15 text-red-700 dark:text-red-400",
  },
};

function DashboardHome() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {PROJECTS.length} repositories monitored · Last sync: just now
          </p>
        </div>
        <button className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90">
          Connect repository
        </button>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {PROJECTS.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
    </>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const styles = RISK_STYLES[project.riskLevel];
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{project.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{project.language}</p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles.badge}`}
        >
          {project.riskLevel}
        </span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted-foreground">Risk score</span>
          <span>
            <span className="text-xl font-semibold text-foreground">
              {project.riskScore}
            </span>
            <span className="text-muted-foreground">/100</span>
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full ${styles.bar}`}
            style={{ width: `${project.riskScore}%` }}
          />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground">
        <span>Last scanned {project.lastScanned}</span>
        <span>{project.dependencyCount} deps</span>
      </div>

      <Link
        to="/dashboard/$projectId"
        params={{ projectId: project.id }}
        className="mt-5 inline-flex items-center justify-center rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
      >
        View Details
      </Link>
    </div>
  );
}
