#!/bin/bash

# BenchBot Development Environment Setup Script
# Automates the setup process for new developers

set -e  # Exit on any error

echo "🚀 Setting up BenchBot development environment..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Node.js is installed
print_status "Checking Node.js installation..."
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed. Please install Node.js 18+ and try again."
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js version 18+ is required. Current version: $(node --version)"
    exit 1
fi

print_success "Node.js $(node --version) detected"

# Check if npm is installed
print_status "Checking npm installation..."
if ! command -v npm &> /dev/null; then
    print_error "npm is not installed. Please install npm and try again."
    exit 1
fi

print_success "npm $(npm --version) detected"

# Install dependencies
print_status "Installing dependencies..."
npm install
print_success "Dependencies installed"

# Install missing dev dependencies if needed
print_status "Installing additional development tools..."
if ! npm list prettier-plugin-tailwindcss &> /dev/null; then
    npm install --save-dev prettier-plugin-tailwindcss
fi

# Set up environment variables
print_status "Setting up environment variables..."
if [ ! -f ".env.local" ]; then
    if [ -f ".env.local.example" ]; then
        cp .env.local.example .env.local
        print_warning "Created .env.local from example. Please update with your API keys."
    else
        print_warning "No .env.local.example found. Please create .env.local manually."
    fi
else
    print_success "Environment file already exists"
fi

# Configure git hooks
print_status "Setting up git hooks..."
if [ -d ".githooks" ]; then
    git config core.hooksPath .githooks
    chmod +x .githooks/pre-commit .githooks/commit-msg
    print_success "Git hooks configured"
else
    print_warning "No .githooks directory found"
fi

# Run quality checks
print_status "Running initial quality checks..."
if npm run type-check; then
    print_success "TypeScript compilation passed"
else
    print_warning "TypeScript compilation has issues - you may need to fix these"
fi

if npm run lint; then
    print_success "Linting passed"
else
    print_warning "Linting has issues - you may need to fix these"
fi

# Test development server
print_status "Testing development server startup..."
timeout 30s npm run dev &> /dev/null &
DEV_PID=$!
sleep 5

if kill -0 $DEV_PID 2> /dev/null; then
    print_success "Development server starts successfully"
    kill $DEV_PID
else
    print_error "Development server failed to start"
fi

# Install additional useful dev tools
print_status "Installing additional development tools..."
if ! command -v make &> /dev/null; then
    print_warning "Make not found. Install build-essentials for Makefile support."
fi

# Create .env.local if it doesn't exist
if [ ! -f ".env.local" ] && [ -f ".env.local.example" ]; then
    cp .env.local.example .env.local
    print_success "Created .env.local from example template"
fi

# Generate useful information
print_status "Setup complete! Here's what you can do next:"
echo ""
echo "🚀 Quick Commands:"
echo "  make dev             - Start development server"
echo "  make test            - Run all tests"  
echo "  make quality         - Run quality checks"
echo "  make fix             - Auto-fix code issues"
echo "  make commit          - Interactive commit with checks"
echo ""
echo "🔧 Alternative Commands:"
echo "  npm run dev          - Start development server"
echo "  npm run build        - Build for production"  
echo "  npm run quality:check - Run all quality checks"
echo "  bash scripts/dev-workflow.sh [command] - Use workflow script"
echo ""
echo "🐛 Debugging:"
echo "  Press F5 in VS Code to debug the Next.js app"
echo "  Use .vscode/api-tests.http for API testing"
echo "  Run 'make help' for all available commands"
echo ""
echo "📚 Documentation:"
echo "  DEV_QUICKSTART.md    - Development quickstart guide"
echo "  CLAUDE.md            - Development guidelines"
echo "  README.md            - Project overview"
echo ""
print_success "Development environment setup complete!"
print_status "Next steps:"
print_status "1. Copy .env.local.example to .env.local and add your API keys"
print_status "2. Start development with: make dev"
print_status "3. Read DEV_QUICKSTART.md for workflow guidance"