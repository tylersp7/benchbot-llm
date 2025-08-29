# BenchBot Development Guide

This guide provides comprehensive information for developing BenchBot efficiently.

## Quick Start

### New Developer Setup (< 5 minutes)

```bash
# 1. Clone and setup
git clone <repository-url>
cd benchbot/frontend
npm run setup

# 2. Start development
npm run dev
```

That's it! The setup script handles everything automatically.

## Development Workflow

### Daily Development Commands

```bash
# Development server with hot reload
npm run dev              # http://localhost:3000

# Development with debugging
npm run dev:debug        # Enables Node.js inspector
npm run dev:turbo        # Uses Turbo (faster builds)

# Code quality (run before committing)
npm run quality:check    # Type-check + lint + format + unit tests
npm run quality:fix      # Auto-fix formatting and linting
npm run quality:full     # Comprehensive quality report

# Testing
npm test                 # Interactive test mode
npm run test:unit        # Unit tests with coverage
npm run test:integration # Integration tests
npm run test:e2e         # End-to-end tests
```

### Code Quality Workflow

The project uses automated quality checks:

1. **Pre-commit hooks** - Run automatically on `git commit`
2. **Format on save** - VS Code automatically formats code
3. **Lint on type** - Real-time error detection
4. **Type checking** - Continuous TypeScript validation

## Project Structure

```
frontend/
├── .vscode/              # VS Code configuration (debugging, tasks, settings)
├── .githooks/            # Git hooks for quality assurance
├── scripts/              # Development automation scripts
├── pages/                # Next.js pages and API routes
├── components/           # React components
├── lib/                  # Utility libraries
├── styles/               # CSS and styling
├── __tests__/            # Test files (unit, integration, e2e)
└── public/               # Static assets
```

## Development Tools

### VS Code Extensions (Auto-installed)

Essential extensions are automatically recommended:

- **TypeScript** - Enhanced TS support
- **ESLint** - Real-time linting
- **Prettier** - Code formatting
- **Tailwind CSS IntelliSense** - CSS class completion
- **React Snippets** - React code snippets
- **GitLens** - Git integration

### Debugging

#### VS Code Debugging (Recommended)

1. Open VS Code
2. Go to "Run and Debug" (Ctrl+Shift+D)
3. Select configuration:
   - **"Next.js: debug server-side"** - Debug API routes
   - **"Next.js: debug client-side"** - Debug React components
   - **"Next.js: debug full stack"** - Debug both
   - **"Jest: Debug Tests"** - Debug test files

4. Set breakpoints and press F5

#### Browser Debugging

```bash
npm run dev:debug
# Then open Chrome DevTools and click the Node.js icon
```

### Performance Analysis

```bash
# Bundle analysis
npm run analyze          # Opens bundle analyzer

# Performance testing
npm run perf:report      # Full performance report
npm run perf:lighthouse  # Lighthouse audit

# Build optimization
npm run build            # Production build
npm run analyze:browser  # Browser bundle analysis
npm run analyze:server   # Server bundle analysis
```

## Code Standards

### TypeScript Configuration

- **Strict mode enabled** - Catch more errors at compile time
- **Path aliases** - Use `@/components/*` instead of relative paths
- **Enhanced type checking** - No implicit any, unused variables, etc.

### ESLint Rules

- **React Hooks** - Enforces rules of hooks
- **TypeScript** - TS-specific linting
- **Next.js** - Framework-specific optimizations
- **Custom rules** - Project-specific standards

### Prettier Formatting

- **Consistent style** - Automatic code formatting
- **Tailwind CSS** - Class sorting for consistency
- **Import organization** - Automatic import sorting

## Common Tasks

### Adding New Components

```bash
# Create component file
touch components/MyComponent.tsx

# Create test file
touch __tests__/unit/components/my-component.test.tsx
```

### Adding API Routes

```bash
# Create API route
touch pages/api/my-endpoint.ts

# Create integration test
touch __tests__/integration/api/my-endpoint.test.ts
```

### Environment Variables

```bash
# Development (auto-loaded)
.env.development

# Production (auto-loaded)
.env.production

# Local overrides (create manually)
.env.local
```

### Database Changes

This project uses a simplified architecture without a traditional database. Data is processed from CSV uploads and stored temporarily in memory.

## Testing Strategy

### Test Types

1. **Unit Tests** (`__tests__/unit/`)
   - Component logic
   - Utility functions
   - Individual API endpoints

2. **Integration Tests** (`__tests__/integration/`)
   - API route integration
   - Component integration
   - Data flow testing

3. **E2E Tests** (`__tests__/e2e/`)
   - User workflows
   - Full application testing
   - Browser automation

4. **Performance Tests** (`__tests__/performance/`)
   - Load testing
   - Benchmark testing
   - Memory usage

### Running Tests

```bash
# Interactive development
npm test

# Specific test types
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:performance

# CI/CD pipeline
npm run test:ci
```

## Troubleshooting

### Common Issues

#### TypeScript Errors

```bash
# Check for type errors
npm run type-check

# Common fixes
rm -rf .next && npm run dev  # Clear Next.js cache
npm run build               # Full type checking
```

#### Linting Issues

```bash
# Auto-fix most issues
npm run lint:fix

# Manual review
npm run lint
```

#### Dependency Issues

```bash
# Clean reinstall
npm run clean
npm run setup

# Update dependencies
npm run deps:check
npm run deps:update
```

#### Performance Issues

```bash
# Analyze bundle size
npm run analyze

# Performance report
npm run perf:report

# Clear all caches
npm run clean
```

### Development Server Issues

```bash
# Clear Next.js cache
rm -rf .next

# Full reset
npm run fresh

# Check for port conflicts
lsof -i :3000
```

## Deployment

### Frontend (Vercel)

1. Push to main branch
2. Vercel automatically deploys
3. Set environment variables in Vercel dashboard

### Local Production Testing

```bash
npm run build
npm run start
```

## Scripts Reference

### Development Scripts

| Script              | Description                  |
| ------------------- | ---------------------------- |
| `npm run dev`       | Start development server     |
| `npm run dev:debug` | Start with Node.js inspector |
| `npm run dev:turbo` | Start with Turbo mode        |

### Quality Scripts

| Script                  | Description                     |
| ----------------------- | ------------------------------- |
| `npm run quality:check` | Quick quality check             |
| `npm run quality:fix`   | Auto-fix formatting and linting |
| `npm run quality:full`  | Comprehensive quality report    |

### Build Scripts

| Script            | Description             |
| ----------------- | ----------------------- |
| `npm run build`   | Production build        |
| `npm run analyze` | Bundle analysis         |
| `npm run start`   | Start production server |

### Test Scripts

| Script              | Description              |
| ------------------- | ------------------------ |
| `npm test`          | Interactive test mode    |
| `npm run test:unit` | Unit tests with coverage |
| `npm run test:ci`   | CI pipeline tests        |

### Utility Scripts

| Script          | Description                   |
| --------------- | ----------------------------- |
| `npm run clean` | Clean build artifacts         |
| `npm run setup` | Setup development environment |
| `npm run fresh` | Clean + setup                 |

## Getting Help

1. **Documentation** - Check `README.md`, `CLAUDE.md`
2. **VS Code** - Use "Go to Definition" (F12) and "Find References"
3. **Tests** - Look at existing tests for examples
4. **Git History** - Check recent commits for patterns

Remember: The development environment is designed to be **invisible when it works**. If you're fighting the tools, something is misconfigured.
