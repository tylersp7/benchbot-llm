---
name: Test Failure Report
about: Report a failed test in CI/CD or production
title: "🧪 Test Failure: [TEST_NAME]"
labels: ["bug", "tests", "urgent"]
assignees: []
---

## Test Failure Summary

**Test Suite:** <!-- Unit/Integration/E2E/Production -->
**Test Name:** <!-- Specific test that failed -->
**Environment:** <!-- Development/CI/Production -->
**Workflow Run:** <!-- Link to GitHub Actions run -->

## Failure Details

### Error Message
```
<!-- Paste the error message here -->
```

### Stack Trace
```
<!-- Paste the stack trace here -->
```

### Expected Behavior
<!-- What should have happened -->

### Actual Behavior
<!-- What actually happened -->

## Environment Information

- **Node.js Version:** <!-- e.g., 18.x -->
- **Test Runner:** <!-- Jest -->
- **Browser (if applicable):** <!-- N/A for API tests -->
- **Environment Variables:** <!-- Any relevant env vars (no secrets!) -->

## Reproduction Steps

1. <!-- Step 1 -->
2. <!-- Step 2 -->
3. <!-- Step 3 -->

## Test Logs

### Console Output
```
<!-- Paste relevant console output -->
```

### Coverage Report (if relevant)
<!-- Any coverage-related information -->

## Possible Causes

- [ ] External service unavailable (OpenAI, Resend, etc.)
- [ ] Environment variable missing/incorrect
- [ ] Network connectivity issue
- [ ] Rate limiting
- [ ] Test data out of date
- [ ] Code change broke existing functionality
- [ ] Flaky test (timing/race condition)
- [ ] Infrastructure issue
- [ ] Other: ________________

## Impact Assessment

- [ ] **Critical**: Blocks production deployment
- [ ] **High**: Affects core functionality testing
- [ ] **Medium**: Affects secondary feature testing
- [ ] **Low**: Affects edge case or minor feature testing

## Attempted Solutions

<!-- What have you tried to fix this? -->
- [ ] Reran the test
- [ ] Checked environment variables
- [ ] Verified external service status
- [ ] Updated test data
- [ ] Other: ________________

## Additional Context

<!-- Any other relevant information, screenshots, or logs -->

---

## For Maintainers

### Quick Debugging Checklist

- [ ] Check if this is a known flaky test
- [ ] Verify external service status
- [ ] Check recent code changes that might affect this test
- [ ] Review environment variable changes
- [ ] Check if test data needs updating

### Production Test Failures

If this is a production test failure:

- [ ] **URGENT**: Verify if production is actually broken
- [ ] Check production deployment logs
- [ ] Verify external service integrations
- [ ] Consider rolling back recent changes
- [ ] Update incident tracking (if needed)

### Resolution

Once fixed:
- [ ] Document the root cause
- [ ] Update test to prevent regression
- [ ] Update documentation if needed
- [ ] Close related issues