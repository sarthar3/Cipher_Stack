import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMockAuth } from "@/lib/mock-auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CipherStack — Dependency Risk & License Auditor" },
      {
        name: "description",
        content:
          "Open-source dependency risk and license auditor for your team. Continuous scans, plain-English risk summaries, and safer alternatives.",
      },
      { property: "og:title", content: "CipherStack — Dependency Risk & License Auditor" },
      {
        property: "og:description",
        content:
          "Continuous OSS dependency & license auditing with plain-English risk summaries.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.42c.58.11.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.35-1.3-1.71-1.3-1.71-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.79 2.73 1.27 3.4.97.1-.76.4-1.27.74-1.56-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.2-3.1-.12-.3-.52-1.48.11-3.08 0 0 .97-.31 3.2 1.18a11 11 0 0 1 5.83 0c2.22-1.49 3.19-1.18 3.19-1.18.63 1.6.23 2.78.11 3.08.75.81 1.2 1.84 1.2 3.1 0 4.43-2.69 5.41-5.25 5.69.41.36.78 1.05.78 2.12v3.14c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function Landing() {
  const { user, ready, signIn } = useMockAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (ready && user) navigate({ to: "/dashboard" });
  }, [ready, user, navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground font-bold">
              D
            </span>
            <span className="text-lg font-semibold tracking-tight">CipherStack</span>
          </Link>
          <a
            href="https://github.com"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Docs
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        <section className="grid gap-12 py-20 md:grid-cols-2 md:items-center md:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Open source · Free forever
            </span>
            <h1 className="mt-5 text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
              CipherStack
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted-foreground">
              Open-source dependency risk &amp; license auditor for your team. Continuous
              scans, plain-English risk summaries, and safer alternatives — for every repo.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={signIn}
                className="inline-flex items-center gap-2 rounded-md bg-foreground px-5 py-3 text-sm font-medium text-background transition hover:opacity-90"
              >
                <GitHubIcon className="h-4 w-4" />
                Sign in with GitHub
              </button>
              <a
                href="#features"
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                See how it works →
              </a>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Demo mode: click to explore the dashboard with sample data.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>ecommerce-api</span>
              <span>Scanned 2h ago</span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-4xl font-semibold">72</span>
              <span className="text-sm text-muted-foreground">/ 100 risk</span>
              <span className="ml-auto rounded-full bg-yellow-500/15 px-2 py-0.5 text-xs font-medium text-yellow-700 dark:text-yellow-400">
                Medium
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-yellow-500" style={{ width: "72%" }} />
            </div>
            <div className="mt-6 space-y-3 text-sm">
              {[
                ["lodash 4.17.15", "High · CVE-2020-8203"],
                ["express 4.18.2", "Medium · CVE-2024-29041"],
                ["jsonwebtoken 8.5.1", "Critical · CVE-2022-23529"],
              ].map(([pkg, sev]) => (
                <div key={pkg} className="flex items-center justify-between border-b border-border/60 pb-2 last:border-none last:pb-0">
                  <span className="font-mono text-xs">{pkg}</span>
                  <span className="text-xs text-muted-foreground">{sev}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="grid gap-6 border-t border-border/60 py-16 md:grid-cols-3">
          {[
            {
              title: "Reachability-aware",
              body: "We parse your call graph so dormant CVEs don't drown your inbox.",
            },
            {
              title: "License-safe",
              body: "Flag GPL in proprietary code and suggest permissive alternatives.",
            },
            {
              title: "Plain English",
              body: "LLM summaries explain each risk and how to fix it, in one paragraph.",
            },
          ].map((f) => (
            <div key={f.title} className="rounded-lg border border-border p-5">
              <h3 className="font-medium">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mt-12 border-t border-border/60 py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} CipherStack · Open source
      </footer>
    </div>
  );
}
