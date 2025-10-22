# ADR-003: Implement Sentry and TrackJS for Observability

**Status**: Accepted
**Date**: 2025-10-21
**Decision Makers**: Tyler Sparks, Claude (AI Assistant)

## Context

As BenchBot moved to production, we needed comprehensive observability to:
1. **Detect and diagnose errors** before users report them
2. **Track performance regressions** as new features are deployed
3. **Understand user behavior** when errors occur (session replay)
4. **Monitor client-side errors** that don't reach the server
5. **Debug production issues** with full context (stack traces, breadcrumbs, user info)

Without observability, we were flying blind:
- Errors only discovered when users reported them
- No visibility into client-side JavaScript errors
- No performance tracking (slow API calls undetected)
- No user session context when debugging issues
- Vercel logs insufficient (no session replay, limited retention, basic filtering)

## Decision

**Implement dual observability stack: Sentry for full-stack error tracking, TrackJS for additional client-side telemetry.**

### Sentry Integration
- Client-side error tracking (`@sentry/nextjs`)
- Server-side error tracking (API routes, serverless functions)
- Performance monitoring with distributed tracing
- Session replay for error reproduction with automatic PII masking
- Source map uploads for readable stack traces
- Clerk user context integration

### TrackJS Integration
- Additional client-side error monitoring
- Browser telemetry (network requests, console logs)
- User session tracking
- Clerk user ID integration for cross-platform tracking

### Configuration
- **Sentry Performance**: 10% sample rate (0.1) - balance visibility with quota usage
- **Sentry Replays**: 0% general sessions, 100% error sessions - maximize debugging value
- **TrackJS**: Optional (Sentry covers most use cases, TrackJS adds browser-specific insights)
- **Self-Test Endpoint**: `/api/observability/self-test` for verifying configuration

## Consequences

### Positive

1. **Proactive Error Detection**:
   - Real-time notifications when errors occur
   - Catch errors before users report them
   - Identify error trends and patterns

2. **Faster Debugging**:
   - Full stack traces with source maps
   - User session replay shows exact steps to reproduce
   - Breadcrumbs (user actions, network requests) provide context
   - Clerk user information (org_id, user_id) attached to every error

3. **Performance Monitoring**:
   - Distributed tracing shows slow database queries
   - API endpoint performance trends
   - Client-side performance metrics (LCP, FID, CLS)

4. **Privacy-First Session Replay**:
   - Automatic text masking for PII (emails, phone numbers, passwords)
   - Media blocking (images, videos)
   - Only records error sessions (not general browsing)

5. **Free Tier Sufficient**:
   - Sentry: 5,000 errors/month, 50 replays/month
   - TrackJS: 10,000 errors/month
   - Current usage: <500 errors/month (well within limits)

6. **Better Customer Support**:
   - Share Sentry error URL with support team
   - Reproduce exact user experience via session replay
   - Faster resolution time

### Negative

1. **Additional Complexity**:
   - Two monitoring services to configure
   - Environment variables for each (11 total)
   - Source map uploads during build process

2. **Monthly Cost (Beyond Free Tier)**:
   - Sentry: $26/month for 50,000 errors
   - TrackJS: $49/month for 100,000 errors
   - Current usage: <500 errors/month (free tier sufficient)

3. **Privacy Considerations**:
   - Error data sent to third-party services (Sentry, TrackJS)
   - Session replays include user interactions (text masked, but DOM structure visible)
   - Mitigation: GDPR-compliant, automatic PII masking, user consent in privacy policy

4. **Performance Overhead**:
   - Sentry SDK: ~30KB gzipped
   - TrackJS SDK: ~15KB gzipped
   - Performance tracing adds <1ms per request
   - Mitigation: Lazy loading, 10% sampling for performance traces

## Alternatives Considered

### Alternative 1: Vercel Logs Only
**Pros**: Free, built-in, no additional setup
**Cons**: No session replay, limited retention (7 days), basic filtering, server-side only
**Rejected**: Insufficient for production debugging. No client-side error tracking.

### Alternative 2: LogRocket
**Pros**: Excellent session replay, integrated analytics
**Cons**: Expensive ($99-$499/month), overkill for error tracking, heavy client-side bundle
**Rejected**: Cost too high. Session replay focus without strong error tracking.

### Alternative 3: Datadog
**Pros**: All-in-one observability (logs, metrics, traces, errors)
**Cons**: Very expensive ($31/host/month), complex setup, enterprise-focused
**Rejected**: Overkill for our scale. Poor fit for serverless (Vercel) architecture.

### Alternative 4: Rollbar
**Pros**: Affordable, good error tracking, Slack integration
**Cons**: No session replay, weaker performance monitoring than Sentry
**Rejected**: Session replay critical for debugging complex UI issues.

### Alternative 5: Custom Error Tracking (Console + Database)
**Pros**: Full control, no vendor lock-in, no cost
**Cons**: 60-80 hours development, no session replay, no source maps, no performance monitoring
**Rejected**: Not worth the time investment. Sentry's free tier covers our needs.

## Implementation Notes

**Sentry Configuration**:
```typescript
// sentry.client.config.ts
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,  // 10% performance tracing
  replaysSessionSampleRate: 0.0,  // No general sessions
  replaysOnErrorSampleRate: 1.0,  // All error sessions
  integrations: [
    new Sentry.Replay({
      maskAllText: true,  // Mask all text for PII protection
      blockAllMedia: true,  // Block images/videos
    }),
  ],
  beforeSend(event, hint) {
    // Add Clerk user context
    const user = useUser();
    if (user?.user) {
      event.user = {
        id: user.user.id,
        email: user.user.primaryEmailAddress?.emailAddress,
        org_id: user.organization?.id,
      };
    }
    return event;
  },
});
```

**TrackJS Configuration**:
```typescript
// lib/trackjs.ts
TrackJS.install({
  token: process.env.NEXT_PUBLIC_TRACKJS_TOKEN!,
  application: 'benchbot-frontend',
  userId: user?.id,
  metadata: {
    orgId: organization?.id,
    role: userRole,
  },
});
```

**Observability Self-Test**:
```bash
curl https://your-domain.vercel.app/api/observability/self-test?send=1 \
  -H "x-observability-token: $OBSERVABILITY_SELF_TEST_TOKEN"
```

## Monitoring Strategy

**Error Alerts**:
- Slack notifications for new error types
- Email digest of daily error summary
- Threshold alerts (>50 errors/hour)

**Performance Monitoring**:
- Track P95 response times for key endpoints
- Alert on slow database queries (>1s)
- Monitor Core Web Vitals (LCP, FID, CLS)

**Session Replay Review**:
- Weekly review of top 10 errors with replays
- Identify UX issues causing user errors
- Share replays with frontend team for improvements

## References

- Sentry Documentation: https://docs.sentry.io/platforms/javascript/guides/nextjs/
- TrackJS Documentation: https://docs.trackjs.com/
- Implementation: `/frontend/sentry.client.config.ts`, `/frontend/sentry.server.config.ts`
- TrackJS Integration: `/frontend/lib/trackjs.ts`
- Self-Test Endpoint: `/frontend/pages/api/observability/self-test.ts`
- Custom Error Page: `/frontend/pages/_error.tsx`

---

**Last Reviewed**: October 21, 2025
