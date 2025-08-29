# BenchBot Frontend Makefile
# Convenient commands for development workflow

.PHONY: help setup dev test quality fix build clean security deps commit reset

# Default target
help:
	@echo "BenchBot Development Commands"
	@echo "============================="
	@echo ""
	@echo "Setup & Environment:"
	@echo "  make setup     - Initialize development environment"
	@echo "  make clean     - Clean build artifacts and reinstall"
	@echo "  make reset     - Full environment reset"
	@echo ""
	@echo "Development:"
	@echo "  make dev       - Start development server"
	@echo "  make build     - Build for production"
	@echo "  make test      - Run all tests"
	@echo ""
	@echo "Code Quality:"
	@echo "  make quality   - Run quality checks"
	@echo "  make fix       - Auto-fix linting and formatting"
	@echo "  make security  - Security audit"
	@echo ""
	@echo "Maintenance:"
	@echo "  make deps      - Check and update dependencies"
	@echo "  make commit    - Interactive commit with checks"
	@echo ""

setup:
	@echo "🚀 Setting up BenchBot development environment..."
	@bash scripts/dev-workflow.sh setup

dev:
	@echo "💻 Starting development server..."
	@bash scripts/dev-workflow.sh dev

test:
	@echo "🧪 Running comprehensive tests..."
	@bash scripts/dev-workflow.sh test

quality:
	@echo "✅ Running quality checks..."
	@bash scripts/dev-workflow.sh quality

fix:
	@echo "🔧 Auto-fixing code issues..."
	@bash scripts/dev-workflow.sh fix

build:
	@echo "🏗️ Building and analyzing..."
	@bash scripts/dev-workflow.sh build

clean:
	@echo "🧹 Cleaning environment..."
	@bash scripts/dev-workflow.sh clean

security:
	@echo "🔒 Running security audit..."
	@bash scripts/dev-workflow.sh security

deps:
	@echo "📦 Checking dependencies..."
	@bash scripts/dev-workflow.sh deps

commit:
	@echo "📝 Interactive commit..."
	@bash scripts/dev-workflow.sh commit

reset:
	@echo "🔄 Resetting environment..."
	@bash scripts/dev-workflow.sh reset

# Quick shortcuts
install: setup
start: dev  
lint: quality
format: fix
audit: security
update: deps

# Advanced targets
test-unit:
	@npm run test:unit

test-integration:
	@npm run test:integration

test-e2e:
	@npm run test:e2e

test-performance:
	@npm run test:performance

analyze:
	@npm run analyze

# CI/CD helpers  
ci-quality:
	@npm run quality:check

ci-test:
	@npm run test:ci

ci-build:
	@npm run build

ci-security:
	@npm audit --audit-level=moderate