#!/bin/bash

# BenchBot Environment Validation Script
# Validates that all required environment variables and dependencies are properly configured

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
FRONTEND_DIR="$PROJECT_ROOT/frontend"

# Function to print colored output
print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_header() {
    echo -e "${BLUE}================================${NC}"
    echo -e "${BLUE} BenchBot Environment Validator${NC}"
    echo -e "${BLUE}================================${NC}"
    echo ""
}

# Global validation status
VALIDATION_PASSED=true

# Function to mark validation as failed
fail_validation() {
    VALIDATION_PASSED=false
}

# Function to check required tools
check_tools() {
    echo "🔧 Checking Required Tools..."
    
    # Node.js version check
    if command -v node &> /dev/null; then
        local node_version=$(node --version | sed 's/v//')
        local required_version="18.0.0"
        
        if [ "$(printf '%s\n' "$required_version" "$node_version" | sort -V | head -n1)" = "$required_version" ]; then
            print_success "Node.js $node_version (>= $required_version required)"
        else
            print_error "Node.js $node_version is below required version $required_version"
            fail_validation
        fi
    else
        print_error "Node.js is not installed"
        fail_validation
    fi
    
    # npm check
    if command -v npm &> /dev/null; then
        local npm_version=$(npm --version)
        print_success "npm $npm_version"
    else
        print_error "npm is not installed"
        fail_validation
    fi
    
    # Git check
    if command -v git &> /dev/null; then
        local git_version=$(git --version | cut -d' ' -f3)
        print_success "Git $git_version"
    else
        print_warning "Git is not installed (version control features will be limited)"
    fi
    
    # curl check (for health checks)
    if command -v curl &> /dev/null; then
        print_success "curl is available"
    else
        print_warning "curl is not installed (health checks may fail)"
    fi
    
    echo ""
}

# Function to check project structure
check_project_structure() {
    echo "📁 Checking Project Structure..."
    
    # Check frontend directory
    if [ -d "$FRONTEND_DIR" ]; then
        print_success "Frontend directory exists"
        
        # Check package.json
        if [ -f "$FRONTEND_DIR/package.json" ]; then
            print_success "package.json exists"
        else
            print_error "package.json not found in frontend directory"
            fail_validation
        fi
        
        # Check critical files
        local critical_files=(
            "jest.config.js"
            "jest.setup.js"
            "tsconfig.json"
            "tailwind.config.js"
            "next.config.js"
        )
        
        for file in "${critical_files[@]}"; do
            if [ -f "$FRONTEND_DIR/$file" ]; then
                print_success "$file exists"
            else
                print_warning "$file not found (may cause issues)"
            fi
        done
        
        # Check test directory
        if [ -d "$FRONTEND_DIR/__tests__" ]; then
            print_success "Test directory exists"
            
            # Check test subdirectories
            local test_dirs=("unit" "integration" "e2e" "production" "helpers")
            for dir in "${test_dirs[@]}"; do
                if [ -d "$FRONTEND_DIR/__tests__/$dir" ]; then
                    print_success "Test directory $dir exists"
                else
                    print_warning "Test directory $dir not found"
                fi
            done
        else
            print_error "Test directory (__tests__) not found"
            fail_validation
        fi
        
    else
        print_error "Frontend directory not found: $FRONTEND_DIR"
        fail_validation
    fi
    
    # Check backend directory (optional)
    if [ -d "$PROJECT_ROOT/backend" ]; then
        print_success "Backend directory exists"
        
        if [ -f "$PROJECT_ROOT/backend/requirements.txt" ]; then
            print_success "Backend requirements.txt exists"
        else
            print_warning "Backend requirements.txt not found"
        fi
    else
        print_info "Backend directory not found (frontend-only setup)"
    fi
    
    echo ""
}

# Function to check dependencies
check_dependencies() {
    echo "📦 Checking Dependencies..."
    
    cd "$FRONTEND_DIR"
    
    # Check if node_modules exists
    if [ -d "node_modules" ]; then
        print_success "node_modules directory exists"
        
        # Check critical packages
        local critical_packages=(
            "next"
            "react"
            "react-dom"
            "typescript"
            "jest"
            "@testing-library/react"
            "@testing-library/jest-dom"
        )
        
        for package in "${critical_packages[@]}"; do
            if [ -d "node_modules/$package" ]; then
                print_success "$package is installed"
            else
                print_error "$package is not installed"
                fail_validation
            fi
        done
        
        # Check if all dependencies are installed
        if npm list --depth=0 &> /dev/null; then
            print_success "All dependencies are properly installed"
        else
            print_error "Some dependencies are missing or have issues"
            print_info "Run 'npm install' to fix dependency issues"
            fail_validation
        fi
        
    else
        print_error "node_modules directory not found"
        print_info "Run 'npm install' to install dependencies"
        fail_validation
    fi
    
    echo ""
}

