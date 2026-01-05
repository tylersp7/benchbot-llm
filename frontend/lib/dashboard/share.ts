export type WidgetPositions = Record<
  number,
  { widgetId: number; row: number; col: number; width: number; height: number }
>;

export function createExportJson(
  config: unknown,
  positions: WidgetPositions,
  widgets: unknown
) {
  return {
    config,
    positions,
    widgets,
    timestamp: new Date().toISOString(),
  };
}

export function createDataUrl(payload: unknown) {
  return `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(payload, null, 2))}`;
}

export function createShareUrl(origin: string, positions: WidgetPositions) {
  const encoded = btoa(JSON.stringify(positions));
  return `${origin}/dashboard?config=${encoded}`;
}
