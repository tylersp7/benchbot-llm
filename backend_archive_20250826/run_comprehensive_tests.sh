#!/bin/bash

#
# Comprehensive Test Runner for BenchBot
#
# This script provides a unified interface for running all BenchBot tests
# with proper environment setup, logging, and result reporting.
#

set -e  # Exit on any error

# Color codes for output formatting
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_OUTPUT_DIR="${PROJECT_ROOT}/test_outputs"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
LOG_FILE="${TEST_OUTPUT_DIR}/test_run_${TIMESTAMP}.log"

# Test categories
UNIT_TESTS="tests/unit/"
INTEGRATION_TESTS="tests/integration/" 
E2E_TESTS="tests/e2e/"
PERFORMANCE_TESTS="tests/performance/"
PRODUCTION_TESTS="tests/production/"

# Default test configuration
RUN_UNIT=true
RUN_INTEGRATION=true
RUN_E2E=true
RUN_PERFORMANCE=false
RUN_PRODUCTION=false
RUN_FRONTEND=true
GENERATE_COVERAGE=true
PARALLEL_EXECUTION=true
VERBOSE_OUTPUT=false

# Performance tracking
START_TIME=""
END_TIME=""

print_header() {
    echo -e "${BLUE}================================${NC}"
    echo -e "${BLUE}   BenchBot Comprehensive Test Suite${NC}"
    echo -e "${BLUE}   Started: $(date)${NC}"
    echo -e "${BLUE}================================${NC}"
    echo ""
}

