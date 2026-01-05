# BenchBot Development Quickstart

Welcome to BenchBot! This guide gets you from zero to productive development in under 5 minutes.

## 🚀 Quick Setup (< 5 minutes)

### Prerequisites

- Node.js 18+
- Git
- VS Code (recommended)

### One-Command Setup

```bash
# Clone and setup everything
git clone [repo-url] benchbot
cd benchbot/frontend
make setup
# or: bash scripts/dev-workflow.sh setup
```

## 💻 Daily Development Workflow

### Start Development

```bash
make dev                    # Start dev server + debugging
# or: npm run dev
```

### Before Committing

```bash
make quality               # Run all quality checks
make fix                   # Auto-fix formatting/linting
make commit                # Interactive commit with pre-checks
```

### Available Commands

| Command         | Description       | Alias          |
| --------------- | ----------------- | -------------- |
| `make setup`    | First-time setup  | `make install` |
| `make dev`      | Start development | `make start`   |
| `make test`     | Run all tests     | -              |
| `make quality`  | Quality checks    | `make lint`    |
| `make fix`      | Auto-fix issues   | `make format`  |
| `make build`    | Production build  | -              |
| `make security` | Security audit    | `make audit`   |
| `make deps`     | Update deps       | `make update`  |
| `make clean`    | Clean environment | -              |
| `make commit`   | Guided commit     | -              |

## 🛠️ VS Code Setup

### Recommended Extensions (Auto-installed)

- TypeScript + Next.js support
- ESLint + Prettier
- Tailwind CSS IntelliSense
- Jest test runner
- GitLens
- REST Client (for API testing)

### Key VS Code Features

- **F5** - Debug Next.js app
- **Ctrl+Shift+P** > "Jest: Debug Current Test"
- **Ctrl+Shift+P** > "REST Client: Send Request" (in .http files)
- **Cmd+K, Cmd+S** - Keyboard shortcuts

### Debugging

1. **Frontend**: F5 → "Next.js: debug full stack"
2. **API Routes**: F5 → "Next.js: debug API route"
3. **Tests**: F5 → "Jest: Debug Current Test"
4. **Network**: Use `.vscode/api-tests.http` for API testing

## 🧪 Testing Strategy

### Test Types

```bash
npm run test:unit          # Fast unit tests
npm run test:integration   # API integration tests
npm run test:e2e          # End-to-end workflows
npm run test:performance  # Performance benchmarks
npm run test:ci           # Full CI test suite
```

### Test-Driven Development

1. Write failing test
2. Implement feature
3. Run `make quality` to ensure all checks pass
4. Commit with `make commit`

## 📈 Performance Monitoring

### Bundle Analysis

```bash
npm run analyze           # Interactive bundle analyzer
npm run perf:size        # Check bundle size limits
npm run perf:lighthouse  # Lighthouse audit
```

### Development Metrics

- **Build size limits**: Enforced via size-limit
- **Performance budgets**: Configured in next.config.js
- **Type checking**: Strict TypeScript configuration
- **Code quality**: ESLint + Prettier + pre-commit hooks

## 🔧 Troubleshooting

### Common Issues

**Port already in use:**

```bash
lsof -ti:3000 | xargs kill -9  # Kill process on port 3000
```

**Dependencies out of sync:**

```bash
make clean                     # Clean and reinstall
```

**TypeScript errors:**

```bash
npm run type-check            # Check types
rm -rf .next && npm run dev   # Clear Next.js cache
```

**Tests failing:**

```bash
npm run test:unit -- --verbose  # Detailed test output
```

**Git hooks not working:**

```bash
git config core.hooksPath .githooks
chmod +x .githooks/*
```

### Performance Issues

**Slow build times:**

```bash
npm run build -- --debug     # Debug build process
```

**Large bundle size:**

```bash
npm run analyze              # Analyze bundle composition
```

## 📚 Key Files & Directories

```
frontend/
├── .vscode/           # VS Code configuration
├── .githooks/         # Git hooks for quality gates
├── scripts/           # Development automation scripts
├── __tests__/         # Test files by type
├── components/        # React components
├── pages/            # Next.js pages and API routes
├── lib/              # Utility libraries
├── public/           # Static assets
└── styles/           # CSS and styling
```

## 🚨 Quality Gates

Every commit automatically checks:

- ✅ TypeScript compilation
- ✅ ESLint rules
- ✅ Prettier formatting
- ✅ Unit tests for changed files
- ✅ No console.log statements
- ✅ Security vulnerabilities

## 🎯 Best Practices

### Code Style

- Use TypeScript strict mode
- Follow conventional commit messages
- Write tests for new features
- Use semantic HTML and accessible components
- Optimize for Web Vitals (LCP, FID, CLS)

### Git Workflow

```bash
git checkout -b feature/your-feature
# Make changes
make quality                    # Check quality
make commit                     # Interactive commit
git push -u origin feature/your-feature
# Open pull request
```

### API Development

- Use `.vscode/api-tests.http` for API testing
- Test both frontend API routes and backend endpoints
- Include error handling and validation
- Document API changes

## 🚀 Deployment

### Vercel (Frontend)

```bash
git push origin main           # Auto-deploys to Vercel
```

### Fly.io (Backend - if needed)

```bash
cd ../backend
fly deploy
```

## 📞 Getting Help

1. Check this guide first
2. Run `make help` for command reference
3. Check existing tests for examples
4. Use VS Code's IntelliSense and error highlighting
5. Review the project's CLAUDE.md for detailed guidelines

---

**Happy coding! 🎉**

_This setup is optimized for speed and productivity. All tools are pre-configured to work together seamlessly._
