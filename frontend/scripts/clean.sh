#!/bin/bash

# BenchBot Clean Script
# Removes build artifacts and resets development environment

set -e

echo "🧹 Cleaning BenchBot development environment..."

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_status() {
    echo -e "${BLUE}[CLEAN]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Stop any running development servers
print_status "Stopping any running processes..."
pkill -f "next dev" || true
pkill -f "next start" || true

# Remove build artifacts
print_status "Removing build artifacts..."
rm -rf .next
rm -rf out
rm -rf build
rm -rf dist
print_success "Build artifacts removed"

# Remove dependency artifacts  
print_status "Removing dependency artifacts..."
rm -rf node_modules
rm -f package-lock.json
print_success "Dependencies cleared"

# Remove test artifacts
print_status "Removing test artifacts..."
rm -rf coverage
rm -rf test-results
rm -rf .nyc_output
rm -f junit.xml
print_success "Test artifacts removed"

# Remove TypeScript artifacts
print_status "Removing TypeScript artifacts..."
rm -f tsconfig.tsbuildinfo
rm -rf .tsbuildinfo
print_success "TypeScript artifacts removed"

# Remove cache files
print_status "Removing cache files..."
rm -rf .cache
rm -rf .parcel-cache
print_success "Cache files removed"

# Remove logs
print_status "Removing log files..."
rm -f *.log
rm -f npm-debug.log*
rm -f yarn-debug.log*
rm -f yarn-error.log*
print_success "Log files removed"

# Reinstall dependencies
print_status "Reinstalling dependencies..."
npm install
print_success "Dependencies reinstalled"

# Run post-install setup
if [ -f "scripts/dev-setup.sh" ]; then
    print_status "Running post-install setup..."
    bash scripts/dev-setup.sh
fi

print_success "Environment cleaned and restored!"
echo ""
echo "🚀 You can now start development with:"
echo "   npm run dev"