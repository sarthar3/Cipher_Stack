import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";
import { scanDependencies, type ScanResult } from "@/lib/scan.functions";
import { computeUpgrades } from "@/lib/scan-history";

export const Route = createFileRoute("/api/public/github/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const appId = process.env.GITHUB_APP_ID;
        const privateKey = process.env.GITHUB_APP_PRIVATE_KEY;
        const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;

        if (!appId || !privateKey || !webhookSecret) {
          return json(
            {
              error:
                "GitHub App not configured. Set GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_WEBHOOK_SECRET.",
            },
            503,
          );
        }

        const raw = await request.text();
        const signature = request.headers.get("x-hub-signature-256") ?? "";
        if (!verifySignature(webhookSecret, raw, signature)) {
          return json({ error: "Invalid signature" }, 401);
        }

        const event = request.headers.get("x-github-event") ?? "";
        if (event === "ping") return json({ ok: true, pong: true });
        if (event !== "pull_request") return json({ ok: true, ignored: event });

        let payload: PullRequestEvent;
        try {
          payload = JSON.parse(raw) as PullRequestEvent;
        } catch {
          return json({ error: "Invalid JSON" }, 400);
        }

        const action = payload.action;
        if (!["opened", "reopened", "synchronize", "ready_for_review"].includes(action)) {
          return json({ ok: true, ignored: action });
        }

        const installationId = payload.installation?.id;
        if (!installationId) return json({ error: "Missing installation id" }, 400);

        try {
          const token = await getInstallationToken(appId, privateKey, installationId);
          const [owner, repo] = payload.repository.full_name.split("/");
          const ref = payload.pull_request.head.sha;

          const manifest = await fetchManifest(owner, repo, ref, token);
          if (!manifest) {
            await postComment(
              owner,
              repo,
              payload.pull_request.number,
              token,
              "🛡️ **CipherStack**: no supported manifest (`package.json` or `requirements.txt`) found on this PR — skipping scan.",
            );
            return json({ ok: true, skipped: "no-manifest" });
          }

          const result = await scanDependencies({
            data: { ecosystem: manifest.ecosystem, packages: manifest.packages },
          });

          const body = renderComment(result, payload.pull_request.head.ref);
          await postComment(owner, repo, payload.pull_request.number, token, body);

          // Persist to shared scan history under the repo full name as project id
          const { createClient } = await import("@supabase/supabase-js");
          const supa = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );
          await supa.from("scans").insert({
            project_id: `gh:${payload.repository.full_name}`,
            scanned_at: result.scannedAt,
            risk_score: result.riskScore,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            payload: result as any,
            source: "github-pr",
          });

          return json({ ok: true, commented: true, riskScore: result.riskScore });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Unknown error";
          console.error("CipherStack webhook error:", message);
          return json({ error: message }, 500);
        }
      },
    },
  },
});

// ---- helpers ----

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function verifySignature(secret: string, body: string, header: string): boolean {
  if (!header.startsWith("sha256=")) return false;
  const expected = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function getInstallationToken(
  appId: string,
  privateKeyPem: string,
  installationId: number,
): Promise<string> {
  const pem = privateKeyPem.replace(/\\n/g, "\n");
  const key = await importPKCS8(pem, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const appJwt = await new SignJWT({})
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 8 * 60)
    .setIssuer(appId)
    .sign(key);

  const res = await fetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${appJwt}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "CipherStack-Bot",
      },
    },
  );
  if (!res.ok) throw new Error(`Installation token failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { token: string };
  return data.token;
}

type Manifest = { ecosystem: "npm" | "PyPI"; packages: { name: string; version: string }[] };

async function fetchManifest(
  owner: string,
  repo: string,
  ref: string,
  token: string,
): Promise<Manifest | null> {
  const pkg = await ghFile(owner, repo, "package.json", ref, token);
  if (pkg) {
    try {
      const parsed = JSON.parse(pkg) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = { ...(parsed.dependencies ?? {}), ...(parsed.devDependencies ?? {}) };
      const packages = Object.entries(deps)
        .slice(0, 100)
        .map(([name, version]) => ({ name, version: cleanVersion(version) }));
      if (packages.length > 0) return { ecosystem: "npm", packages };
    } catch {
      // fallthrough
    }
  }
  const reqs = await ghFile(owner, repo, "requirements.txt", ref, token);
  if (reqs) {
    const packages = reqs
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .slice(0, 100)
      .map((line) => {
        const m = line.match(/^([A-Za-z0-9_.\-]+)\s*[=<>~!]{1,2}\s*([^\s;]+)/);
        return m ? { name: m[1], version: m[2] } : { name: line, version: "" };
      })
      .filter((p) => p.version);
    if (packages.length > 0) return { ecosystem: "PyPI", packages };
  }
  return null;
}

async function ghFile(
  owner: string,
  repo: string,
  path: string,
  ref: string,
  token: string,
): Promise<string | null> {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${ref}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.raw",
        "User-Agent": "CipherStack-Bot",
      },
    },
  );
  if (!res.ok) return null;
  return await res.text();
}

function cleanVersion(v: string): string {
  return v.replace(/^[\^~>=<\s]+/, "").split(/[\s|]/)[0] || v;
}

async function postComment(
  owner: string,
  repo: string,
  issueNumber: number,
  token: string,
  body: string,
) {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/comments`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "CipherStack-Bot",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ body }),
    },
  );
  if (!res.ok) throw new Error(`Comment failed: ${res.status} ${await res.text()}`);
}

function renderComment(result: ScanResult, branch: string): string {
  const upgrades = computeUpgrades(result);
  const sevCount = (s: string) =>
    result.vulnerabilities.filter((v) => v.severity === s).length;
  const critical = sevCount("Critical");
  const high = sevCount("High");
  const medium = sevCount("Medium");
  const low = sevCount("Low");
  const licenseIssues = result.licenses.filter(
    (l) => l.category === "strong-copyleft" || l.category === "weak-copyleft",
  );

  const lines: string[] = [];
  lines.push(`## 🛡️ CipherStack risk report — \`${branch}\``);
  lines.push("");
  lines.push(`**Risk score:** ${result.riskScore}/100`);
  lines.push(
    `**Advisories:** ${result.vulnerabilities.length} total — 🔴 ${critical} critical · 🟠 ${high} high · 🟡 ${medium} medium · 🟢 ${low} low`,
  );
  lines.push(`**License concerns:** ${licenseIssues.length}`);
  lines.push("");
  if (result.aiSummary) {
    lines.push("### Summary");
    lines.push(result.aiSummary);
    lines.push("");
  }
  if (upgrades.length > 0) {
    lines.push("### Upgrade recommendations");
    lines.push("| Package | Current | Suggested | Severity | Fixes |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const u of upgrades.slice(0, 15)) {
      lines.push(`| \`${u.pkg}\` | ${u.current} | **${u.suggested}** | ${u.severity} | ${u.reason} |`);
    }
    lines.push("");
  }
  if (licenseIssues.length > 0) {
    lines.push("### License concerns");
    for (const l of licenseIssues.slice(0, 10)) {
      lines.push(`- \`${l.pkg}\` → **${l.license}** (${l.category})`);
    }
    lines.push("");
  }
  lines.push("<sub>Powered by CipherStack · OSV.dev + SPDX</sub>");
  return lines.join("\n");
}

type PullRequestEvent = {
  action: string;
  installation?: { id: number };
  repository: { full_name: string };
  pull_request: {
    number: number;
    head: { sha: string; ref: string };
  };
};
