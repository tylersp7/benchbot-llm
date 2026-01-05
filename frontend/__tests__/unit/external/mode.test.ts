import {
  resolveExternalMode,
  enabledCheapSources,
} from "../../../lib/external/mode";

const originalEnv = { ...process.env };

const resetEnv = () => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, originalEnv);
};

describe("external mode helpers", () => {
  beforeEach(() => {
    resetEnv();
  });

  afterAll(() => {
    resetEnv();
  });

  it("returns stub by default", () => {
    delete process.env.EXTERNAL_MODE;
    expect(resolveExternalMode()).toBe("stub");
  });

  it("parses cheap mode", () => {
    process.env.EXTERNAL_MODE = "cheap";
    expect(resolveExternalMode()).toBe("cheap");
  });

  it("falls back on invalid mode", () => {
    process.env.EXTERNAL_MODE = "unknown";
    expect(resolveExternalMode()).toBe("stub");
  });

  it("provides default cheap sources including government APIs", () => {
    delete process.env.CHEAP_SOURCES;
    expect(enabledCheapSources()).toEqual([
      "gtrends",
      "wikipedia",
      "calendar",
      "internal",
      "fred",
      "bls",
      "census",
      "gdelt",
    ]);
  });

  it("normalizes custom sources", () => {
    process.env.CHEAP_SOURCES = "GTrends, Wikipedia,gdelt , internal, ";
    expect(enabledCheapSources()).toEqual([
      "gtrends",
      "wikipedia",
      "gdelt",
      "internal",
    ]);
  });
});
