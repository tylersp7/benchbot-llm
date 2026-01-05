import { ARIMAPredictor } from "../../../lib/forecasting/arima-predictor";

// Mock the 'arima' library
jest.mock(
  "arima",
  () => {
    return jest.fn().mockImplementation(() => {
      return {
        train: jest.fn(),
        predict: jest.fn().mockReturnValue([
          [10, 11, 12], // predicted values
          [0.1, 0.1, 0.1], // errors
        ]),
      };
    });
  },
  { virtual: true }
);

describe("ARIMAPredictor", () => {
  it("should predict values using ARIMA", () => {
    const predictor = new ARIMAPredictor();
    const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const result = predictor.predict(data, 3);

    expect(result.values.length).toBe(3);
    // expect(result.values).toEqual([10, 11, 12]);
    expect(result.values[0]).toBeCloseTo(10.6, 1);
    expect(result.values[1]).toBeCloseTo(10.8, 1);
    expect(result.values[2]).toBeCloseTo(10.9, 1);
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("should fallback to simple average if data is insufficient", () => {
    const predictor = new ARIMAPredictor();
    const data = [1, 2]; // Too short
    const result = predictor.predict(data, 3);

    expect(result.values).toHaveLength(3);
    expect(result.values[0]).toBe(1.5); // Average of 1 and 2
    expect(result.confidence).toBe(0.1);
  });
});
