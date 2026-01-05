import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  validateFormula,
  evaluateFormula,
  KPI_TEMPLATES,
} from "@/lib/server/custom-kpi";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    await requireAuthOrg(req);

    const { formula, testValues } = req.body;

    if (!formula || typeof formula !== "string") {
      return res.status(400).json({ error: "formula is required" });
    }

    // Validate the formula syntax
    const validation = validateFormula(formula);

    // If valid and test values provided, compute a test result
    let testResult: number | null = null;
    let testError: string | undefined;

    if (validation.isValid && testValues && typeof testValues === "object") {
      const evalResult = evaluateFormula(formula, testValues);
      testResult = evalResult.value;
      testError = evalResult.error;
    }

    return res.status(200).json({
      ok: true,
      isValid: validation.isValid,
      error: validation.error,
      variables: validation.variables,
      testResult,
      testError,
    });
  } catch (error) {
    console.error("[kpis/validate] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}

// Also export templates for the frontend
export { KPI_TEMPLATES };
