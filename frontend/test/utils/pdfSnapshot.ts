/**
 * PDF Snapshot Testing Utilities
 *
 * REASONING:
 * PDF regression testing requires deterministic comparison.
 * This utility strips non-deterministic metadata and provides snapshot-style testing.
 *
 * DESIGN DECISIONS:
 * - Uses pdf-lib for PDF manipulation (industry standard)
 * - Strips metadata: creation dates, modification dates, producer, creator
 * - Byte-level comparison after normalization
 * - Jest-compatible API (expectPdfToMatchSnapshot)
 * - Supports UPDATE_SNAPSHOTS=true environment variable
 *
 * USAGE:
 * ```typescript
 * import { expectPdfToMatchSnapshot } from '@/test/utils/pdfSnapshot';
 *
 * test('PDF layout regression', async () => {
 *   const pdfBuffer = await generatePDF(reportData);
 *   await expectPdfToMatchSnapshot(pdfBuffer, 'full-report');
 * });
 * ```
 */

import { PDFDocument } from "pdf-lib";
import * as fs from "fs/promises";
import * as path from "path";

/**
 * Directory for storing golden PDF snapshots
 */
const SNAPSHOT_DIR = path.join(
  __dirname,
  "..",
  "__fixtures__",
  "pdf-snapshots"
);

/**
 * Normalize PDF by stripping non-deterministic metadata
 *
 * REASONING:
 * PDFs contain metadata that varies between runs:
 * - Creation date/time
 * - Modification date/time
 * - Producer (library version)
 * - Document ID (random UUID)
 *
 * These must be removed or normalized for deterministic comparison.
 *
 * @param pdfBuffer - Raw PDF buffer
 * @returns Normalized PDF buffer
 */
