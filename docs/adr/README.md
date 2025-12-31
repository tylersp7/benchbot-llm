# Architecture Decision Records (ADR)

This directory contains Architecture Decision Records (ADRs) for BenchBot - a lightweight documentation method for recording important architectural decisions and their context.

## What is an ADR?

An ADR is a document that captures an important architectural decision made along with its context and consequences. ADRs help future developers understand:
- **Why** certain decisions were made
- **What** alternatives were considered
- **What** consequences resulted from the decision

## ADR Format

Each ADR follows this template:

```markdown
# ADR-XXX: [Title]

**Status**: [Proposed | Accepted | Deprecated | Superseded]
**Date**: YYYY-MM-DD
**Decision Makers**: [Who made the decision]

## Context

What is the issue we're addressing? What factors are in play?

## Decision

What is the change we're proposing and/or implementing?

## Consequences

What becomes easier or more difficult to do because of this change?

### Positive
- Benefit 1
- Benefit 2

### Negative
- Trade-off 1
- Trade-off 2

## Alternatives Considered

- Alternative 1: Why it was rejected
- Alternative 2: Why it was rejected
```

## Index of ADRs

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [ADR-001](./ADR-001-migrate-to-nextjs-api-routes.md) | Migrate from Fly.io Backend to Next.js API Routes | Accepted | 2025-08-26 |
| [ADR-002](./ADR-002-clerk-authentication.md) | Adopt Clerk for Authentication and Multi-Tenancy | Accepted | 2025-10-15 |
| [ADR-003](./ADR-003-sentry-trackjs-observability.md) | Implement Sentry and TrackJS for Observability | Accepted | 2025-10-21 |
| [ADR-004](./ADR-004-external-signals-three-mode-architecture.md) | Three-Mode External Signals Architecture | Accepted | 2025-10-18 |
| [ADR-005](./ADR-005-materialized-views-performance.md) | Use Materialized Views for Dashboard Performance | Accepted | 2025-10-17 |
| [ADR-006](./ADR-006-ab-testing-guidance-experiment.md) | A/B Testing Infrastructure for Zero-Lead Guidance | Accepted | 2025-12-30 |

## When to Create an ADR

Create an ADR when making a decision that:
- Affects the structure, direction, or philosophy of the project
- Has significant impact on non-functional requirements (performance, security, maintainability)
- Is difficult or expensive to reverse
- Affects multiple teams or components
- Requires buy-in from stakeholders

## ADR Lifecycle

1. **Proposed** - Decision is under consideration
2. **Accepted** - Decision has been approved and implemented
3. **Deprecated** - Decision is no longer relevant but kept for historical context
4. **Superseded** - Decision has been replaced by a newer ADR (link to new ADR)

---

**Last Updated**: December 30, 2025
