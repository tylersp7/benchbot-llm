/**
 * LSTM Predictor Implementation
 *
 * REASONING:
 * Implements Long Short-Term Memory (LSTM) neural networks for time-series forecasting.
 * LSTM is effective for capturing long-term dependencies and non-linear patterns
 * in complex marketing data.
 *
 * DEPENDENCIES:
 * Requires '@tensorflow/tfjs-node' package.
 */

// Mock TensorFlow if not available
let tf: any;
try {
  tf = require("@tensorflow/tfjs-node");
} catch {
  // Optional dependency
}

export class LSTMPredictor {
  private epochs: number;
  private lookBack: number;

  constructor(epochs: number = 100, lookBack: number = 30) {
    this.epochs = epochs;
    this.lookBack = lookBack;
  }

  /**
   * Predict future values using LSTM
   * @param data Historical data points
   * @param periods Number of periods to forecast
   */
  async predict(
    data: number[],
    periods: number
  ): Promise<{ values: number[]; confidence: number }> {
    if (!tf || data.length <= this.lookBack) {
      console.warn(
        "LSTM prediction unavailable (missing tfjs or insufficient data). Using fallback."
      );
      return this.fallbackPredict(data, periods);
    }

    try {
      // Data normalization (min-max scaling)
      const { scaledData, min, max } = this.normalize(data);

      // Create sequences
      const { inputs, labels } = this.createSequences(
        scaledData,
        this.lookBack
      );

      // Create Model
      const model = tf.sequential();
      model.add(
        tf.layers.lstm({
          units: 50,
          returnSequences: false,
          inputShape: [this.lookBack, 1],
        })
      );
      model.add(tf.layers.dense({ units: 1 }));

      model.compile({ optimizer: "adam", loss: "meanSquaredError" });

      // Convert to tensors
      const xs = tf.tensor3d(inputs, [inputs.length, this.lookBack, 1]);
      const ys = tf.tensor2d(labels, [labels.length, 1]);

      // Train
      await model.fit(xs, ys, {
        epochs: this.epochs,
        verbose: 0,
      });

      // Predict
      const projections: number[] = [];
      let currentInput = scaledData.slice(-this.lookBack);

      for (let i = 0; i < periods; i++) {
        const inputTensor = tf.tensor3d([currentInput], [1, this.lookBack, 1]);
        const prediction = model.predict(inputTensor) as any;
        const predValue = prediction.dataSync()[0];

        projections.push(predValue);

        // Update input window
        currentInput.shift();
        currentInput.push(predValue);

        // Cleanup tensors
        inputTensor.dispose();
        prediction.dispose();
      }

      // Cleanup
      xs.dispose();
      ys.dispose();
      model.dispose();

      // Denormalize
      const values = this.denormalize(projections, min, max);

      return {
        values,
        confidence: 0.85, // Placeholder confidence for LSTM
      };
    } catch (error) {
      console.error("LSTM prediction error:", error);
      return this.fallbackPredict(data, periods);
    }
  }

  private normalize(data: number[]) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const scaledData = data.map(v => (v - min) / range);
    return { scaledData, min, max };
  }

  private denormalize(data: number[], min: number, max: number) {
    const range = max - min;
    return data.map(v => v * range + min);
  }

  private createSequences(data: number[], lookBack: number) {
    const inputs = [];
    const labels = [];
    for (let i = lookBack; i < data.length; i++) {
      inputs.push(data.slice(i - lookBack, i));
      labels.push(data[i]);
    }
    return { inputs, labels };
  }

  private fallbackPredict(data: number[], periods: number) {
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    return { values: Array(periods).fill(avg), confidence: 0.1 };
  }
}
