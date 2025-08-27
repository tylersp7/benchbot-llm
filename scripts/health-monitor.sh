#!/bin/bash

# BenchBot Health Monitor
# Continuous monitoring script for production health checks

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
LOG_DIR="$PROJECT_ROOT/logs"
ALERT_LOG="$LOG_DIR/alerts.log"
HEALTH_LOG="$LOG_DIR/health.log"

# Default configuration
DEFAULT_INTERVAL=300  # 5 minutes
DEFAULT_TIMEOUT=30
DEFAULT_MAX_FAILURES=3
DEFAULT_BASE_URL="https://benchbot.vercel.app"

# Environment variables with defaults
MONITOR_INTERVAL=${MONITOR_INTERVAL:-$DEFAULT_INTERVAL}
MONITOR_TIMEOUT=${MONITOR_TIMEOUT:-$DEFAULT_TIMEOUT}
MAX_CONSECUTIVE_FAILURES=${MAX_CONSECUTIVE_FAILURES:-$DEFAULT_MAX_FAILURES}
PRODUCTION_BASE_URL=${PRODUCTION_BASE_URL:-$DEFAULT_BASE_URL}

# State tracking
consecutive_failures=0
last_alert_time=0
alert_cooldown=3600  # 1 hour cooldown between alerts

# Function to print colored output
print_success() {
    echo -e "${GREEN}✅ $(date '+%Y-%m-%d %H:%M:%S') - $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $(date '+%Y-%m-%d %H:%M:%S') - $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $(date '+%Y-%m-%d %H:%M:%S') - $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $(date '+%Y-%m-%d %H:%M:%S') - $1${NC}"
}

print_header() {
    echo -e "${PURPLE}================================${NC}"
    echo -e "${PURPLE} BenchBot Health Monitor${NC}"
    echo -e "${PURPLE} Monitoring: $PRODUCTION_BASE_URL${NC}"
    echo -e "${PURPLE} Interval: ${MONITOR_INTERVAL}s${NC}"
    echo -e "${PURPLE}================================${NC}"
    echo ""
}

# Function to setup logging
setup_logging() {
    mkdir -p "$LOG_DIR"
    touch "$HEALTH_LOG" "$ALERT_LOG"
}

# Function to log health status
log_health() {
    local status="$1"
    local message="$2"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    echo "[$timestamp] $status: $message" >> "$HEALTH_LOG"
}

# Function to log alerts
log_alert() {
    local message="$1"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    echo "[$timestamp] ALERT: $message" >> "$ALERT_LOG"
}