export async function normalizePdf(pdfBuffer: Buffer): Promise<Buffer> {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);

    // Strip metadata that varies between runs
    pdfDoc.setTitle("");
    pdfDoc.setAuthor("");
    pdfDoc.setSubject("");
    pdfDoc.setKeywords([]);
    pdfDoc.setProducer("");
    pdfDoc.setCreator("");

    // Set deterministic dates (epoch 0)
    const epochDate = new Date(0);
    pdfDoc.setCreationDate(epochDate);
    pdfDoc.setModificationDate(epochDate);

    // Serialize back to buffer
    const normalizedBytes = await pdfDoc.save({
      useObjectStreams: false, // Deterministic object ordering
      addDefaultPage: false,
    });

    // Remove document ID from PDF (not accessible via pdf-lib API)
    // The ID field looks like: /ID [ <HEX> <HEX> ]
    const pdfText = Buffer.from(normalizedBytes).toString("binary");
    const cleanedText = pdfText.replace(
      /\/ID\s*\[\s*<[0-9A-F]+>\s*<[0-9A-F]+>\s*\]/gi,
      ""
    );

    return Buffer.from(cleanedText, "binary");
  } catch (error) {
    throw new Error(
      `PDF normalization failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Compare two PDFs byte-by-byte
 *
 * @param buffer1 - First PDF buffer (normalized)
 * @param buffer2 - Second PDF buffer (normalized)
 * @returns True if PDFs are identical, false otherwise
 */
export function comparePdfs(buffer1: Buffer, buffer2: Buffer): boolean {
  if (buffer1.length !== buffer2.length) {
    return false;
  }

  return buffer1.equals(buffer2);
}

/**
 * Save PDF snapshot to fixtures directory
 *
 * @param pdfBuffer - Normalized PDF buffer
 * @param snapshotName - Name of snapshot (without .pdf extension)
 */
export async function savePdfSnapshot(
  pdfBuffer: Buffer,
  snapshotName: string
): Promise<void> {
  try {
    // Ensure snapshot directory exists
    await fs.mkdir(SNAPSHOT_DIR, { recursive: true });

    const snapshotPath = path.join(SNAPSHOT_DIR, `${snapshotName}.pdf`);
    await fs.writeFile(snapshotPath, pdfBuffer);
  } catch (error) {
    throw new Error(
      `Failed to save PDF snapshot: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Load PDF snapshot from fixtures directory
 *
 * @param snapshotName - Name of snapshot (without .pdf extension)
 * @returns PDF buffer or null if snapshot doesn't exist
 */
export async function loadPdfSnapshot(
  snapshotName: string
): Promise<Buffer | null> {
  try {
    const snapshotPath = path.join(SNAPSHOT_DIR, `${snapshotName}.pdf`);
    const buffer = await fs.readFile(snapshotPath);
    return buffer;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null; // Snapshot doesn't exist
    }
    throw error;
  }
}

/**
 * Jest-style PDF snapshot matcher
 *
 * REASONING:
 * Provides familiar Jest snapshot API for PDFs.
 * Supports UPDATE_SNAPSHOTS=true environment variable for regenerating snapshots.
 *
 * USAGE:
 * ```typescript
 * await expectPdfToMatchSnapshot(pdfBuffer, 'full-report');
 * ```
 *
 * To update snapshots:
 * ```bash
 * UPDATE_SNAPSHOTS=true npm test
 * ```
 *
 * @param pdfBuffer - Raw PDF buffer to test
 * @param snapshotName - Name of snapshot (without .pdf extension)
 * @throws Error if PDF doesn't match snapshot and not in update mode
 */
export async function expectPdfToMatchSnapshot(
  pdfBuffer: Buffer,
  snapshotName: string
): Promise<void> {
  const UPDATE_SNAPSHOTS = process.env.UPDATE_SNAPSHOTS === "true";

  // Normalize PDF for deterministic comparison
  const normalizedPdf = await normalizePdf(pdfBuffer);

  if (UPDATE_SNAPSHOTS) {
    // Update mode: Save as new golden snapshot
    await savePdfSnapshot(normalizedPdf, snapshotName);
    console.log(`✓ Updated PDF snapshot: ${snapshotName}.pdf`);
    return;
  }

  // Test mode: Compare with existing snapshot
  const existingSnapshot = await loadPdfSnapshot(snapshotName);

  if (!existingSnapshot) {
    // Snapshot doesn't exist - create it
    await savePdfSnapshot(normalizedPdf, snapshotName);
    throw new Error(
      `PDF snapshot ${snapshotName}.pdf does not exist. ` +
        `Created new snapshot. Please verify and commit it.`
    );
  }

  // Compare PDFs
  const match = comparePdfs(normalizedPdf, existingSnapshot);

  if (!match) {
    // Save failed PDF for manual inspection
    const failedPath = path.join(SNAPSHOT_DIR, `${snapshotName}.failed.pdf`);
    await fs.writeFile(failedPath, normalizedPdf);

    throw new Error(
      `PDF snapshot mismatch for ${snapshotName}.pdf\n` +
        `Expected: ${SNAPSHOT_DIR}/${snapshotName}.pdf (${existingSnapshot.length} bytes)\n` +
        `Received: ${SNAPSHOT_DIR}/${snapshotName}.failed.pdf (${normalizedPdf.length} bytes)\n` +
        `\n` +
        `To update snapshot, run: UPDATE_SNAPSHOTS=true npm test`
    );
  }
}

/**
 * Get page count from PDF buffer
 *
 * @param pdfBuffer - PDF buffer
 * @returns Number of pages
 */
export async function getPdfPageCount(pdfBuffer: Buffer): Promise<number> {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    return pdfDoc.getPageCount();
  } catch (error) {
    throw new Error(
      `Failed to get PDF page count: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Extract text content from PDF (for content validation)
 *
 * NOTE: pdf-lib doesn't support text extraction.
 * This is a placeholder for future implementation with pdf-parse or similar.
 *
 * @param pdfBuffer - PDF buffer
 * @returns Extracted text content
 */
export async function extractPdfText(_pdfBuffer: Buffer): Promise<string> {
  // TODO: Implement with pdf-parse library if text content validation is needed
  throw new Error(
    "PDF text extraction not yet implemented. Use pdf-parse library if needed."
  );
}

/**
 * Render PDF to PNG for perceptual diff (future enhancement)
 *
 * NOTE: Requires pdf-to-img or similar library.
 * Byte-level comparison (current implementation) is sufficient for layout regression.
 *
 * @param pdfBuffer - PDF buffer
 * @param page - Page number (1-indexed)
 * @returns PNG buffer
 */
export async function renderToPng(
  _pdfBuffer: Buffer,
  _page: number = 1
): Promise<Buffer> {
  // TODO: Implement with pdf-to-img or canvas-based rendering if perceptual diff is needed
  throw new Error(
    "PDF to PNG rendering not yet implemented. Byte-level comparison is currently used."
  );
}

/**
 * Alternative API for assertPdfSnapshot with options
 *
 * REASONING:
 * Provides flexible API for PDF snapshot testing with custom fixtures directory.
 * Compatible with different test organizational structures.
 *
 * @param pdfBuffer - Raw PDF buffer to test
 * @param snapshotName - Name of snapshot (without .pdf extension)
 * @param options - Configuration options
 * @param options.fixturesDir - Custom fixtures directory (default: test/__fixtures__/pdf-snapshots)
 * @param options.update - Force update snapshot (overrides UPDATE_SNAPSHOTS env var)
 * @throws Error if PDF doesn't match snapshot and not in update mode
 */
export async function assertPdfSnapshot(
  pdfBuffer: Buffer,
  snapshotName: string,
  options: {
    fixturesDir?: string;
    update?: boolean;
  } = {}
): Promise<void> {
  const updateFromEnv =
    process.env.UPDATE_PDF_SNAPSHOT === "true" ||
    process.env.UPDATE_SNAPSHOTS === "true";
  const UPDATE_MODE = options.update ?? updateFromEnv;
  const fixturesDir = options.fixturesDir ?? SNAPSHOT_DIR;

  // Normalize PDF for deterministic comparison
  const normalizedPdf = await normalizePdf(pdfBuffer);

  if (UPDATE_MODE) {
    // Update mode: Save as new golden snapshot
    await fs.mkdir(fixturesDir, { recursive: true });
    const snapshotPath = path.join(fixturesDir, `${snapshotName}.pdf`);
    await fs.writeFile(snapshotPath, normalizedPdf);
    console.log(`✓ Updated PDF snapshot: ${snapshotName}.pdf`);
    return;
  }

  // Test mode: Compare with existing snapshot
  const snapshotPath = path.join(fixturesDir, `${snapshotName}.pdf`);
  let existingSnapshot: Buffer | null = null;

  try {
    existingSnapshot = await fs.readFile(snapshotPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      // Snapshot doesn't exist - create it
      await fs.mkdir(fixturesDir, { recursive: true });
      await fs.writeFile(snapshotPath, normalizedPdf);
      throw new Error(
        `PDF snapshot ${snapshotName}.pdf does not exist. ` +
          `Created new snapshot at ${snapshotPath}. Please verify and commit it.`
      );
    }
    throw error;
  }

  // Compare PDFs
  const match = comparePdfs(normalizedPdf, existingSnapshot);

  if (!match) {
    // Save failed PDF for manual inspection
    const failedPath = path.join(fixturesDir, `${snapshotName}.failed.pdf`);
    await fs.writeFile(failedPath, normalizedPdf);

    throw new Error(
      `PDF snapshot mismatch for ${snapshotName}.pdf\n` +
        `Expected: ${snapshotPath} (${existingSnapshot.length} bytes)\n` +
        `Received: ${failedPath} (${normalizedPdf.length} bytes)\n` +
        `\n` +
        `To update snapshot, run: UPDATE_PDF_SNAPSHOT=true npm test`
    );
  }
}
