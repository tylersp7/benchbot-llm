import { createHash } from "crypto";
import { writeFileSync, mkdirSync, readFileSync } from "fs";
import path from "path";

const LATIN1 = "latin1";
const METADATA_PATTERNS: RegExp[] = [
  /\/(CreationDate|ModDate)\s*\([^)]*\)/g,
  /\/Producer\s*\([^)]*\)/g,
  /\/Author\s*\([^)]*\)/g,
  /\/Creator\s*\([^)]*\)/g,
  /\/ID\s*\[<[^>]+>\s*<[^>]+>\]/g,
  /D:\d{14}Z/g,
];

const WHITESPACE_PATTERN = /\r\n/g;

/**
 * Normalize a PDF buffer so metadata and timestamps do not affect comparisons.
 * The returned buffer is intended for hashing/diffing, not for further PDF processing.
 */
export function normalizePdf(buffer: Buffer): Buffer {
  let content = buffer.toString(LATIN1);
  for (const pattern of METADATA_PATTERNS) {
    content = content.replace(pattern, "");
  }

  content = content.replace(WHITESPACE_PATTERN, "\n");

  return Buffer.from(content, LATIN1);
}

export function pdfSnapshotHash(buffer: Buffer): string {
  const normalized = normalizePdf(buffer);
  return createHash("sha256").update(normalized).digest("hex");
}

export type SnapshotOptions = {
  fixturesDir?: string;
  update?: boolean;
};

/**
 * Compare a PDF buffer against a stored snapshot. If `options.update` is true,
 * the normalized snapshot will be written alongside the raw artifact.
 */
export function assertPdfSnapshot(
  pdfBuffer: Buffer,
  snapshotName: string,
  options: SnapshotOptions = {}
) {
  const fixturesDir = options.fixturesDir ?? path.join(process.cwd(), "__tests__", "fixtures", "pdf");
  const pdfPath = path.join(fixturesDir, `${snapshotName}.pdf`);
  const hashPath = path.join(fixturesDir, `${snapshotName}.hash`);

  const normalizedBuffer = normalizePdf(pdfBuffer);
  const hash = createHash("sha256").update(normalizedBuffer).digest("hex");

  if (options.update) {
    mkdirSync(fixturesDir, { recursive: true });
    writeFileSync(pdfPath, pdfBuffer);
    writeFileSync(hashPath, `${hash}\n`);
    return;
  }

  const expectedHash = readSnapshotHash(hashPath, snapshotName);
  if (hash !== expectedHash) {
    writeFailureArtifacts(snapshotName, {
      fixturesDir,
      pdfBuffer,
      normalizedBuffer,
      expectedHash,
      receivedHash: hash,
    });
    expect(hash).toBe(expectedHash);
  }
}

function readSnapshotHash(hashPath: string, snapshotName: string): string {
  try {
    const raw = readFileSync(hashPath, "utf-8").trim();
    if (!raw) {
      throw new Error(`Snapshot hash file ${hashPath} is empty.`);
    }
    return raw;
  } catch (error) {
    throw new Error(
      `Missing PDF snapshot for "${snapshotName}". Run with UPDATE_PDF_SNAPSHOT=1 to create baseline.\n${hashPath}\n${String(
      error
    )}`
    );
  }
}

function writeFailureArtifacts(
  snapshotName: string,
  context: {
    fixturesDir: string;
    pdfBuffer: Buffer;
    normalizedBuffer: Buffer;
    expectedHash: string;
    receivedHash: string;
  }
) {
  const outputDir = path.join(process.cwd(), "test-results", "pdf-diffs");
  mkdirSync(outputDir, { recursive: true });

  const actualPath = path.join(outputDir, `${snapshotName}.actual.pdf`);
  const normalizedPath = path.join(outputDir, `${snapshotName}.actual.normalized.txt`);
  const metaPath = path.join(outputDir, `${snapshotName}.meta.json`);

  writeFileSync(actualPath, context.pdfBuffer);
  writeFileSync(normalizedPath, context.normalizedBuffer.toString("utf8"));
  writeFileSync(
    metaPath,
    JSON.stringify(
      {
        expectedHash: context.expectedHash,
        receivedHash: context.receivedHash,
        fixturesDir: context.fixturesDir,
      },
      null,
      2
    )
  );
}