# Function to check basic connectivity
check_connectivity() {
    local url="$1"
    local timeout="$2"
    
    if curl -sf --max-time "$timeout" "$url" > /dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

# Function to check API health endpoint
check_api_health() {
    local base_url="$1"
    local health_url="$base_url/api/health"
    local timeout="$2"
    
    print_info "Checking API health: $health_url"
    
    local response
    local http_code
    
    # Get response and HTTP status code
    response=$(curl -sf --max-time "$timeout" -w "%{http_code}" "$health_url" 2>/dev/null)
    http_code="${response: -3}"
    response_body="${response%???}"
    
    if [ "$http_code" = "200" ]; then
        print_success "API health check passed (HTTP $http_code)"
        log_health "SUCCESS" "API health check passed - $health_url"
        return 0
    else
        print_error "API health check failed (HTTP $http_code)"
        log_health "FAILURE" "API health check failed - $health_url (HTTP $http_code)"
        return 1
    fi
}

# Function to check page load times
check_page_performance() {
    local url="$1"
    local timeout="$2"
    local max_time="5.0"  # 5 seconds max acceptable
    
    print_info "Checking page performance: $url"
    
    local total_time
    total_time=$(curl -sf --max-time "$timeout" -w "%{time_total}" -o /dev/null "$url" 2>/dev/null)
    
    if [ $? -eq 0 ]; then
        # Convert to milliseconds for easier comparison
        local time_ms=$(echo "$total_time * 1000" | bc -l 2>/dev/null || echo "0")
        local time_int=${time_ms%.*}  # Remove decimal part
        
        if [ "${time_int:-0}" -gt 5000 ]; then  # > 5 seconds
            print_warning "Page load time slow: ${total_time}s"
            log_health "WARNING" "Page load time slow: ${total_time}s - $url"
        else
            print_success "Page load time good: ${total_time}s"
            log_health "SUCCESS" "Page load time: ${total_time}s - $url"
        fi
        return 0
    else
        print_error "Page performance check failed"
        log_health "FAILURE" "Page performance check failed - $url"
        return 1
    fi
}

# Function to check SSL certificate
check_ssl_certificate() {
    local url="$1"
    local domain=$(echo "$url" | sed 's|https\?://||' | sed 's|/.*||')
    
    print_info "Checking SSL certificate: $domain"
    
    local expiry_date
    local days_until_expiry
    
    # Get certificate expiry date
    expiry_date=$(openssl s_client -servername "$domain" -connect "$domain:443" -showcerts </dev/null 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
    
    if [ -n "$expiry_date" ]; then
        # Calculate days until expiry
        local expiry_epoch=$(date -d "$expiry_date" +%s 2>/dev/null)
        local current_epoch=$(date +%s)
        days_until_expiry=$(( (expiry_epoch - current_epoch) / 86400 ))
        
        if [ "$days_until_expiry" -lt 30 ]; then
            print_warning "SSL certificate expires in $days_until_expiry days"
            log_health "WARNING" "SSL certificate expires in $days_until_expiry days - $domain"
        else
            print_success "SSL certificate valid for $days_until_expiry days"
            log_health "SUCCESS" "SSL certificate valid for $days_until_expiry days - $domain"
        fi
        return 0
    else
        print_error "Could not check SSL certificate"
        log_health "FAILURE" "Could not check SSL certificate - $domain"
        return 1
    fi
}

# Function to check external service dependencies
check_external_services() {
    print_info "Checking external service dependencies"
    
    local services=(
        "https://api.openai.com/v1/models:OpenAI API"
        "https://httpbin.org/status/200:HTTP Test Service"
    )
    
    local failures=0
    
    for service_info in "${services[@]}"; do
        local service_url="${service_info%%:*}"
        local service_name="${service_info#*:}"
        
        if check_connectivity "$service_url" 10; then
            print_success "$service_name is accessible"
            log_health "SUCCESS" "External service accessible - $service_name"
        else
            print_error "$service_name is not accessible"
            log_health "FAILURE" "External service not accessible - $service_name"
            ((failures++))
        fi
    done
    
    if [ $failures -eq 0 ]; then
        return 0
    else
        return 1
    fi
}

# Function to run comprehensive health check
run_health_check() {
    local check_passed=true
    
    print_info "Starting comprehensive health check"
    
    # Basic connectivity check
    if ! check_connectivity "$PRODUCTION_BASE_URL" "$MONITOR_TIMEOUT"; then
        print_error "Basic connectivity check failed"
        check_passed=false
    fi
    
    # API health endpoint check
    if ! check_api_health "$PRODUCTION_BASE_URL" "$MONITOR_TIMEOUT"; then
        check_passed=false
    fi
    
    # Page performance check
    if ! check_page_performance "$PRODUCTION_BASE_URL" "$MONITOR_TIMEOUT"; then
        check_passed=false
    fi
    
    # SSL certificate check (only for HTTPS URLs)
    if [[ "$PRODUCTION_BASE_URL" =~ ^https:// ]]; then
        check_ssl_certificate "$PRODUCTION_BASE_URL" || true  # Don't fail on SSL check
    fi
    
    # External services check
    if ! check_external_services; then
        print_warning "Some external services are not accessible"
    fi
    
    if [ "$check_passed" = true ]; then
        consecutive_failures=0
        print_success "Health check completed successfully"
        log_health "SUCCESS" "Comprehensive health check passed"
        return 0
    else
        ((consecutive_failures++))
        print_error "Health check failed (consecutive failures: $consecutive_failures)"
        log_health "FAILURE" "Comprehensive health check failed (consecutive failures: $consecutive_failures)"
        return 1
    fi
}

# Function to send alert
send_alert() {
    local message="$1"
    local current_time=$(date +%s)
    
    # Check if we're in cooldown period
    if [ $((current_time - last_alert_time)) -lt $alert_cooldown ]; then
        print_info "Alert suppressed (cooldown period)"
        return
    fi
    
    print_error "SENDING ALERT: $message"
    log_alert "$message"
    
    # Send to various channels if configured
    
    # Slack webhook (if configured)
    if [ -n "$SLACK_WEBHOOK_URL" ]; then
        curl -sf -X POST "$SLACK_WEBHOOK_URL" \
            -H 'Content-Type: application/json' \
            -d "{\"text\":\"🚨 BenchBot Alert: $message\"}" \
            > /dev/null 2>&1 || print_warning "Failed to send Slack alert"
    fi
    
    # Discord webhook (if configured)
    if [ -n "$DISCORD_WEBHOOK_URL" ]; then
        curl -sf -X POST "$DISCORD_WEBHOOK_URL" \
            -H 'Content-Type: application/json' \
            -d "{\"content\":\"🚨 **BenchBot Alert**: $message\"}" \
            > /dev/null 2>&1 || print_warning "Failed to send Discord alert"
    fi
    
    # Email alert (if configured with sendmail)
    if command -v sendmail &> /dev/null && [ -n "$ALERT_EMAIL" ]; then
        echo "Subject: BenchBot Health Alert
        
🚨 BenchBot Health Alert

$message

Time: $(date)
URL: $PRODUCTION_BASE_URL

This is an automated alert from the BenchBot health monitoring system." | sendmail "$ALERT_EMAIL" 2>/dev/null || print_warning "Failed to send email alert"
    fi
    
    last_alert_time=$current_time
}

# Function to check if alert should be sent
check_alert_conditions() {
    if [ $consecutive_failures -ge $MAX_CONSECUTIVE_FAILURES ]; then
        send_alert "Health check failed $consecutive_failures consecutive times. Service may be down!"
    fi
}

# Function to generate health report
generate_health_report() {
    local report_file="$LOG_DIR/health-report.html"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    cat > "$report_file" << EOF
<!DOCTYPE html>
<html>
<head>
    <title>BenchBot Health Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; background: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        .header { background: #007bff; color: white; padding: 20px; margin: -20px -20px 20px -20px; border-radius: 8px 8px 0 0; }
        .status { padding: 10px; margin: 10px 0; border-radius: 4px; }
        .success { background: #d4edda; color: #155724; border-left: 4px solid #28a745; }
        .failure { background: #f8d7da; color: #721c24; border-left: 4px solid #dc3545; }
        .warning { background: #fff3cd; color: #856404; border-left: 4px solid #ffc107; }
        .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin: 20px 0; }
        .metric { background: #f8f9fa; padding: 15px; border-radius: 4px; border-left: 4px solid #007bff; }
        .log { background: #f8f9fa; padding: 15px; border-radius: 4px; max-height: 300px; overflow-y: auto; }
        pre { margin: 0; white-space: pre-wrap; }
    </style>
    <meta http-equiv="refresh" content="60">
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>BenchBot Health Monitor</h1>
            <p>Last updated: $timestamp</p>
            <p>Monitoring: $PRODUCTION_BASE_URL</p>
        </div>
        
        <div class="metrics">
            <div class="metric">
                <h3>Consecutive Failures</h3>
                <p style="font-size: 2em; margin: 0; color: $([ $consecutive_failures -gt 0 ] && echo '#dc3545' || echo '#28a745');">$consecutive_failures</p>
            </div>
            <div class="metric">
                <h3>Check Interval</h3>
                <p style="font-size: 2em; margin: 0;">${MONITOR_INTERVAL}s</p>
            </div>
            <div class="metric">
                <h3>Max Failures Threshold</h3>
                <p style="font-size: 2em; margin: 0;">$MAX_CONSECUTIVE_FAILURES</p>
            </div>
        </div>
        
        <div class="status $([ $consecutive_failures -eq 0 ] && echo 'success' || echo 'failure')">
            <h3>Current Status</h3>
            <p>$([ $consecutive_failures -eq 0 ] && echo '✅ All systems operational' || echo "❌ $consecutive_failures consecutive failures detected")</p>
        </div>
        
        <div class="log">
            <h3>Recent Health Log</h3>
            <pre>$(tail -20 "$HEALTH_LOG" 2>/dev/null || echo "No health log entries found")</pre>
        </div>
        
        <div class="log">
            <h3>Recent Alerts</h3>
            <pre>$(tail -10 "$ALERT_LOG" 2>/dev/null || echo "No alert log entries found")</pre>
        </div>
    </div>
</body>
</html>
EOF

    print_info "Health report generated: $report_file"
}

# Function to cleanup old logs
cleanup_logs() {
    # Keep only last 1000 lines of each log file
    if [ -f "$HEALTH_LOG" ] && [ $(wc -l < "$HEALTH_LOG") -gt 1000 ]; then
        tail -1000 "$HEALTH_LOG" > "${HEALTH_LOG}.tmp" && mv "${HEALTH_LOG}.tmp" "$HEALTH_LOG"
    fi
    
    if [ -f "$ALERT_LOG" ] && [ $(wc -l < "$ALERT_LOG") -gt 1000 ]; then
        tail -1000 "$ALERT_LOG" > "${ALERT_LOG}.tmp" && mv "${ALERT_LOG}.tmp" "$ALERT_LOG"
    fi
}

# Function to handle signals
handle_signal() {
    print_info "Received signal, shutting down gracefully..."
    generate_health_report
    exit 0
}

# Function to show usage
show_help() {
    cat << EOF
BenchBot Health Monitor

Usage: $0 [OPTIONS]

Options:
  --url URL              Base URL to monitor (default: $DEFAULT_BASE_URL)
  --interval SECONDS     Check interval in seconds (default: $DEFAULT_INTERVAL)
  --timeout SECONDS      Request timeout in seconds (default: $DEFAULT_TIMEOUT)
  --max-failures COUNT   Max consecutive failures before alert (default: $DEFAULT_MAX_FAILURES)
  --daemon              Run as daemon (background process)
  --once                Run health check once and exit
  --report              Generate health report and exit
  --help                Show this help message

Environment Variables:
  PRODUCTION_BASE_URL    Base URL to monitor
  MONITOR_INTERVAL      Check interval in seconds
  MONITOR_TIMEOUT       Request timeout in seconds
  MAX_CONSECUTIVE_FAILURES  Max failures before alert
  SLACK_WEBHOOK_URL     Slack webhook for alerts
  DISCORD_WEBHOOK_URL   Discord webhook for alerts
  ALERT_EMAIL           Email address for alerts

Examples:
  $0                                    # Run with defaults
  $0 --url https://my-app.com --interval 60   # Custom URL and interval
  $0 --once                             # Single health check
  $0 --daemon                           # Run as background daemon

EOF
}

# Main monitoring loop
monitor_loop() {
    local check_count=0
    
    while true; do
        ((check_count++))
        
        print_info "Health check #$check_count"
        
        if run_health_check; then
            print_success "Health check completed successfully"
        else
            print_error "Health check failed"
            check_alert_conditions
        fi
        
        # Generate report every 10 checks
        if [ $((check_count % 10)) -eq 0 ]; then
            generate_health_report
            cleanup_logs
        fi
        
        print_info "Next check in ${MONITOR_INTERVAL} seconds..."
        sleep "$MONITOR_INTERVAL"
    done
}

# Parse command line arguments
main() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --url)
                PRODUCTION_BASE_URL="$2"
                shift 2
                ;;
            --interval)
                MONITOR_INTERVAL="$2"
                shift 2
                ;;
            --timeout)
                MONITOR_TIMEOUT="$2"
                shift 2
                ;;
            --max-failures)
                MAX_CONSECUTIVE_FAILURES="$2"
                shift 2
                ;;
            --daemon)
                # Run as daemon
                nohup "$0" "${@:2}" > "$LOG_DIR/monitor.log" 2>&1 &
                echo "Health monitor started as daemon (PID: $!)"
                echo "$!" > "$LOG_DIR/monitor.pid"
                exit 0
                ;;
            --once)
                setup_logging
                run_health_check
                generate_health_report
                exit $?
                ;;
            --report)
                setup_logging
                generate_health_report
                exit 0
                ;;
            --help)
                show_help
                exit 0
                ;;
            *)
                echo "Unknown option: $1"
                show_help
                exit 1
                ;;
        esac
    done
    
    # Setup
    setup_logging
    print_header
    
    # Set up signal handlers
    trap handle_signal INT TERM
    
    # Start monitoring loop
    monitor_loop
}

# Run main function with all arguments
main "$@"