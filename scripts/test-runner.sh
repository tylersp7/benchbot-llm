#!/bin/bash

# BenchBot Comprehensive Test Runner
# Enhanced version of the frontend test runner with additional capabilities

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
BACKEND_DIR="$PROJECT_ROOT/backend"
RESULTS_DIR="$PROJECT_ROOT/test-results"

# Function to print colored output
print_header() {
    echo -e "${PURPLE}============================================${NC}"
    echo -e "${PURPLE} BenchBot Comprehensive Test Runner${NC}"
    echo -e "${PURPLE}============================================${NC}"
    echo ""
}

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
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

print_section() {
    echo ""
    echo -e "${CYAN}--- $1 ---${NC}"
}

# Function to create results directory
create_results_dir() {
    mkdir -p "$RESULTS_DIR"/{frontend,backend,integration,reports}
    export TEST_RESULTS_DIR="$RESULTS_DIR"
}

# Function to check prerequisites
check_prerequisites() {
    print_section "Checking Prerequisites"
    
    local missing_tools=()
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        missing_tools+=("Node.js")
    else
        print_success "Node.js $(node --version) found"
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        missing_tools+=("npm")
    else
        print_success "npm $(npm --version) found"
    fi
    
    # Check Python (optional for backend)
    if command -v python3 &> /dev/null; then
        print_success "Python $(python3 --version) found"
    else
        print_warning "Python not found (backend tests will be skipped)"
    fi
    
    # Check directories
    if [ -d "$FRONTEND_DIR" ]; then
        print_success "Frontend directory found"
    else
        print_error "Frontend directory not found: $FRONTEND_DIR"
        exit 1
    fi
    
    if [ -d "$BACKEND_DIR" ]; then
        print_success "Backend directory found"
        export HAS_BACKEND=true
    else
        print_warning "Backend directory not found (backend tests will be skipped)"
        export HAS_BACKEND=false
    fi
    
    if [ ${#missing_tools[@]} -gt 0 ]; then
        print_error "Missing required tools: ${missing_tools[*]}"
        exit 1
    fi
}

# Function to setup environments
setup_environments() {
    print_section "Setting Up Test Environment"
    
    # Frontend setup
    if [ -d "$FRONTEND_DIR" ]; then
        print_status "Installing frontend dependencies..."
        cd "$FRONTEND_DIR"
        if [ ! -d "node_modules" ]; then
            npm ci
        else
            print_status "Frontend dependencies already installed"
        fi
    fi
    
    # Backend setup (if exists)
    if [ "$HAS_BACKEND" = true ]; then
        print_status "Setting up backend environment..."
        cd "$BACKEND_DIR"
        if [ -f "requirements.txt" ]; then
            if ! pip3 show fastapi &> /dev/null; then
                print_status "Installing backend dependencies..."
                pip3 install -r requirements.txt
            else
                print_status "Backend dependencies already installed"
            fi
        fi
    fi
    
    cd "$PROJECT_ROOT"
    create_results_dir
    print_success "Environment setup completed"
}

# Function to run environment validation
validate_environment() {
    print_section "Validating Environment Configuration"
    
    local validation_passed=true
    
    # Check required environment variables
    local required_vars=("OPENAI_API_KEY")
    local optional_vars=("RESEND_API_KEY" "PRODUCTION_BASE_URL" "PRODUCTION_API_KEY")
    
    print_status "Checking required environment variables..."
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var}" ]]; then
            print_error "Required environment variable $var is not set"
            validation_passed=false
        else
            print_success "$var is set"
        fi
    done
    
    print_status "Checking optional environment variables..."
    for var in "${optional_vars[@]}"; do
        if [[ -n "${!var}" ]]; then
            print_success "$var is set"
        else
            print_warning "$var is not set (some tests may be skipped)"
        fi
    done
    
    # Check .env files
    if [ -f "$FRONTEND_DIR/.env.local" ]; then
        print_success "Frontend .env.local found"
    else
        print_warning "Frontend .env.local not found"
    fi
    
    if [ "$validation_passed" = false ]; then
        print_error "Environment validation failed. Please check your configuration."
        exit 1
    fi
    
    print_success "Environment validation completed"
}

# Function to run frontend tests
run_frontend_tests() {
    print_section "Running Frontend Tests"
    
    cd "$FRONTEND_DIR"
    
    local test_suites=("$@")
    if [ ${#test_suites[@]} -eq 0 ]; then
        test_suites=("unit" "integration" "e2e")
    fi
    
    local failed_suites=()
    
    for suite in "${test_suites[@]}"; do
        print_status "Running $suite tests..."
        
        if npm run "test:$suite" > "$RESULTS_DIR/frontend/${suite}_results.log" 2>&1; then
            print_success "$suite tests passed"
        else
            print_error "$suite tests failed"
            failed_suites+=("$suite")
        fi
    done
    
    # Generate coverage report if unit tests were run
    if [[ " ${test_suites[*]} " =~ " unit " ]] && [ ${#failed_suites[@]} -eq 0 ]; then
        print_status "Generating coverage report..."
        npm run test:ci > "$RESULTS_DIR/frontend/coverage_report.log" 2>&1 || true
    fi
    
    if [ ${#failed_suites[@]} -gt 0 ]; then
        print_error "Frontend test suites failed: ${failed_suites[*]}"
        return 1
    fi
    
    print_success "All frontend tests passed"
    return 0
}

# Function to run backend tests
run_backend_tests() {
    print_section "Running Backend Tests"
    
    if [ "$HAS_BACKEND" != true ]; then
        print_warning "Backend not found, skipping backend tests"
        return 0
    fi
    
    cd "$BACKEND_DIR"
    
    # Check if backend test script exists
    if [ -f "run_tests.sh" ]; then
        print_status "Running backend tests using run_tests.sh..."
        chmod +x run_tests.sh
        if ./run_tests.sh > "$RESULTS_DIR/backend/test_results.log" 2>&1; then
            print_success "Backend tests passed"
        else
            print_error "Backend tests failed"
            return 1
        fi
    else
        print_status "Running backend smoke tests..."
        if python3 -c "
import sys
sys.path.insert(0, '.')

try:
    from benchbot_api import app
    print('✓ API module loads successfully')
    
    from benchbot_schema import ClientReportV1
    print('✓ Schema module loads successfully')
    
    from benchbot_format import build_high_level
    print('✓ Format module loads successfully')
    
    print('✓ All backend smoke tests passed')
except Exception as e:
    print(f'✗ Backend smoke test failed: {e}')
    sys.exit(1)
" > "$RESULTS_DIR/backend/smoke_test_results.log" 2>&1; then
            print_success "Backend smoke tests passed"
        else
            print_error "Backend smoke tests failed"
            return 1
        fi
    fi
    
    return 0
}

# Function to run integration tests
run_integration_tests() {
    print_section "Running Integration Tests"
    
    # Start backend if available
    local backend_pid=""
    if [ "$HAS_BACKEND" = true ]; then
        print_status "Starting backend server for integration tests..."
        cd "$BACKEND_DIR"
        python3 -c "
import uvicorn
from benchbot_api import app
import signal
import sys

def signal_handler(sig, frame):
    print('Backend server stopped')
    sys.exit(0)

signal.signal(signal.SIGTERM, signal_handler)
try:
    uvicorn.run(app, host='127.0.0.1', port=8000, log_level='warning')
except KeyboardInterrupt:
    pass
" > "$RESULTS_DIR/backend/server.log" 2>&1 &
        backend_pid=$!
        sleep 5
        
        # Test backend connectivity
        if curl -sf http://127.0.0.1:8000/health > /dev/null 2>&1; then
            print_success "Backend server started successfully"
        else
            print_warning "Backend server health check failed"
        fi
    fi
    
    # Run frontend integration tests
    cd "$FRONTEND_DIR"
    print_status "Running integration tests..."
    
    local integration_success=true
    if ! npm run test:integration > "$RESULTS_DIR/integration/results.log" 2>&1; then
        print_error "Integration tests failed"
        integration_success=false
    else
        print_success "Integration tests passed"
    fi
    
    # Cleanup backend
    if [ -n "$backend_pid" ]; then
        print_status "Stopping backend server..."
        kill $backend_pid 2>/dev/null || true
        wait $backend_pid 2>/dev/null || true
    fi
    
    if [ "$integration_success" = false ]; then
        return 1
    fi
    
    return 0
}

# Function to run production tests
run_production_tests() {
    print_section "Running Production Tests"
    
    if [[ -z "${PRODUCTION_BASE_URL}" ]]; then
        export PRODUCTION_BASE_URL="https://benchbot.vercel.app"
        print_warning "Using default PRODUCTION_BASE_URL: $PRODUCTION_BASE_URL"
    fi
    
    cd "$FRONTEND_DIR"
    export NODE_ENV=production
    export TEST_ENVIRONMENT=production
    
    print_status "Running production smoke tests..."
    if npm run test:smoke > "$RESULTS_DIR/production/smoke_results.log" 2>&1; then
        print_success "Production smoke tests passed"
    else
        print_error "Production smoke tests failed"
        return 1
    fi
    
    print_status "Running production health checks..."
    if npm run test:health > "$RESULTS_DIR/production/health_results.log" 2>&1; then
        print_success "Production health checks passed"
    else
        print_error "Production health checks failed"
        return 1
    fi
    
    return 0
}

# Function to generate test report
generate_report() {
    print_section "Generating Test Report"
    
    local report_file="$RESULTS_DIR/reports/test_report.html"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    cat > "$report_file" << EOF
<!DOCTYPE html>
<html>
<head>
    <title>BenchBot Test Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f5f5f5; padding: 20px; border-radius: 5px; }
        .section { margin: 20px 0; }
        .success { color: #28a745; }
        .error { color: #dc3545; }
        .warning { color: #ffc107; }
        .log { background: #f8f9fa; padding: 10px; border-left: 3px solid #007bff; margin: 10px 0; }
        pre { background: #f8f9fa; padding: 10px; overflow-x: auto; }
    </style>
</head>
<body>
    <div class="header">
        <h1>BenchBot Test Report</h1>
        <p>Generated on: $timestamp</p>
        <p>Project: $(basename "$PROJECT_ROOT")</p>
    </div>
    
    <div class="section">
        <h2>Test Summary</h2>
        <ul>
EOF

    # Add test results to report
    if [ -f "$RESULTS_DIR/frontend/unit_results.log" ]; then
        echo "            <li class=\"success\">Frontend Unit Tests: Completed</li>" >> "$report_file"
    fi
    
    if [ -f "$RESULTS_DIR/backend/test_results.log" ]; then
        echo "            <li class=\"success\">Backend Tests: Completed</li>" >> "$report_file"
    fi
    
    if [ -f "$RESULTS_DIR/integration/results.log" ]; then
        echo "            <li class=\"success\">Integration Tests: Completed</li>" >> "$report_file"
    fi
    
    cat >> "$report_file" << EOF
        </ul>
    </div>
    
    <div class="section">
        <h2>Test Logs</h2>
EOF

    # Add log files
    for log_file in $(find "$RESULTS_DIR" -name "*.log" -type f); do
        local log_name=$(basename "$log_file" .log)
        echo "        <h3>$log_name</h3>" >> "$report_file"
        echo "        <pre>$(cat "$log_file" | head -50)</pre>" >> "$report_file"
    done
    
    cat >> "$report_file" << EOF
    </div>
</body>
</html>
EOF

    print_success "Test report generated: $report_file"
}

# Function to cleanup
cleanup() {
    print_section "Cleaning Up"
    
    # Kill any remaining processes
    pkill -f "uvicorn.*benchbot_api" 2>/dev/null || true
    
    print_success "Cleanup completed"
}

# Function to display help
show_help() {
    cat << EOF
BenchBot Comprehensive Test Runner

Usage: $0 [COMMAND] [OPTIONS]

Commands:
  all                Run all test suites
  frontend           Run frontend tests only
  backend            Run backend tests only  
  integration        Run integration tests only
  production         Run production tests only
  validate           Validate environment only
  report             Generate test report from existing results
  clean              Clean test artifacts
  help               Show this help message

Frontend Test Options:
  --unit             Run unit tests only
  --integration      Run integration tests only
  --e2e              Run e2e tests only

Production Test Options:
  --url URL          Set production URL (default: https://benchbot.vercel.app)

Examples:
  $0 all                     # Run complete test suite
  $0 frontend --unit         # Run frontend unit tests only
  $0 production --url https://my-app.com
  $0 validate                # Check environment configuration
  $0 report                  # Generate HTML report

Environment Variables:
  OPENAI_API_KEY            Required for integration/e2e tests
  RESEND_API_KEY           Required for email tests
  PRODUCTION_BASE_URL      Production URL for tests
  PRODUCTION_API_KEY       Production API key

EOF
}

# Main execution logic
main() {
    print_header
    
    # Parse command line arguments
    local command="${1:-help}"
    shift || true
    
    # Set up trap for cleanup
    trap cleanup EXIT
    
    case "$command" in
        "all")
            check_prerequisites
            setup_environments
            validate_environment
            
            local overall_success=true
            
            if ! run_frontend_tests; then
                overall_success=false
            fi
            
            if ! run_backend_tests; then
                overall_success=false
            fi
            
            if ! run_integration_tests; then
                overall_success=false
            fi
            
            generate_report
            
            if [ "$overall_success" = true ]; then
                print_success "All test suites completed successfully!"
                exit 0
            else
                print_error "Some test suites failed. Check the logs for details."
                exit 1
            fi
            ;;
            
        "frontend")
            check_prerequisites
            setup_environments
            
            local test_suites=()
            while [[ $# -gt 0 ]]; do
                case $1 in
                    --unit) test_suites+=("unit"); shift ;;
                    --integration) test_suites+=("integration"); shift ;;
                    --e2e) test_suites+=("e2e"); shift ;;
                    *) shift ;;
                esac
            done
            
            if run_frontend_tests "${test_suites[@]}"; then
                print_success "Frontend tests completed successfully!"
                exit 0
            else
                exit 1
            fi
            ;;
            
        "backend")
            check_prerequisites
            setup_environments
            
            if run_backend_tests; then
                print_success "Backend tests completed successfully!"
                exit 0
            else
                exit 1
            fi
            ;;
            
        "integration")
            check_prerequisites
            setup_environments
            validate_environment
            
            if run_integration_tests; then
                print_success "Integration tests completed successfully!"
                exit 0
            else
                exit 1
            fi
            ;;
            
        "production")
            while [[ $# -gt 0 ]]; do
                case $1 in
                    --url) export PRODUCTION_BASE_URL="$2"; shift 2 ;;
                    *) shift ;;
                esac
            done
            
            check_prerequisites
            setup_environments
            
            if run_production_tests; then
                print_success "Production tests completed successfully!"
                exit 0
            else
                exit 1
            fi
            ;;
            
        "validate")
            check_prerequisites
            validate_environment
            print_success "Environment validation completed!"
            ;;
            
        "report")
            generate_report
            ;;
            
        "clean")
            rm -rf "$RESULTS_DIR"
            cd "$FRONTEND_DIR" && rm -rf coverage .jest-cache test-results
            if [ "$HAS_BACKEND" = true ]; then
                cd "$BACKEND_DIR" && rm -rf htmlcov .coverage test-results
            fi
            print_success "Test artifacts cleaned"
            ;;
            
        "help"|*)
            show_help
            ;;
    esac
}

# Run main function with all arguments
main "$@"