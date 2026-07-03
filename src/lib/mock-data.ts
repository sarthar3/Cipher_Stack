export type RiskLevel = "Low" | "Medium" | "High";
export type Severity = "Critical" | "High" | "Medium" | "Low";
export type Ecosystem = "npm" | "PyPI";

export type Project = {
  id: string;
  name: string;
  language: string;
  ecosystem: Ecosystem;
  riskScore: number;
  riskLevel: RiskLevel;
  lastScanned: string;
  dependencyCount: number;
};

export type Dependency = {
  name: string;
  current: string;
  latest: string;
  severity: Severity;
  advisory?: string;
};

export type TimelineEvent = {
  date: string;
  title: string;
  detail: string;
  kind: "cve" | "upgrade" | "add" | "clear";
};

export type ProjectDetail = Project & {
  dependencies: Dependency[];
  timeline: TimelineEvent[];
  aiSummary: string;
};

export const PROJECTS: Project[] = [
  {
    id: "ecommerce-api",
    name: "ecommerce-api",
    language: "JavaScript",
    ecosystem: "npm",
    riskScore: 72,
    riskLevel: "Medium",
    lastScanned: "2 hours ago",
    dependencyCount: 142,
  },
  {
    id: "internal-toolkit",
    name: "internal-toolkit",
    language: "Python",
    ecosystem: "PyPI",
    riskScore: 45,
    riskLevel: "Low",
    lastScanned: "1 day ago",
    dependencyCount: 87,
  },
  {
    id: "user-auth-service",
    name: "user-auth-service",
    language: "TypeScript",
    ecosystem: "npm",
    riskScore: 91,
    riskLevel: "High",
    lastScanned: "3 hours ago",
    dependencyCount: 168,
  },
];

const DETAILS: Record<string, ProjectDetail> = {
  "ecommerce-api": {
    ...PROJECTS[0],
    aiSummary:
      "Your project uses lodash 4.17.15 which has a prototype pollution vulnerability (CVE-2020-8203, high severity). It's imported in 3 files, but only the checkout input parser reaches the vulnerable defaultsDeep function. Upgrading to lodash 4.17.21 fully resolves the issue with no breaking changes.",
    dependencies: [
      { name: "lodash", current: "4.17.15", latest: "4.17.21", severity: "High", advisory: "CVE-2020-8203" },
      { name: "express", current: "4.18.2", latest: "4.19.2", severity: "Medium", advisory: "CVE-2024-29041" },
      { name: "axios", current: "0.21.1", latest: "1.7.2", severity: "High", advisory: "CVE-2021-3749" },
      { name: "moment", current: "2.29.1", latest: "2.30.1", severity: "Medium", advisory: "CVE-2022-31129" },
      { name: "jsonwebtoken", current: "8.5.1", latest: "9.0.2", severity: "Critical", advisory: "CVE-2022-23529" },
      { name: "dotenv", current: "16.0.3", latest: "16.4.5", severity: "Low" },
      { name: "cors", current: "2.8.5", latest: "2.8.5", severity: "Low" },
    ],
    timeline: [
      { date: "Mar 12", title: "lodash CVE-2023-XXXX disclosed", detail: "New advisory affecting your pinned version 4.17.15", kind: "cve" },
      { date: "Mar 10", title: "express upgraded 4.18.2 → 4.19.2", detail: "Merged by @alex in PR #482", kind: "upgrade" },
      { date: "Mar 04", title: "Added stripe 14.10.0", detail: "New payment integration", kind: "add" },
      { date: "Feb 28", title: "axios CVE resolved by policy", detail: "Marked as dormant — vulnerable function not reachable", kind: "clear" },
    ],
  },
  "internal-toolkit": {
    ...PROJECTS[1],
    aiSummary:
      "Your project's Python dependencies look healthy. requests 2.28.1 has a low-severity CRLF issue but the affected code path isn't reached from your CLI entrypoint. No license conflicts detected across 87 packages.",
    dependencies: [
      { name: "requests", current: "2.28.1", latest: "2.32.3", severity: "Low", advisory: "CVE-2023-32681" },
      { name: "click", current: "8.1.3", latest: "8.1.7", severity: "Low" },
      { name: "pydantic", current: "1.10.7", latest: "2.7.4", severity: "Medium" },
      { name: "pytest", current: "7.2.0", latest: "8.2.2", severity: "Low" },
      { name: "black", current: "23.1.0", latest: "24.4.2", severity: "Low" },
    ],
    timeline: [
      { date: "Mar 08", title: "Weekly rescan complete", detail: "No new advisories", kind: "clear" },
      { date: "Feb 22", title: "Added pydantic 1.10.7", detail: "Schema validation for CLI config", kind: "add" },
      { date: "Feb 14", title: "requests upgraded 2.27.0 → 2.28.1", detail: "Automated by Dependabot", kind: "upgrade" },
    ],
  },
  "user-auth-service": {
    ...PROJECTS[2],
    aiSummary:
      "Critical: jsonwebtoken 8.5.1 accepts algorithm confusion attacks (CVE-2022-23529). Your token verification helper passes user-supplied algorithms — this IS reachable in the /session endpoint. Upgrade to 9.0.2 and pin `algorithms: ['RS256']`. Also, node-forge 1.2.1 has a signature-verification flaw affecting SAML flows.",
    dependencies: [
      { name: "jsonwebtoken", current: "8.5.1", latest: "9.0.2", severity: "Critical", advisory: "CVE-2022-23529" },
      { name: "node-forge", current: "1.2.1", latest: "1.3.1", severity: "Critical", advisory: "CVE-2022-24771" },
      { name: "passport", current: "0.5.3", latest: "0.7.0", severity: "High", advisory: "CVE-2022-25896" },
      { name: "bcrypt", current: "5.0.1", latest: "5.1.1", severity: "Medium" },
      { name: "cookie", current: "0.4.2", latest: "0.6.0", severity: "High", advisory: "CVE-2024-47764" },
      { name: "helmet", current: "5.1.1", latest: "7.1.0", severity: "Low" },
    ],
    timeline: [
      { date: "Mar 13", title: "node-forge CVE-2022-24771 flagged", detail: "Reachable from SAML assertion parser", kind: "cve" },
      { date: "Mar 11", title: "jsonwebtoken advisory re-scored", detail: "Escalated to Critical based on reachability", kind: "cve" },
      { date: "Mar 05", title: "cookie upgraded 0.4.1 → 0.4.2", detail: "Manual bump", kind: "upgrade" },
      { date: "Feb 27", title: "Added passport-saml 3.2.4", detail: "SSO for enterprise tier", kind: "add" },
    ],
  },
};

export function getProject(id: string): ProjectDetail | undefined {
  return DETAILS[id];
}
