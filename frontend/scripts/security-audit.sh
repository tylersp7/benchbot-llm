#!/bin/bash

# BenchBot Security Audit Script
# Comprehensive security scanning for dependencies and code

set -e

echo "🔒 Running BenchBot Security Audit..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_status() { echo -e "${BLUE}[INFO]${NC} $1"; }
print_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
print_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
print_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# 1. NPM Audit
print_status "Running npm audit..."
if npm audit --audit-level=moderate; then
    print_success "No moderate+ security vulnerabilities found"
else
    print_warning "Security vulnerabilities detected"
    print_status "Running npm audit with detailed output..."
    npm audit
    
    # Ask if user wants to auto-fix
    echo ""
    read -p "Run 'npm audit fix' to attempt automatic fixes? (y/N): " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        npm audit fix
        print_status "Re-running audit after fixes..."
        npm audit
    fi
fi

# 2. Check for outdated dependencies
print_status "Checking for outdated dependencies..."
if npm outdated; then
    print_warning "Some dependencies are outdated"
    echo ""
    read -p "Run 'npm update' to update dependencies? (y/N): " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        npm update
        print_success "Dependencies updated"
    fi
else
    print_success "All dependencies are up to date"
fi

# 3. Check for hardcoded secrets
print_status "Scanning for potential hardcoded secrets..."
SECRET_PATTERNS=(
    "password\s*[=:]\s*['\"][^'\"]+['\"]"
    "api[_-]?key\s*[=:]\s*['\"][^'\"]+['\"]"
    "secret\s*[=:]\s*['\"][^'\"]+['\"]"
    "token\s*[=:]\s*['\"][^'\"]+['\"]"
    "AKIA[0-9A-Z]{16}"  # AWS Access Key
    "sk_live_[0-9a-zA-Z]+"  # Stripe Live Key
    "-----BEGIN PRIVATE KEY-----"
)

SECRETS_FOUND=false
for pattern in "${SECRET_PATTERNS[@]}"; do
    if grep -r -i -E "$pattern" --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" . --exclude-dir=node_modules 2>/dev/null; then
        SECRETS_FOUND=true
    fi
done

if [ "$SECRETS_FOUND" = true ]; then
    print_error "Potential hardcoded secrets found!"
    print_status "Please review and move sensitive data to environment variables"
else
    print_success "No hardcoded secrets detected"
fi

# 4. Check environment file security
print_status "Checking environment file security..."
if [ -f ".env.local" ]; then
    if grep -q "sk_live\|AKIA\|password" .env.local 2>/dev/null; then
        print_warning "Production secrets detected in .env.local"
    else
        print_success "Environment file looks secure"
    fi
else
    print_warning "No .env.local file found"
fi

# 5. Check for debug code
print_status "Scanning for debug code..."
DEBUG_PATTERNS=(
    "console\.log"
    "debugger"
    "TODO:"
    "FIXME:"
    "XXX:"
)

DEBUG_FOUND=false
for pattern in "${DEBUG_PATTERNS[@]}"; do
    if grep -r -E "$pattern" --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" . --exclude-dir=node_modules 2>/dev/null | head -10; then
        DEBUG_FOUND=true
    fi
done

if [ "$DEBUG_FOUND" = true ]; then
    print_warning "Debug code found (first 10 matches shown)"
else
    print_success "No debug code found"
fi

# 6. Generate security report
print_status "Generating security report..."
REPORT_FILE="security-report-$(date +%Y%m%d-%H%M%S).txt"

{
    echo "BenchBot Security Audit Report"
    echo "Generated: $(date)"
    echo "================================"
    echo ""
    
    echo "NPM Audit Results:"
    npm audit 2>&1 || true
    echo ""
    
    echo "Outdated Dependencies:"
    npm outdated 2>&1 || true
    echo ""
    
    echo "Package Versions:"
    npm list --depth=0 2>&1 || true
    
} > "$REPORT_FILE"

print_success "Security report generated: $REPORT_FILE"
echo ""
print_status "Security audit complete!"
print_status "Review any warnings above and consider addressing them before deployment."