# Function to check environment variables
check_environment_variables() {
    echo "🔐 Checking Environment Variables..."
    
    # Required variables
    local required_vars=("OPENAI_API_KEY")
    local missing_required=()
    
    for var in "${required_vars[@]}"; do
        if [[ -n "${!var}" ]]; then
            print_success "$var is set"
        else
            print_error "$var is not set (required)"
            missing_required+=("$var")
            fail_validation
        fi
    done
    
    # Optional but recommended variables
    local optional_vars=(
        "RESEND_API_KEY:Email functionality"
        "PRODUCTION_BASE_URL:Production testing"
        "PRODUCTION_API_KEY:Production API access"
        "AGENCY_EMAIL:Email sending"
    )
    
    for var_info in "${optional_vars[@]}"; do
        local var="${var_info%%:*}"
        local description="${var_info#*:}"
        
        if [[ -n "${!var}" ]]; then
            print_success "$var is set"
        else
            print_warning "$var is not set ($description will be limited)"
        fi
    done
    
    # Check .env files
    local env_files=(".env.local" ".env.test.local" ".env")
    local found_env=false
    
    for env_file in "${env_files[@]}"; do
        if [ -f "$FRONTEND_DIR/$env_file" ]; then
            print_success "Environment file $env_file found"
            found_env=true
        fi
    done
    
    if [ "$found_env" = false ]; then
        print_warning "No environment files found"
        print_info "Consider creating .env.local for local development"
    fi
    
    # Provide guidance for missing required variables
    if [ ${#missing_required[@]} -gt 0 ]; then
        echo ""
        print_error "Missing required environment variables:"
        for var in "${missing_required[@]}"; do
            echo "  - $var"
        done
        echo ""
        print_info "To fix this:"
        print_info "1. Copy .env.test to .env.test.local"
        print_info "2. Fill in your API keys and configuration"
        print_info "3. Source the file: source .env.test.local"
    fi
    
    echo ""
}

# Function to check GitHub Actions configuration
check_github_actions() {
    echo "🔄 Checking GitHub Actions Configuration..."
    
    if [ -d "$PROJECT_ROOT/.github/workflows" ]; then
        print_success "GitHub Actions workflows directory exists"
        
        # Check for workflow files
        local workflow_files=(
            "ci.yml"
            "frontend.yml"
            "test-email-formatting.yml"
        )
        
        for workflow in "${workflow_files[@]}"; do
            if [ -f "$PROJECT_ROOT/.github/workflows/$workflow" ]; then
                print_success "Workflow $workflow exists"
            else
                print_warning "Workflow $workflow not found"
            fi
        done
        
    else
        print_warning "GitHub Actions workflows directory not found"
        print_info "CI/CD automation will not be available"
    fi
    
    echo ""
}

# Function to check test configuration
check_test_configuration() {
    echo "🧪 Checking Test Configuration..."
    
    cd "$FRONTEND_DIR"
    
    # Check Jest configuration
    if [ -f "jest.config.js" ]; then
        print_success "Jest configuration exists"
        
        # Validate Jest config syntax
        if node -c jest.config.js 2>/dev/null; then
            print_success "Jest configuration syntax is valid"
        else
            print_error "Jest configuration has syntax errors"
            fail_validation
        fi
    else
        print_error "Jest configuration not found"
        fail_validation
    fi
    
    # Check Jest setup file
    if [ -f "jest.setup.js" ]; then
        print_success "Jest setup file exists"
    else
        print_warning "Jest setup file not found (some tests may fail)"
    fi
    
    # Check test scripts in package.json
    local test_scripts=("test" "test:ci" "test:unit" "test:integration" "test:e2e" "test:production")
    
    for script in "${test_scripts[@]}"; do
        if npm run "$script" --dry-run &> /dev/null; then
            print_success "Test script '$script' is defined"
        else
            print_warning "Test script '$script' is not defined"
        fi
    done
    
    echo ""
}

# Function to run basic smoke tests
run_smoke_tests() {
    echo "💨 Running Basic Smoke Tests..."
    
    cd "$FRONTEND_DIR"
    
    # Test TypeScript compilation
    if npx tsc --noEmit 2>/dev/null; then
        print_success "TypeScript compilation successful"
    else
        print_error "TypeScript compilation failed"
        print_info "Run 'npx tsc --noEmit' to see detailed errors"
        fail_validation
    fi
    
    # Test Next.js build (quick check)
    if timeout 60 npm run build &> /dev/null; then
        print_success "Next.js build successful"
    else
        print_error "Next.js build failed"
        print_info "Run 'npm run build' to see detailed errors"
        fail_validation
    fi
    
    # Test Jest basic functionality
    if npx jest --listTests &> /dev/null; then
        print_success "Jest can discover test files"
    else
        print_error "Jest cannot discover test files"
        fail_validation
    fi
    
    echo ""
}

# Function to provide recommendations
provide_recommendations() {
    echo "💡 Recommendations..."
    
    # Performance recommendations
    if [ ! -f "$FRONTEND_DIR/.env.local" ]; then
        print_info "Create .env.local for faster local development"
    fi
    
    # Security recommendations
    if [ -f "$FRONTEND_DIR/.env" ]; then
        print_warning "Remove .env from git repository for security"
        print_info "Add .env to .gitignore and use .env.local instead"
    fi
    
    # Testing recommendations
    local test_coverage_dir="$FRONTEND_DIR/coverage"
    if [ ! -d "$test_coverage_dir" ]; then
        print_info "Run 'npm run test:ci' to generate coverage reports"
    fi
    
    # CI/CD recommendations
    if [ ! -d "$PROJECT_ROOT/.github" ]; then
        print_info "Set up GitHub Actions for automated testing"
    fi
    
    echo ""
}

# Function to generate validation report
generate_report() {
    local report_file="$PROJECT_ROOT/validation-report.md"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    cat > "$report_file" << EOF
# BenchBot Environment Validation Report

**Generated:** $timestamp  
**Status:** $( [ "$VALIDATION_PASSED" = true ] && echo "✅ PASSED" || echo "❌ FAILED" )

## Summary

This report contains the results of the BenchBot environment validation.

## Tools and Dependencies

- Node.js: $(node --version 2>/dev/null || echo "Not installed")
- npm: $(npm --version 2>/dev/null || echo "Not installed")
- Git: $(git --version 2>/dev/null | cut -d' ' -f3 || echo "Not installed")

## Environment Variables

EOF

    # Add environment variable status
    local env_vars=("OPENAI_API_KEY" "RESEND_API_KEY" "PRODUCTION_BASE_URL" "PRODUCTION_API_KEY")
    
    for var in "${env_vars[@]}"; do
        if [[ -n "${!var}" ]]; then
            echo "- ✅ $var: Set" >> "$report_file"
        else
            echo "- ❌ $var: Not set" >> "$report_file"
        fi
    done
    
    cat >> "$report_file" << EOF

## Project Structure

- Frontend directory: $( [ -d "$FRONTEND_DIR" ] && echo "✅ Exists" || echo "❌ Missing" )
- Test directory: $( [ -d "$FRONTEND_DIR/__tests__" ] && echo "✅ Exists" || echo "❌ Missing" )
- Dependencies installed: $( [ -d "$FRONTEND_DIR/node_modules" ] && echo "✅ Yes" || echo "❌ No" )

## Next Steps

$( [ "$VALIDATION_PASSED" = true ] && echo "Environment is ready for development and testing!" || echo "Please resolve the issues listed above before proceeding." )

EOF

    print_success "Validation report saved to: $report_file"
}

# Main execution
main() {
    print_header
    
    check_tools
    check_project_structure
    check_dependencies
    check_environment_variables
    check_github_actions
    check_test_configuration
    run_smoke_tests
    provide_recommendations
    
    echo "📋 Generating Validation Report..."
    generate_report
    
    echo ""
    if [ "$VALIDATION_PASSED" = true ]; then
        print_success "Environment validation passed! 🎉"
        print_info "You can now run tests using:"
        print_info "  ./scripts/test-runner.sh all"
        print_info "  cd frontend && npm test"
        exit 0
    else
        print_error "Environment validation failed! ❌"
        print_info "Please resolve the issues above before running tests"
        print_info "Run this script again after fixing the issues"
        exit 1
    fi
}

# Run main function
main "$@"