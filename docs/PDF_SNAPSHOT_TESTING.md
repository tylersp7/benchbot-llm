# PDF Snapshot Testing Guide

Complete guide for PDF snapshot testing in BenchBot, ensuring PDF layout consistency and preventing regressions.

## Table of Contents

1. [Overview](#overview)
2. [How It Works](#how-it-works)
3. [Running Tests](#running-tests)
4. [Writing New Tests](#writing-new-tests)
5. [Updating Snapshots](#updating-snapshots)
6. [Troubleshooting](#troubleshooting)
7. [CI/CD Integration](#cicd-integration)

---

## Overview

### What is PDF Snapshot Testing?

PDF snapshot testing is a regression testing technique that:
- Captures PDF output as "golden snapshots"
- Compares new PDF output against baselines byte-by-byte
- Detects unintended layout changes automatically
- Prevents production PDF bugs

### Why Is It Important?

PDF generation involves complex layouts, fonts, and formatting. Small code changes can cause:
- Layout drift (text repositioning)
- Font rendering differences
- Page break shifts
- Content truncation
- Formatting inconsistencies

Snapshot testing catches these issues before they reach production.

---

## How It Works

### Architecture

```
┌──────────────────────┐
│  Generate PDF        │
│  (jsPDF/API route)   │
└─────────┬────────────┘
          │
          ▼
┌──────────────────────┐
│  Normalize PDF       │
│  - Strip metadata    │
│  - Remove timestamps │
│  - Set epoch dates   │
└─────────┬────────────┘
          │
          ▼
┌──────────────────────┐
│  Compare Bytes       │
│  Against Baseline    │
└─────────┬────────────┘
          │
     ┌────┴────┐
     │         │
     ▼         ▼
   PASS      FAIL
             (save .failed.pdf)
```

### Normalization Process

PDFs contain non-deterministic metadata that must be removed for reliable comparison:

**Stripped Metadata**:
- Creation date/time
- Modification date/time
- Producer (library version)
- Document ID (random UUID)
- Title, Author, Subject, Keywords

**Deterministic Values**:
- Creation date → Unix epoch (1970-01-01)
- Modification date → Unix epoch
- Producer/Creator → Empty string
- Object streams → Disabled for stable ordering

### Byte-Level Comparison

After normalization, PDFs are compared byte-by-byte:
- ✅ **Identical** → Test passes
- ❌ **Different** → Test fails, saves `.failed.pdf` for inspection

---

## Running Tests

### Run All PDF Snapshot Tests

```bash
npm test -- pdf-snapshot
```

### Run Specific Test Suite

```bash
# Integration tests (API routes)
npm test -- __tests__/integration/pdf-snapshot.test.ts

# Unit tests (jsPDF components)
npm test -- __tests__/integration/pdf.snapshot.test.ts
```

### Run With Verbose Output

```bash
npm test -- pdf-snapshot --verbose
```

### Watch Mode (Development)

```bash
npm test -- pdf-snapshot --watch
```

---

## Writing New Tests

### Basic Snapshot Test

```typescript
import { expectPdfToMatchSnapshot, getPdfPageCount } from '@/test/utils/pdfSnapshot';
import { generateTestPDF } from '@/test/utils/generateTestPDF';
import type { ClientReportV2 } from '@/lib/report-dto';

describe('My PDF Feature', () => {
  let pdfBuffer: Buffer;

  beforeAll(async () => {
    // Prepare test data
    const report: ClientReportV2 = {
      client_name: 'Test Client',
      period_label: 'Q1 2025',
      period_dates: {
        current: '2025-03-31',
        previous: '2024-12-31',
      },
      high_level: [],
      methodology: [],
      confidence: {},
    };

    // Generate PDF
    pdfBuffer = await generateTestPDF(report);
  });

  it('matches golden snapshot for layout', async () => {
    await expectPdfToMatchSnapshot(pdfBuffer, 'my-feature');
  });

  it('has expected page count', async () => {
    const pageCount = await getPdfPageCount(pdfBuffer);
    expect(pageCount).toBe(2);
  });
});
```

### Alternative API (Custom Fixtures Directory)

```typescript
import { assertPdfSnapshot } from '@/test/utils/pdfSnapshot';

it('matches snapshot with custom location', async () => {
  const pdfBuffer = await generateMyPDF();

  await assertPdfSnapshot(pdfBuffer, 'custom-report', {
    fixturesDir: path.join(__dirname, 'fixtures', 'pdf'),
    update: false, // Override env var
  });
});
```

### Testing Different Scenarios

```typescript
describe('PDF Variations', () => {
  // Test with minimal data (edge case)
  it('handles empty KPIs', async () => {
    const report = buildMinimalReport();
    const pdf = await generateTestPDF(report);
    await expectPdfToMatchSnapshot(pdf, 'minimal-kpis');
  });

  // Test with maximum data (stress test)
  it('handles full report', async () => {
    const report = buildFullReport();
    const pdf = await generateTestPDF(report);
    await expectPdfToMatchSnapshot(pdf, 'full-report');
  });

  // Test with specific data (seed-based)
  it('reproduces deterministic layout (seed 12345)', async () => {
    const report = buildSampleReport(12345);
    const pdf = await generateTestPDF(report);
    await expectPdfToMatchSnapshot(pdf, 'seed-12345');
  });
});
```

---

## Updating Snapshots

### When to Update Snapshots

Update snapshots when you **intentionally** change PDF layout:
- ✅ Adding new sections
- ✅ Improving formatting
- ✅ Fixing layout bugs
- ✅ Updating fonts/styles
- ❌ Do NOT update to "make tests pass" without verification

### Update All Snapshots

```bash
UPDATE_SNAPSHOTS=true npm test -- pdf-snapshot
```

### Update Specific Snapshot

```bash
# Update only integration tests
UPDATE_SNAPSHOTS=true npm test -- __tests__/integration/pdf-snapshot.test.ts

# Update specific test file
UPDATE_PDF_SNAPSHOT=true npm test -- __tests__/integration/pdf.snapshot.test.ts
```

### Manual Snapshot Update Process

1. **Make code changes** that affect PDF layout
2. **Run tests** to generate `.failed.pdf` files
3. **Inspect `.failed.pdf`** files manually:
   ```bash
   open test/__fixtures__/pdf-snapshots/*.failed.pdf
   ```
4. **Verify changes are correct** (not unintended regressions)
5. **Update snapshots**:
   ```bash
   UPDATE_SNAPSHOTS=true npm test -- pdf-snapshot
   ```
6. **Commit new snapshots** to version control
7. **Document changes** in commit message

### Snapshot Update Checklist

- [ ] Code change is intentional (not accidental)
- [ ] `.failed.pdf` files reviewed manually
- [ ] Layout changes match expectations
- [ ] No content truncation or misalignment
- [ ] Page breaks are correct
- [ ] Fonts render properly
- [ ] All tests pass with new snapshots
- [ ] New snapshots committed to Git

---

## Troubleshooting

### Test Fails With Byte Mismatch

**Symptom**: Test fails with "PDF snapshot mismatch"

**Diagnosis**:
1. Check for `.failed.pdf` file in `test/__fixtures__/pdf-snapshots/`
2. Open both `.failed.pdf` and `.pdf` (golden snapshot)
3. Compare visually side-by-side

**Solutions**:
- **If layout is correct**: Update snapshot (see "Updating Snapshots")
- **If layout is wrong**: Fix code bug causing unintended change
- **If non-deterministic**: Check for dynamic data (dates, random values)

### Snapshot Doesn't Exist

**Symptom**: Error "PDF snapshot X.pdf does not exist. Created new snapshot."

**Cause**: First time running test, or snapshot was deleted

**Solution**:
1. Test automatically creates baseline snapshot
2. Review generated PDF manually
3. Commit snapshot if layout is correct

### Non-Deterministic PDFs

**Symptom**: Tests fail intermittently with byte mismatches

**Causes**:
- Dynamic timestamps in PDF content
- Random values (use fixed seeds)
- Variable data from external sources

**Solutions**:
```typescript
// ❌ Non-deterministic
const report = {
  period_label: new Date().toISOString(), // Changes every run
};

// ✅ Deterministic
const report = {
  period_label: '2025-01-01', // Fixed date
};

// ✅ Use fixed seed for randomness
const report = buildSampleReport(12345); // Reproducible
```

### Font Rendering Differences

**Symptom**: PDFs differ between environments (local vs CI)

**Causes**:
- Different font installations
- Font fallback differences
- OS-specific rendering

**Solutions**:
- Use embedded fonts (jsPDF includes standard fonts)
- Avoid system-dependent fonts
- Test in CI environment before committing

### Page Count Mismatch

**Symptom**: PDF has unexpected number of pages

**Causes**:
- Content overflow
- Page break logic changed
- Font size differences

**Solutions**:
```typescript
it('has stable page count', async () => {
  const pageCount = await getPdfPageCount(pdfBuffer);

  // Use range instead of exact match if acceptable
  expect(pageCount).toBeGreaterThanOrEqual(2);
  expect(pageCount).toBeLessThanOrEqual(4);
});
```

---

## CI/CD Integration

### GitHub Actions

```yaml
name: PDF Regression Tests

on: [push, pull_request]

jobs:
  pdf-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install dependencies
        run: npm ci

      - name: Run PDF snapshot tests
        run: npm test -- pdf-snapshot --ci

      - name: Upload failed PDFs (if any)
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: failed-pdf-snapshots
          path: test/__fixtures__/pdf-snapshots/*.failed.pdf
```

### Pre-Commit Hook

```bash
#!/bin/bash
# .git/hooks/pre-commit

echo "Running PDF snapshot tests..."
npm test -- pdf-snapshot

if [ $? -ne 0 ]; then
  echo "❌ PDF snapshot tests failed!"
  echo "Run: UPDATE_SNAPSHOTS=true npm test -- pdf-snapshot"
  exit 1
fi

echo "✅ PDF snapshot tests passed"
```

### Pull Request Checks

```yaml
# .github/workflows/pr-checks.yml
- name: PDF regression check
  run: |
    npm test -- pdf-snapshot
    if [ -f test/__fixtures__/pdf-snapshots/*.failed.pdf ]; then
      echo "::error::PDF snapshots differ from baseline"
      exit 1
    fi
```

---

## API Reference

### `expectPdfToMatchSnapshot(pdfBuffer, snapshotName)`

Jest-style snapshot matcher for PDFs.

**Parameters**:
- `pdfBuffer: Buffer` - Raw PDF buffer to test
- `snapshotName: string` - Snapshot name (without `.pdf` extension)

**Environment Variables**:
- `UPDATE_SNAPSHOTS=true` - Update snapshot instead of comparing

**Throws**: Error if PDF doesn't match and not in update mode

**Example**:
```typescript
await expectPdfToMatchSnapshot(pdfBuffer, 'full-report');
```

### `assertPdfSnapshot(pdfBuffer, snapshotName, options)`

Flexible snapshot assertion with options.

**Parameters**:
- `pdfBuffer: Buffer` - Raw PDF buffer
- `snapshotName: string` - Snapshot name
- `options.fixturesDir?: string` - Custom fixtures directory
- `options.update?: boolean` - Force update snapshot

**Example**:
```typescript
await assertPdfSnapshot(pdfBuffer, 'report', {
  fixturesDir: path.join(__dirname, 'fixtures'),
  update: false,
});
```

### `normalizePdf(pdfBuffer)`

Strip non-deterministic metadata from PDF.

**Returns**: `Promise<Buffer>` - Normalized PDF buffer

**Example**:
```typescript
const normalized = await normalizePdf(rawPdfBuffer);
```

### `comparePdfs(buffer1, buffer2)`

Compare two PDFs byte-by-byte.

**Returns**: `boolean` - True if identical

**Example**:
```typescript
const match = comparePdfs(pdf1, pdf2);
```

### `getPdfPageCount(pdfBuffer)`

Get number of pages in PDF.

**Returns**: `Promise<number>` - Page count

**Example**:
```typescript
const pages = await getPdfPageCount(pdfBuffer);
expect(pages).toBe(3);
```

---

## Best Practices

### 1. Use Deterministic Test Data

```typescript
// ✅ Good: Fixed values
const report = {
  client_name: 'Test Client',
  period_label: 'Q1 2025',
  period_dates: {
    current: '2025-03-31',
    previous: '2024-12-31',
  },
};

// ❌ Bad: Dynamic values
const report = {
  client_name: `Client ${Math.random()}`,
  period_label: new Date().toISOString(),
};
```

### 2. Test Edge Cases

```typescript
describe('PDF Edge Cases', () => {
  it('handles empty data', async () => { /* ... */ });
  it('handles maximum data', async () => { /* ... */ });
  it('handles special characters', async () => { /* ... */ });
  it('handles multi-page content', async () => { /* ... */ });
});
```

### 3. Name Snapshots Descriptively

```typescript
// ✅ Good names
await expectPdfToMatchSnapshot(pdf, 'full-report-with-forecasting');
await expectPdfToMatchSnapshot(pdf, 'minimal-kpis-only');
await expectPdfToMatchSnapshot(pdf, 'multi-page-detailed');

// ❌ Bad names
await expectPdfToMatchSnapshot(pdf, 'test1');
await expectPdfToMatchSnapshot(pdf, 'report');
```

### 4. Combine With Other Assertions

```typescript
it('generates valid PDF report', async () => {
  const pdf = await generateTestPDF(report);

  // Snapshot test
  await expectPdfToMatchSnapshot(pdf, 'full-report');

  // Additional validations
  expect(await getPdfPageCount(pdf)).toBe(3);
  expect(pdf.length).toBeGreaterThan(1000); // Non-empty
  expect(pdf.slice(0, 4).toString()).toBe('%PDF'); // Valid PDF header
});
```

### 5. Document Snapshot Updates

```bash
git commit -m "Update PDF snapshots after font size increase

- Increased base font size from 10pt to 11pt for readability
- Updated 4 snapshots: full-report, minimal-kpis, seed-12345, seed-67890
- Verified all layouts render correctly
- No content truncation or misalignment

Snapshots updated with: UPDATE_SNAPSHOTS=true npm test -- pdf-snapshot"
```

---

## Future Enhancements

### Perceptual Diff (Visual Comparison)

Current implementation uses byte-level comparison. Future enhancement:
- Render PDFs to PNG images
- Use image diff tools (pixelmatch, looks-same)
- Highlight visual differences
- Allow tolerance thresholds

### Text Content Validation

```typescript
// Future API
const text = await extractPdfText(pdfBuffer);
expect(text).toContain('Total Spend: $50,000');
```

### Parallel Test Execution

```typescript
// Run multiple PDF tests concurrently
await Promise.all([
  expectPdfToMatchSnapshot(pdf1, 'report-1'),
  expectPdfToMatchSnapshot(pdf2, 'report-2'),
  expectPdfToMatchSnapshot(pdf3, 'report-3'),
]);
```

---

## Summary

PDF snapshot testing in BenchBot:
- ✅ **Automated** - Catches layout regressions automatically
- ✅ **Deterministic** - Reproducible results with normalization
- ✅ **Fast** - Byte-level comparison (<100ms per PDF)
- ✅ **Flexible** - Multiple APIs for different use cases
- ✅ **CI-Friendly** - Easy integration with GitHub Actions

**Key Takeaway**: Always run PDF snapshot tests before committing layout changes, and manually verify `.failed.pdf` files before updating snapshots.