print_section() {
    echo -e "\n${YELLOW}==== $1 ====${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

setup_environment() {
    print_section "Environment Setup"
    
    # Create output directory
    mkdir -p "$TEST_OUTPUT_DIR"
    mkdir -p "$TEST_OUTPUT_DIR/coverage"
    mkdir -p "$TEST_OUTPUT_DIR/reports"
    
    # Set test environment variables
    export BENCHBOT_DRY_RUN=true
    export ENVIRONMENT=test
    export LOG_LEVEL=WARNING
    export PYTHONPATH="${PROJECT_ROOT}:${PYTHONPATH}"
    
    print_success "Test environment configured"
    print_info "Output directory: $TEST_OUTPUT_DIR"
    print_info "Log file: $LOG_FILE"
    
    # Log environment info
    {
        echo "BenchBot Test Run - $(date)"
        echo "Project Root: $PROJECT_ROOT"
        echo "Python Version: $(python --version 2>&1)"
        echo "Pip Version: $(pip --version)"
        echo "Environment Variables:"
        echo "  BENCHBOT_DRY_RUN=$BENCHBOT_DRY_RUN"
        echo "  ENVIRONMENT=$ENVIRONMENT" 
        echo "  LOG_LEVEL=$LOG_LEVEL"
        echo ""
    } > "$LOG_FILE"
}

check_dependencies() {
    print_section "Dependency Check"
    
    # Check Python dependencies
    if ! python -c "import pytest, fastapi, pandas, pydantic" 2>/dev/null; then
        print_error "Missing Python dependencies"
        print_info "Run: pip install -r requirements.txt -r requirements-test.txt"
        exit 1
    fi
    
    print_success "Python dependencies available"
    
    # Check font files for PDF generation
    if [[ -f "fonts/DejaVuSans.ttf" && -f "fonts/DejaVuSans-Bold.ttf" ]]; then
        print_success "Font files available"
    else
        print_warning "Font files missing - PDF tests may fail"
    fi
    
    # Check test data
    if [[ -f "test_data.csv" ]]; then
        print_success "Test data file available"
    else
        print_warning "test_data.csv not found - some tests may use generated data"
    fi
}

run_unit_tests() {
    if [[ "$RUN_UNIT" != "true" ]]; then
        return 0
    fi
    
    print_section "Unit Tests"
    
    local pytest_args=("$UNIT_TESTS")
    local output_file="${TEST_OUTPUT_DIR}/reports/unit_test_results.xml"
    
    if [[ "$GENERATE_COVERAGE" == "true" ]]; then
        pytest_args+=(
            "--cov=."
            "--cov-report=html:${TEST_OUTPUT_DIR}/coverage/unit"
            "--cov-report=xml:${TEST_OUTPUT_DIR}/coverage/unit_coverage.xml"
            "--cov-report=term"
        )
    fi
    
    if [[ "$PARALLEL_EXECUTION" == "true" ]]; then
        pytest_args+=("-n" "auto")
    fi
    
    if [[ "$VERBOSE_OUTPUT" == "true" ]]; then
        pytest_args+=("-v")
    fi
    
    pytest_args+=(
        "--junitxml=$output_file"
        "--tb=short"
        "--durations=10"
        "-m" "unit"
    )
    
    print_info "Running unit tests: pytest ${pytest_args[*]}"
    
    if pytest "${pytest_args[@]}" 2>&1 | tee -a "$LOG_FILE"; then
        print_success "Unit tests passed"
        return 0
    else
        print_error "Unit tests failed"
        return 1
    fi
}

run_integration_tests() {
    if [[ "$RUN_INTEGRATION" != "true" ]]; then
        return 0
    fi
    
    print_section "Integration Tests"
    
    local pytest_args=(
        "$INTEGRATION_TESTS"
        "--junitxml=${TEST_OUTPUT_DIR}/reports/integration_test_results.xml"
        "--tb=short"
        "-m" "integration"
    )
    
    if [[ "$VERBOSE_OUTPUT" == "true" ]]; then
        pytest_args+=("-v")
    fi
    
    print_info "Running integration tests: pytest ${pytest_args[*]}"
    
    if pytest "${pytest_args[@]}" 2>&1 | tee -a "$LOG_FILE"; then
        print_success "Integration tests passed"
        return 0
    else
        print_error "Integration tests failed"
        return 1
    fi
}

run_e2e_tests() {
    if [[ "$RUN_E2E" != "true" ]]; then
        return 0
    fi
    
    print_section "End-to-End Tests"
    
    local pytest_args=(
        "$E2E_TESTS"
        "--junitxml=${TEST_OUTPUT_DIR}/reports/e2e_test_results.xml"
        "--tb=short"
        "--timeout=300"  # 5 minute timeout for E2E
        "-m" "e2e"
    )
    
    if [[ "$VERBOSE_OUTPUT" == "true" ]]; then
        pytest_args+=("-v")
    fi
    
    print_info "Running E2E tests: pytest ${pytest_args[*]}"
    
    if pytest "${pytest_args[@]}" 2>&1 | tee -a "$LOG_FILE"; then
        print_success "E2E tests passed"
        return 0
    else
        print_error "E2E tests failed"
        return 1
    fi
}

run_performance_tests() {
    if [[ "$RUN_PERFORMANCE" != "true" ]]; then
        return 0
    fi
    
    print_section "Performance Tests"
    
    local pytest_args=(
        "$PERFORMANCE_TESTS"
        "--benchmark-only"
        "--benchmark-json=${TEST_OUTPUT_DIR}/reports/benchmark_results.json"
        "--junitxml=${TEST_OUTPUT_DIR}/reports/performance_test_results.xml"
        "-m" "performance and not slow"
    )
    
    if [[ "$VERBOSE_OUTPUT" == "true" ]]; then
        pytest_args+=("-v")
    fi
    
    print_info "Running performance tests: pytest ${pytest_args[*]}"
    
    if pytest "${pytest_args[@]}" 2>&1 | tee -a "$LOG_FILE"; then
        print_success "Performance tests passed"
        return 0
    else
        print_error "Performance tests failed"
        return 1
    fi
}

run_production_tests() {
    if [[ "$RUN_PRODUCTION" != "true" ]]; then
        return 0
    fi
    
    print_section "Production Validation Tests"
    
    # Production tests require special environment
    export ENVIRONMENT=production
    export BENCHBOT_DRY_RUN=false
    
    if [[ -z "$OPENAI_API_KEY" ]]; then
        print_warning "OPENAI_API_KEY not set - skipping production tests"
        return 0
    fi
    
    local pytest_args=(
        "$PRODUCTION_TESTS"
        "--junitxml=${TEST_OUTPUT_DIR}/reports/production_test_results.xml"
        "--tb=short"
        "-m" "production and not slow"
    )
    
    print_info "Running production tests: pytest ${pytest_args[*]}"
    
    if pytest "${pytest_args[@]}" 2>&1 | tee -a "$LOG_FILE"; then
        print_success "Production tests passed"
        return 0
    else
        print_error "Production tests failed"
        return 1
    fi
}

run_frontend_tests() {
    if [[ "$RUN_FRONTEND" != "true" ]]; then
        return 0
    fi
    
    print_section "Frontend Tests"
    
    # Check if frontend directory exists
    if [[ ! -d "../frontend" ]]; then
        print_warning "Frontend directory not found - skipping frontend tests"
        return 0
    fi
    
    cd "../frontend" || {
        print_error "Cannot navigate to frontend directory"
        return 1
    }
    
    # Check if dependencies are installed
    if [[ ! -d "node_modules" ]]; then
        print_info "Installing frontend dependencies..."
        npm ci
    fi
    
    # Run frontend tests
    if npm test -- --coverage --watchAll=false --passWithNoTests 2>&1 | tee -a "$LOG_FILE"; then
        print_success "Frontend tests passed"
        cd "$PROJECT_ROOT"
        return 0
    else
        print_error "Frontend tests failed"
        cd "$PROJECT_ROOT"
        return 1
    fi
}

generate_test_summary() {
    print_section "Test Summary Report"
    
    local summary_file="${TEST_OUTPUT_DIR}/test_summary_${TIMESTAMP}.md"
    
    {
        echo "# BenchBot Test Run Summary"
        echo ""
        echo "**Date**: $(date)"
        echo "**Duration**: $((END_TIME - START_TIME)) seconds"
        echo ""
        echo "## Test Results"
        echo ""
        
        # Check for test result files and summarize
        for result_file in "${TEST_OUTPUT_DIR}/reports/"*.xml; do
            if [[ -f "$result_file" ]]; then
                echo "- $(basename "$result_file"): Available"
            fi
        done
        
        echo ""
        echo "## Coverage Reports"
        
        if [[ -d "${TEST_OUTPUT_DIR}/coverage" ]]; then
            echo "- HTML Coverage: ${TEST_OUTPUT_DIR}/coverage/index.html"
            echo "- XML Coverage: ${TEST_OUTPUT_DIR}/coverage/*_coverage.xml"
        fi
        
        echo ""
        echo "## Performance Results"
        
        if [[ -f "${TEST_OUTPUT_DIR}/reports/benchmark_results.json" ]]; then
            echo "- Benchmark Results: ${TEST_OUTPUT_DIR}/reports/benchmark_results.json"
        fi
        
        echo ""
        echo "## Log Files"
        echo "- Main Log: $LOG_FILE"
        
        echo ""
        echo "## Next Steps"
        echo "1. Review test results and coverage reports"
        echo "2. Address any failing tests or performance regressions" 
        echo "3. Update documentation based on test findings"
        echo "4. Consider adding tests for uncovered code paths"
        
    } > "$summary_file"
    
    print_success "Test summary generated: $summary_file"
    
    # Display key metrics if available
    if command -v jq &> /dev/null; then
        if [[ -f "${TEST_OUTPUT_DIR}/reports/benchmark_results.json" ]]; then
            echo ""
            print_info "Performance Highlights:"
            # Extract key performance metrics (would need actual benchmark structure)
        fi
    fi
}

cleanup() {
    print_section "Cleanup"
    
    # Clean up temporary files
    find "$PROJECT_ROOT" -name "*.pyc" -delete
    find "$PROJECT_ROOT" -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null || true
    
    # Clean up matplotlib artifacts
    python -c "import matplotlib.pyplot as plt; plt.close('all')" 2>/dev/null || true
    
    print_success "Cleanup completed"
}

usage() {
    cat << EOF
Usage: $0 [OPTIONS]

BenchBot Comprehensive Test Runner

Options:
  -u, --unit            Run unit tests (default: true)
  -i, --integration     Run integration tests (default: true)
  -e, --e2e            Run end-to-end tests (default: true)
  -p, --performance    Run performance tests (default: false)
  -P, --production     Run production tests (default: false)
  -f, --frontend       Run frontend tests (default: true)
  -c, --coverage       Generate coverage reports (default: true)
  -j, --parallel       Run tests in parallel (default: true)
  -v, --verbose        Verbose output (default: false)
  -q, --quiet          Quiet mode - only errors and summary
  -h, --help           Show this help message

Test Categories:
  unit                 Fast unit tests for individual components
  integration          Service integration and API endpoint tests
  e2e                  Complete workflow and user journey tests
  performance          Load testing and performance benchmarks
  production           Production environment validation
  frontend             Frontend React/TypeScript tests

Examples:
  $0                           # Run default test suite (unit, integration, e2e, frontend)
  $0 -p                       # Include performance tests
  $0 -P                       # Include production tests
  $0 --unit --performance     # Run only unit and performance tests
  $0 --verbose --no-parallel  # Verbose output without parallelization
  $0 --quiet                  # Minimal output

Environment Variables:
  BENCHBOT_DRY_RUN=true      # Use mock data (required for testing)
  ENVIRONMENT=test           # Test environment mode
  LOG_LEVEL=WARNING          # Reduce log noise
  OPENAI_API_KEY=sk-...      # Required for production tests only

EOF
}

parse_arguments() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            -u|--unit)
                RUN_UNIT=true
                shift
                ;;
            --no-unit)
                RUN_UNIT=false
                shift
                ;;
            -i|--integration)
                RUN_INTEGRATION=true
                shift
                ;;
            --no-integration)
                RUN_INTEGRATION=false
                shift
                ;;
            -e|--e2e)
                RUN_E2E=true
                shift
                ;;
            --no-e2e)
                RUN_E2E=false
                shift
                ;;
            -p|--performance)
                RUN_PERFORMANCE=true
                shift
                ;;
            -P|--production)
                RUN_PRODUCTION=true
                shift
                ;;
            -f|--frontend)
                RUN_FRONTEND=true
                shift
                ;;
            --no-frontend)
                RUN_FRONTEND=false
                shift
                ;;
            -c|--coverage)
                GENERATE_COVERAGE=true
                shift
                ;;
            --no-coverage)
                GENERATE_COVERAGE=false
                shift
                ;;
            -j|--parallel)
                PARALLEL_EXECUTION=true
                shift
                ;;
            --no-parallel)
                PARALLEL_EXECUTION=false
                shift
                ;;
            -v|--verbose)
                VERBOSE_OUTPUT=true
                shift
                ;;
            -q|--quiet)
                VERBOSE_OUTPUT=false
                shift
                ;;
            -h|--help)
                usage
                exit 0
                ;;
            *)
                print_error "Unknown option: $1"
                usage
                exit 1
                ;;
        esac
    done
}

