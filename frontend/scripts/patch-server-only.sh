#!/bin/bash
# Patch server-only package to be a no-op
# This is required because @clerk/nextjs depends on server-only
# but it causes runtime errors in Vercel's serverless environment

SERVER_ONLY_FILE="node_modules/server-only/index.js"

if [ -f "$SERVER_ONLY_FILE" ]; then
  echo "Patching server-only package..."
  cat > "$SERVER_ONLY_FILE" << 'EOF'
// PATCHED: No-op to prevent Vercel runtime errors
// Original throws error, but @clerk/nextjs depends on this package
// See: docs/SERVER_ONLY_INVESTIGATION.md
module.exports = {};
EOF
  echo "✅ server-only patched successfully"
else
  echo "⚠️  server-only package not found, skipping patch"
fi
