#!/usr/bin/env node
/**
 * CI Check: Prevent Client Components from Importing Server Modules
 *
 * This script scans all TypeScript files to ensure that client components
 * (marked with "use client") do not import from @/lib/server/* modules.
 *
 * Usage: node tools/check-client-server-imports.mjs
 *
 * Exit codes:
 * - 0: No violations found
 * - 1: Client components importing server modules detected
 */

import fs from "node:fs";
import path from "node:path";

// Recursively get all files in a directory
function getAllFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(dir, entry.name);
    return entry.isDirectory() ? getAllFiles(fullPath) : [fullPath];
  });
}

// Get all TypeScript/TSX files
const files = getAllFiles(".").filter(f => /\.(ts|tsx)$/.test(f));

// Check each file for violations
const violations = [];

for (const file of files) {
  const content = fs.readFileSync(file, "utf8");

  // Check if file has "use client" directive
  const isClientComponent = /["']use client["']/.test(content);

  // Check if file imports from @/lib/server/*
  const hasServerImport = /from ['"]@\/lib\/server\//.test(content);

  if (isClientComponent && hasServerImport) {
    violations.push(file);
  }
}

// Report results
if (violations.length > 0) {
  console.error(
    "❌ ERROR: Client components importing server-only modules detected:\n"
  );
  console.error(violations.join("\n"));
  console.error(
    "\n💡 Server-only modules cannot be imported in client components."
  );
  console.error(
    "   Use API routes (fetch) to access server functionality instead."
  );
  process.exit(1);
} else {
  console.log("✅ SUCCESS: No client components importing server modules");
  process.exit(0);
}
