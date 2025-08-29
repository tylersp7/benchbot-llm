#!/bin/bash

# BenchBot Development Workflow Automation
# Quick commands for common development tasks

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

print_banner() {
    echo -e "${CYAN}"
    echo "╔══════════════════════════════════════╗"
    echo "║         BenchBot Dev Workflow        ║"
    echo "╚══════════════════════════════════════╝"
    echo -e "${NC}"
}

print_status() { echo -e "${BLUE}[INFO]${NC} $1"; }
print_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
print_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
print_error() { echo -e "${RED}[ERROR]${NC} $1"; }

show_help() {
    print_banner
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Available commands:"
    echo "  setup       - Initialize development environment"
    echo "  dev         - Start development server with all tools"
    echo "  test        - Run comprehensive test suite"
    echo "  quality     - Run quality checks (lint, type-check, format)"
    echo "  fix         - Auto-fix linting and formatting issues"
    echo "  build       - Build and analyze bundle"
    echo "  clean       - Clean build artifacts and caches"
    echo "  security    - Run security audit"
    echo "  deps        - Check and update dependencies"
    echo "  commit      - Interactive commit with quality checks"
    echo "  reset       - Reset development environment"
    echo ""
    echo "Examples:"
    echo "  $0 setup     # First-time setup"
    echo "  $0 dev       # Start development"
    echo "  $0 commit    # Commit with pre-checks"
}

setup_env() {
    print_status "Setting up development environment..."
    
    # Run existing setup script
    if [ -f "scripts/dev-setup.sh" ]; then
        bash scripts/dev-setup.sh
    else
        print_error "dev-setup.sh not found"
        exit 1
    fi
    
    # Additional setup steps
    print_status "Configuring git hooks..."
    git config core.hooksPath .githooks
    chmod +x .githooks/pre-commit .githooks/commit-msg
    
    print_status "Installing latest dependencies..."
    npm install
    
    print_success "Environment setup complete!"
}

start_dev() {
    print_status "Starting development environment..."
    
    # Check if backend is running
    if ! curl -s http://localhost:8000/health > /dev/null; then
        print_warning "Backend not detected at localhost:8000"
        print_status "Make sure to start the backend server separately"
    fi
    
    # Start frontend with enhanced debugging
    export NODE_OPTIONS="--inspect=0.0.0.0:9229"
    export DEBUG="*"
    
    print_status "Frontend will be available at: http://localhost:3000"
    print_status "Node debugger available at: http://localhost:9229"
    
    npm run dev
}

run_tests() {
    print_status "Running comprehensive test suite..."
    
    # Run different test types in sequence
    echo ""
    print_status "1/4 Running unit tests..."
    npm run test:unit
    
    echo ""
    print_status "2/4 Running integration tests..."
    npm run test:integration
    
    echo ""
    print_status "3/4 Running e2e tests..."
    npm run test:e2e
    
    echo ""
    print_status "4/4 Running performance tests..."
    npm run test:performance
    
    print_success "All tests completed!"
}

quality_check() {
    print_status "Running quality checks..."
    
    print_status "TypeScript compilation..."
    npm run type-check
    
    print_status "ESLint analysis..."
    npm run lint
    
    print_status "Prettier formatting check..."
    npm run format:check
    
    print_status "Running unit tests..."
    npm run test:unit
    
    print_success "All quality checks passed!"
}

auto_fix() {
    print_status "Auto-fixing code issues..."
    
    print_status "Fixing ESLint issues..."
    npm run lint:fix
    
    print_status "Formatting with Prettier..."
    npm run format
    
    print_status "Running quality check after fixes..."
    npm run quality:check
    
    print_success "Auto-fix complete!"
}

build_analyze() {
    print_status "Building and analyzing bundle..."
    
    print_status "Building for production..."
    npm run build
    
    print_status "Analyzing bundle..."
    npm run analyze
    
    print_status "Generating build report..."
    echo "Build completed at: $(date)" > build-report.txt
    echo "Bundle analysis available in .next/analyze/" >> build-report.txt
    
    print_success "Build and analysis complete!"
}

clean_env() {
    print_status "Cleaning development environment..."
    
    print_status "Removing build artifacts..."
    rm -rf .next out dist build coverage
    
    print_status "Clearing npm cache..."
    npm cache clean --force
    
    print_status "Removing node_modules..."
    rm -rf node_modules
    
    print_status "Reinstalling dependencies..."
    npm install
    
    print_success "Environment cleaned!"
}

security_audit() {
    print_status "Running security audit..."
    
    if [ -f "scripts/security-audit.sh" ]; then
        bash scripts/security-audit.sh
    else
        print_status "Running basic security checks..."
        npm audit
        npm outdated
    fi
    
    print_success "Security audit complete!"
}

check_deps() {
    print_status "Checking dependencies..."
    
    print_status "Checking for outdated packages..."
    npm outdated || true
    
    print_status "Checking for security vulnerabilities..."
    npm audit
    
    echo ""
    read -p "Update dependencies? (y/N): " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        npm update
        print_success "Dependencies updated!"
    fi
}

interactive_commit() {
    print_status "Interactive commit workflow..."
    
    # Show current status
    print_status "Current git status:"
    git status
    
    echo ""
    read -p "Add all changes? (y/N): " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        git add .
    fi
    
    # Run quality checks
    print_status "Running pre-commit quality checks..."
    if bash .githooks/pre-commit; then
        print_success "Quality checks passed!"
    else
        print_error "Quality checks failed. Fix issues before committing."
        exit 1
    fi
    
    # Interactive commit
    echo ""
    print_status "Ready to commit. Use conventional commit format:"
    print_status "feat: add new feature"
    print_status "fix: bug fix"
    print_status "docs: documentation update"
    echo ""
    
    git commit
    print_success "Commit successful!"
}

reset_env() {
    print_warning "This will reset your entire development environment!"
    echo ""
    read -p "Are you sure? This will delete node_modules, builds, and reset git hooks. (y/N): " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        clean_env
        setup_env
        print_success "Environment reset complete!"
    else
        print_status "Reset cancelled."
    fi
}

# Main command handling
case "${1:-help}" in
    "setup")        setup_env ;;
    "dev")          start_dev ;;
    "test")         run_tests ;;
    "quality")      quality_check ;;
    "fix")          auto_fix ;;
    "build")        build_analyze ;;
    "clean")        clean_env ;;
    "security")     security_audit ;;
    "deps")         check_deps ;;
    "commit")       interactive_commit ;;
    "reset")        reset_env ;;
    "help"|*)       show_help ;;
esac