main() {
    START_TIME=$(date +%s)
    
    # Parse command line arguments
    parse_arguments "$@"
    
    # Setup
    print_header
    setup_environment
    check_dependencies
    
    # Track test results
    local test_results=()
    local failed_tests=()
    
    # Run test categories
    if [[ "$RUN_UNIT" == "true" ]]; then
        if run_unit_tests; then
            test_results+=("Unit: PASSED")
        else
            test_results+=("Unit: FAILED")
            failed_tests+=("unit")
        fi
    fi
    
    if [[ "$RUN_INTEGRATION" == "true" ]]; then
        if run_integration_tests; then
            test_results+=("Integration: PASSED")
        else
            test_results+=("Integration: FAILED")
            failed_tests+=("integration")
        fi
    fi
    
    if [[ "$RUN_E2E" == "true" ]]; then
        if run_e2e_tests; then
            test_results+=("E2E: PASSED")
        else
            test_results+=("E2E: FAILED") 
            failed_tests+=("e2e")
        fi
    fi
    
    if [[ "$RUN_PERFORMANCE" == "true" ]]; then
        if run_performance_tests; then
            test_results+=("Performance: PASSED")
        else
            test_results+=("Performance: FAILED")
            failed_tests+=("performance")
        fi
    fi
    
    if [[ "$RUN_PRODUCTION" == "true" ]]; then
        if run_production_tests; then
            test_results+=("Production: PASSED")
        else
            test_results+=("Production: FAILED")
            failed_tests+=("production")
        fi
    fi
    
    if [[ "$RUN_FRONTEND" == "true" ]]; then
        if run_frontend_tests; then
            test_results+=("Frontend: PASSED")
        else
            test_results+=("Frontend: FAILED")
            failed_tests+=("frontend")
        fi
    fi
    
    END_TIME=$(date +%s)
    
    # Generate summary
    generate_test_summary
    
    # Final results
    print_section "Final Results"
    
    echo "Test Results:"
    for result in "${test_results[@]}"; do
        if [[ "$result" == *"PASSED"* ]]; then
            print_success "$result"
        else
            print_error "$result"
        fi
    done
    
    echo ""
    print_info "Total Duration: $((END_TIME - START_TIME)) seconds"
    print_info "Log File: $LOG_FILE"
    
    if [[ "$GENERATE_COVERAGE" == "true" ]]; then
        print_info "Coverage Report: ${TEST_OUTPUT_DIR}/coverage/index.html"
    fi
    
    # Cleanup
    cleanup
    
    # Exit with appropriate code
    if [[ ${#failed_tests[@]} -eq 0 ]]; then
        print_success "All tests passed!"
        exit 0
    else
        print_error "Failed test categories: ${failed_tests[*]}"
        exit 1
    fi
}

# Handle script interruption
trap cleanup EXIT

# Run main function with all arguments
main "$@"