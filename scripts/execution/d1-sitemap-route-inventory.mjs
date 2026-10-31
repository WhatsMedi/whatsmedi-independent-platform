import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const repositoryRoot = process.cwd();
const appRoot = join(repositoryRoot, "src", "app");

async function findRoutes(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const matches = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return findRoutes(path);
    return entry.name === "page.tsx" || entry.name === "route.ts" ? [path] : [];
  }));
  return matches.flat();
}

function routeForFile(file) {
  const parts = relative(appRoot, file).split(sep).slice(0, -1)
    .filter((part) => !part.startsWith("("));
  return `/${parts.join("/")}`.replace(/\/$/, "") || "/";
}

function classify(route, isHandler) {
  if (isHandler) return ["NOINDEX_PRIVATE", "Server route handler or API endpoint; never a public sitemap candidate."];
  if (route === "/") return ["ELIGIBLE_AFTER_APPROVAL", "Canonical public homepage; sitemap and global indexing release gates are still closed."];
  if (route.startsWith("/early-access")) return ["BLOCKED", "Public Early Access collection is disabled pending its approved persistence contract."];
  if (route.startsWith("/provider") || route.startsWith("/pharmacy")) return ["PLANNED", "Not approved as an indexable public service destination."];
  return ["NOINDEX_PRIVATE", "Application, authentication, dashboard, account, invite, or internal route covered by noindex/private policy."];
}

const routes = (await findRoutes(appRoot))
  .map((file) => ({ route: routeForFile(file), kind: file.endsWith("route.ts") ? "route-handler" : "page" }))
  .sort()
  .map(({ route, kind }) => {
    const [classification, reason] = classify(route, kind === "route-handler");
    return { route, kind, classification, reason };
  });

process.stdout.write(`${JSON.stringify({ generatedAt: new Date().toISOString(), routes }, null, 2)}\n`);
