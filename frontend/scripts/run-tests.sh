#!/bin/bash

# BenchBot Test Runner Script
# Provides convenient commands for running different test suites

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[BenchBot Tests]${NC} $1"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

# Function to check if required environment variables are set
check_env_vars() {
    local required_vars=("$@")
    local missing_vars=()
    
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var}" ]]; then
            missing_vars+=("$var")
        fi
    done
    
    if [[ ${#missing_vars[@]} -gt 0 ]]; then
        print_error "Missing required environment variables:"
        for var in "${missing_vars[@]}"; do
            echo "  - $var"
        done
        return 1
    fi
    
    return 0
}

# Function to run tests with proper error handling
run_test_command() {
    local test_type="$1"
    local command="$2"
    local description="$3"
    
    print_status "Running $description..."
    
    if eval "$command"; then
        print_success "$description completed successfully"
        return 0
    else
        print_error "$description failed"
        return 1
    fi
}

# Function to display help
show_help() {
    echo "BenchBot Test Runner"
    echo ""
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Commands:"
    echo "  unit                Run unit tests only"
    echo "  integration         Run integration tests only"
    echo "  e2e                Run end-to-end tests only"
    echo "  production         Run production tests only"
    echo "  all                Run all test suites"
    echo "  watch              Run tests in watch mode"
    echo "  coverage           Run tests with coverage report"
    echo "  ci                 Run CI test suite"
    echo "  email-format       Run email formatting tests specifically"
    echo "  smoke              Run production smoke tests"
    echo "  health             Run production health checks"
    echo "  setup              Set up test environment"
    echo "  clean              Clean test artifacts"
    echo "  help               Show this help message"
    echo ""
    echo "Environment Variables:"
    echo "  OPENAI_API_KEY     Required for integration/e2e tests"
    echo "  RESEND_API_KEY     Required for email tests"
    echo "  PRODUCTION_BASE_URL Required for production tests (default: https://benchbot.vercel.app)"
    echo "  PRODUCTION_API_KEY  Required for production tests"
    echo ""
    echo "Examples:"
    echo "  $0 unit                    # Run only unit tests"
    echo "  $0 production              # Run production tests"
    echo "  $0 email-format            # Test email formatting specifically"
    echo "  NODE_ENV=test $0 all       # Run all tests in test environment"
}

# Function to set up test environment
setup_test_env() {
    print_status "Setting up test environment..."
    
    # Check if package.json exists
    if [[ ! -f "package.json" ]]; then
        print_error "package.json not found. Please run this script from the frontend directory."
        exit 1
    fi
    
    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        print_status "Installing dependencies..."
        npm ci
    fi
    
    # Check if jest is available
    if ! command -v npx jest &> /dev/null; then
        print_error "Jest not found. Please install dependencies with: npm ci"
        exit 1
    fi
    
    # Create test results directory
    mkdir -p test-results coverage
    
    # Check environment variables for development
    if [[ -f ".env.local" ]]; then
        print_success "Found .env.local file"
    else
        print_warning "No .env.local file found. Some tests may fail without proper environment variables."
    fi
    
    print_success "Test environment setup complete"
}

# Function to clean test artifacts
clean_test_artifacts() {
    print_status "Cleaning test artifacts..."
    
    rm -rf coverage test-results .jest-cache
    mkdir -p test-results coverage
    
    print_success "Test artifacts cleaned"
}

# Main script logic
case "${1:-help}" in
    "unit")
        setup_test_env
        run_test_command "unit" "npm run test:unit" "Unit tests"
        ;;
        
    "integration")
        setup_test_env
        if ! check_env_vars "OPENAI_API_KEY" "RESEND_API_KEY"; then
            exit 1
        fi
        run_test_command "integration" "npm run test:integration" "Integration tests"
        ;;
        
    "e2e")
        setup_test_env
        if ! check_env_vars "OPENAI_API_KEY" "RESEND_API_KEY"; then
            exit 1
        fi
        run_test_command "e2e" "npm run test:e2e" "End-to-end tests"
        ;;
        
    "production")
        setup_test_env
        # Set default production URL if not provided
        export PRODUCTION_BASE_URL="${PRODUCTION_BASE_URL:-https://benchbot.vercel.app}"
        export NODE_ENV="production"
        export TEST_ENVIRONMENT="production"
        
        print_status "Running production tests against: $PRODUCTION_BASE_URL"
        run_test_command "production" "npm run test:production" "Production tests"
        ;;
        
    "smoke")
        setup_test_env
        export PRODUCTION_BASE_URL="${PRODUCTION_BASE_URL:-https://benchbot.vercel.app}"
        export NODE_ENV="production"
        export TEST_ENVIRONMENT="production"
        
        print_status "Running smoke tests against: $PRODUCTION_BASE_URL"
        run_test_command "smoke" "npm run test:smoke" "Production smoke tests"
        ;;
        
    "health")
        setup_test_env
        export PRODUCTION_BASE_URL="${PRODUCTION_BASE_URL:-https://benchbot.vercel.app}"
        export NODE_ENV="production"
        export TEST_ENVIRONMENT="production"
        
        print_status "Running health checks against: $PRODUCTION_BASE_URL"
        run_test_command "health" "npm run test:health" "Production health checks"
        ;;
        
    "all")
        setup_test_env
        if ! check_env_vars "OPENAI_API_KEY" "RESEND_API_KEY"; then
            exit 1
        fi
        
        print_status "Running complete test suite..."
        
        # Run tests in sequence, stopping on first failure
        run_test_command "unit" "npm run test:unit" "Unit tests" &&
        run_test_command "integration" "npm run test:integration" "Integration tests" &&
        run_test_command "e2e" "npm run test:e2e" "End-to-end tests" &&
        print_success "All tests completed successfully!" ||
        (print_error "Test suite failed" && exit 1)
        ;;
        
    "watch")
        setup_test_env
        print_status "Starting tests in watch mode..."
        npm test
        ;;
        
    "coverage")
        setup_test_env
        if ! check_env_vars "OPENAI_API_KEY" "RESEND_API_KEY"; then
            exit 1
        fi
        run_test_command "coverage" "npm run test:ci" "Test coverage analysis"
        print_status "Coverage report available at: coverage/lcov-report/index.html"
        ;;
        
    "ci")
        setup_test_env
        if ! check_env_vars "OPENAI_API_KEY" "RESEND_API_KEY"; then
            exit 1
        fi
        run_test_command "ci" "npm run test:ci" "CI test suite"
        ;;
        
    "email-format")
        setup_test_env
        print_status "Running email formatting tests specifically..."
        run_test_command "email-format" "npx jest __tests__/unit/email-formatting.test.ts --verbose" "Email formatting tests"
        run_test_command "email-flow" "npx jest __tests__/integration/email-flow.test.ts --verbose" "Email flow integration tests"
        print_success "Email formatting tests completed"
        ;;
        
    "setup")
        setup_test_env
        ;;
        
    "clean")
        clean_test_artifacts
        ;;
        
    "help"|*)
        show_help
        ;;
esac

exit $?