#!/bin/bash

# BenchBot Quality Check Script  
# Comprehensive code quality verification

set -e

echo "🔍 Running BenchBot quality checks..."

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_status() {
    echo -e "${BLUE}[CHECK]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[PASS]${NC} $1"
}

print_error() {
    echo -e "${RED}[FAIL]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

# Track results
CHECKS_PASSED=0
CHECKS_FAILED=0
WARNINGS=0

run_check() {
    local check_name="$1"
    local command="$2"
    
    print_status "Running $check_name..."
    
    if eval "$command"; then
        print_success "$check_name passed"
        ((CHECKS_PASSED++))
    else
        print_error "$check_name failed"
        ((CHECKS_FAILED++))
    fi
}

run_warning_check() {
    local check_name="$1"
    local command="$2"
    
    print_status "Running $check_name..."
    
    if eval "$command"; then
        print_success "$check_name passed"
        ((CHECKS_PASSED++))
    else
        print_warning "$check_name has issues (non-blocking)"
        ((WARNINGS++))
    fi
}

echo ""
echo "📋 Quality Check Report"
echo "======================="

# 1. TypeScript compilation
run_check "TypeScript compilation" "npm run type-check"

# 2. ESLint
run_check "ESLint" "npm run lint"

# 3. Unit tests
run_check "Unit tests" "npm run test:unit"

# 4. Build test
run_check "Production build" "npm run build"

# 5. Bundle analysis (warning only)
run_warning_check "Bundle size analysis" "npm run analyze > /dev/null 2>&1"

# 6. Security audit (warning only)
run_warning_check "Security audit" "npm audit --audit-level moderate"

# 7. Dependency check
print_status "Checking for outdated dependencies..."
if npm outdated; then
    print_warning "Some dependencies are outdated (check npm outdated)"
    ((WARNINGS++))
else
    print_success "Dependencies are up to date"
    ((CHECKS_PASSED++))
fi

# Summary
echo ""
echo "📊 Quality Check Summary"
echo "========================"
echo -e "${GREEN}✓ Checks passed: $CHECKS_PASSED${NC}"

if [ $CHECKS_FAILED -gt 0 ]; then
    echo -e "${RED}✗ Checks failed: $CHECKS_FAILED${NC}"
fi

if [ $WARNINGS -gt 0 ]; then
    echo -e "${YELLOW}⚠ Warnings: $WARNINGS${NC}"
fi

echo ""

if [ $CHECKS_FAILED -eq 0 ]; then
    print_success "All critical quality checks passed!"
    
    if [ $WARNINGS -gt 0 ]; then
        echo ""
        echo "💡 Recommendations:"
        echo "   - Review and address warnings when possible"
        echo "   - Keep dependencies updated"
        echo "   - Monitor bundle size"
    fi
    
    echo ""
    echo "🚀 Ready for development/deployment!"
    exit 0
else
    print_error "Quality checks failed. Please fix the issues above."
    echo ""
    echo "🔧 Quick fixes:"
    echo "   - npm run lint:fix    (fix linting issues)"
    echo "   - npm run type-check  (check TypeScript errors)"
    echo "   - npm test           (run tests interactively)"
    exit 1
fi