import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

import { withPgClient } from "../../../lib/server/db";
import { linkRunsToReport } from "../../../lib/external/signals-db";

const mockQuery = jest.fn();

beforeEach(() => {
  (withPgClient as jest.Mock).mockImplementation(async (cb: any) =>
    cb({ query: mockQuery })
  );
});

afterEach(() => {
  jest.resetAllMocks();
});

describe("linkRunsToReport", () => {
  it("inserts run ids via UNNEST", async () => {
    mockQuery.mockResolvedValue({ rows: [] });

    await linkRunsToReport("rep_1", ["run_a", "run_b"]);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM UNNEST"),
      ["rep_1", ["run_a", "run_b"]]
    );
  });

  it("skips when there are no run ids", async () => {
    await linkRunsToReport("rep_2", []);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
