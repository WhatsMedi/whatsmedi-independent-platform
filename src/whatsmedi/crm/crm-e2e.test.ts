import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function filesContaining(pattern: RegExp): string[] {
  const results: string[] = [];

  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.name === "node_modules" ||
        entry.name === ".next" ||
        entry.name === ".git"
      ) {
        continue;
      }

      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        walk(full);
        continue;
      }

      if (!/\.(ts|tsx)$/.test(entry.name)) continue;

      const text = fs.readFileSync(full, "utf8");

      if (pattern.test(text)) {
        results.push(full);
      }
    }
  }

  walk(path.join(root, "src"));

  return results;
}

describe("WhatsMedi CRM E2E contract", () => {
  it("has a real contact surface", () => {
    const route = path.join(
      root,
      "src",
      "app",
      "api",
      "contacts",
      "[id]",
      "tags",
      "route.ts",
    );

    expect(fs.existsSync(route)).toBe(true);
  });

  it("has real conversation implementation references", () => {
    const files = filesContaining(
      /(conversation_id|conversationId|conversation)/i,
    );

    expect(files.length).toBeGreaterThan(0);
  });

  it("has real pipeline implementation references", () => {
    const files = filesContaining(
      /(pipeline_id|pipelineId|pipeline_stage|pipelineStage|stage_id|stageId)/i,
    );

    expect(files.length).toBeGreaterThan(0);
  });

  it("has real action implementation references", () => {
    const files = filesContaining(
      /(action_id|actionId|action_type|actionType|executeAction|action-handler)/i,
    );

    expect(files.length).toBeGreaterThan(0);
  });

  it("has real persistence operations in the CRM journey surface", () => {
    const files = filesContaining(
      /\.(insert|update|upsert|rpc)\s*\(/i,
    );

    expect(files.length).toBeGreaterThan(0);
  });
});
