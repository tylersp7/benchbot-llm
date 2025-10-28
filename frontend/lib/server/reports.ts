interface SaveReportSnapshotArgs {
  orgId: string;
  userId?: string;
  clientSlug: string;
  periodStart: string | null;
  periodEnd: string | null;
  dto: unknown;
}

interface SaveReportSnapshotResult {
  id: string;
  createdAt: Date;
}

/**
 * Temporary snapshot persistence stub.
 *
 * NOTE: The production implementation should persist snapshots to the
 * database. Until that wiring exists in the TypeScript port we return a
 * synthetic identifier so downstream flows (and tests) can proceed.
 */
export async function saveReportSnapshot(
  _args: SaveReportSnapshotArgs
): Promise<SaveReportSnapshotResult> {
  return {
    id: `snapshot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date(),
  };
}
