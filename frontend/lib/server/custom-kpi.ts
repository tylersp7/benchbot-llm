import { randomUUID } from "crypto";
import { withPgClient } from "@/lib/server/db";

// Types
export interface CustomKPIDefinition {
  id: string;
  orgId: string;
  name: string;
  displayName: string;
  description?: string;
  formula: string;
  formulaVariables: FormulaVariable[];
  formatType: "number" | "currency" | "percentage" | "ratio";
  decimalPlaces: number;
  prefix?: string;
  suffix?: string;
  aggregationMethod:
    | "sum"
    | "average"
    | "weighted_average"
    | "last"
    | "first"
    | "min"
    | "max";
  timeGranularity: "daily" | "weekly" | "monthly" | "quarterly" | "yearly";
  isValid: boolean;
  validationError?: string;
  isActive: boolean;
  category?: string;
  tags: string[];
  color?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FormulaVariable {
  name: string;
  displayName: string;
  source?: string;
  defaultValue?: number;
}

export interface KPIDependency {
  id: string;
  kpiId: string;
  metricName: string;
  metricSource?: string;
  isRequired: boolean;
}

export interface KPIValue {
  kpiId: string;
  date: string;
  value: number | null;
  rawInputs: Record<string, number>;
}

// ============ Safe Formula Parser ============

type Token =
  | { type: "number"; value: number }
  | { type: "variable"; name: string }
  | { type: "operator"; value: string }
  | { type: "paren"; value: "(" | ")" };

// Tokenize a formula string
function tokenize(formula: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < formula.length) {
    const char = formula[i];

    // Skip whitespace
    if (/\s/.test(char)) {
      i++;
      continue;
    }

    // Numbers (including decimals)
    if (/\d/.test(char) || (char === "." && /\d/.test(formula[i + 1]))) {
      let numStr = "";
      while (i < formula.length && /[\d.]/.test(formula[i])) {
        numStr += formula[i];
        i++;
      }
      tokens.push({ type: "number", value: parseFloat(numStr) });
      continue;
    }

    // Variables (alphanumeric + underscore, must start with letter)
    if (/[a-zA-Z_]/.test(char)) {
      let varName = "";
      while (i < formula.length && /[a-zA-Z0-9_]/.test(formula[i])) {
        varName += formula[i];
        i++;
      }
      tokens.push({ type: "variable", name: varName });
      continue;
    }

    // Operators
    if (/[+\-*/]/.test(char)) {
      tokens.push({ type: "operator", value: char });
      i++;
      continue;
    }

    // Parentheses
    if (char === "(" || char === ")") {
      tokens.push({ type: "paren", value: char });
      i++;
      continue;
    }

    throw new Error(`Invalid character in formula: '${char}' at position ${i}`);
  }

  return tokens;
}

// Parse and evaluate with proper operator precedence
function evaluate(tokens: Token[], variables: Record<string, number>): number {
  let pos = 0;

  function parseExpression(): number {
    return parseAddSub();
  }

  function parseAddSub(): number {
    let left = parseMulDiv();

    while (pos < tokens.length) {
      const token = tokens[pos];
      if (
        token.type === "operator" &&
        (token.value === "+" || token.value === "-")
      ) {
        pos++;
        const right = parseMulDiv();
        left = token.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }

    return left;
  }

  function parseMulDiv(): number {
    let left = parsePrimary();

    while (pos < tokens.length) {
      const token = tokens[pos];
      if (
        token.type === "operator" &&
        (token.value === "*" || token.value === "/")
      ) {
        pos++;
        const right = parsePrimary();
        if (token.value === "/") {
          if (right === 0) {
            return 0; // Handle division by zero gracefully
          }
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }

    return left;
  }

  function parsePrimary(): number {
    const token = tokens[pos];

    if (!token) {
      throw new Error("Unexpected end of formula");
    }

    if (token.type === "number") {
      pos++;
      return token.value;
    }

    if (token.type === "variable") {
      pos++;
      if (!(token.name in variables)) {
        throw new Error(`Unknown variable: ${token.name}`);
      }
      return variables[token.name] ?? 0;
    }

    if (token.type === "paren" && token.value === "(") {
      pos++;
      const result = parseExpression();
      if (
        tokens[pos]?.type !== "paren" ||
        (tokens[pos] as { value: string }).value !== ")"
      ) {
        throw new Error("Missing closing parenthesis");
      }
      pos++;
      return result;
    }

    // Handle unary minus
    if (token.type === "operator" && token.value === "-") {
      pos++;
      return -parsePrimary();
    }

    throw new Error(`Unexpected token: ${JSON.stringify(token)}`);
  }

  const result = parseExpression();

  if (pos < tokens.length) {
    throw new Error(
      `Unexpected token after expression: ${JSON.stringify(tokens[pos])}`
    );
  }

  return result;
}

// Public formula evaluation function
export function evaluateFormula(
  formula: string,
  variables: Record<string, number>
): { value: number | null; error?: string } {
  try {
    const tokens = tokenize(formula);
    const value = evaluate(tokens, variables);

    if (!isFinite(value)) {
      return { value: null, error: "Result is not a finite number" };
    }

    return { value };
  } catch (error) {
    return { value: null, error: (error as Error).message };
  }
}

// Extract variable names from a formula
export function extractVariables(formula: string): string[] {
  try {
    const tokens = tokenize(formula);
    const variables = new Set<string>();

    for (const token of tokens) {
      if (token.type === "variable") {
        variables.add(token.name);
      }
    }

    return Array.from(variables);
  } catch {
    return [];
  }
}

// Validate a formula
export function validateFormula(formula: string): {
  isValid: boolean;
  error?: string;
  variables: string[];
} {
  try {
    const tokens = tokenize(formula);
    const variables = extractVariables(formula);

    // Create dummy variables for validation
    const dummyVars: Record<string, number> = {};
    for (const v of variables) {
      dummyVars[v] = 1;
    }

    // Try to evaluate with dummy values
    evaluate(tokens, dummyVars);

    return { isValid: true, variables };
  } catch (error) {
    return { isValid: false, error: (error as Error).message, variables: [] };
  }
}

// ============ CRUD Operations ============

export async function createCustomKPI(
  orgId: string,
  params: {
    name: string;
    displayName: string;
    description?: string;
    formula: string;
    formatType?: "number" | "currency" | "percentage" | "ratio";
    decimalPlaces?: number;
    prefix?: string;
    suffix?: string;
    aggregationMethod?: string;
    timeGranularity?: string;
    category?: string;
    tags?: string[];
    color?: string;
    createdBy?: string;
  }
): Promise<{ id: string; isValid: boolean; validationError?: string }> {
  const id = randomUUID();

  // Validate the formula
  const validation = validateFormula(params.formula);
  const formulaVariables = validation.variables.map(name => ({
    name,
    displayName: name.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
  }));

  await withPgClient(async client => {
    // Insert the KPI definition
    await client.query(
      `INSERT INTO custom_kpi_definitions
       (id, org_id, name, display_name, description, formula, formula_variables,
        format_type, decimal_places, prefix, suffix, aggregation_method, time_granularity,
        is_valid, validation_error, category, tags, color, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
      [
        id,
        orgId,
        params.name,
        params.displayName,
        params.description ?? null,
        params.formula,
        JSON.stringify(formulaVariables),
        params.formatType ?? "number",
        params.decimalPlaces ?? 2,
        params.prefix ?? null,
        params.suffix ?? null,
        params.aggregationMethod ?? "sum",
        params.timeGranularity ?? "daily",
        validation.isValid,
        validation.error ?? null,
        params.category ?? null,
        params.tags ?? [],
        params.color ?? null,
        params.createdBy ?? null,
      ]
    );

    // Insert dependencies for each variable
    for (const variable of validation.variables) {
      await client.query(
        `INSERT INTO custom_kpi_dependencies (kpi_id, org_id, metric_name, is_required)
         VALUES ($1, $2, $3, $4)`,
        [id, orgId, variable, true]
      );
    }
  });

  return { id, isValid: validation.isValid, validationError: validation.error };
}

export async function updateCustomKPI(
  orgId: string,
  kpiId: string,
  params: Partial<{
    name: string;
    displayName: string;
    description: string;
    formula: string;
    formatType: string;
    decimalPlaces: number;
    prefix: string;
    suffix: string;
    aggregationMethod: string;
    timeGranularity: string;
    isActive: boolean;
    category: string;
    tags: string[];
    color: string;
  }>
): Promise<{ isValid: boolean; validationError?: string }> {
  let isValid = true;
  let validationError: string | undefined;

  await withPgClient(async client => {
    // If formula is being updated, validate it
    if (params.formula) {
      const validation = validateFormula(params.formula);
      isValid = validation.isValid;
      validationError = validation.error;

      // Update dependencies
      await client.query(
        `DELETE FROM custom_kpi_dependencies WHERE kpi_id = $1 AND org_id = $2`,
        [kpiId, orgId]
      );

      for (const variable of validation.variables) {
        await client.query(
          `INSERT INTO custom_kpi_dependencies (kpi_id, org_id, metric_name, is_required)
           VALUES ($1, $2, $3, $4)`,
          [kpiId, orgId, variable, true]
        );
      }

      // Clear cached values when formula changes
      await client.query(
        `DELETE FROM custom_kpi_values WHERE kpi_id = $1 AND org_id = $2`,
        [kpiId, orgId]
      );
    }

    // Build update query
    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    const addUpdate = (column: string, value: unknown) => {
      if (value !== undefined) {
        updates.push(`${column} = $${paramIndex++}`);
        values.push(value);
      }
    };

    addUpdate("name", params.name);
    addUpdate("display_name", params.displayName);
    addUpdate("description", params.description);
    addUpdate("formula", params.formula);
    addUpdate("format_type", params.formatType);
    addUpdate("decimal_places", params.decimalPlaces);
    addUpdate("prefix", params.prefix);
    addUpdate("suffix", params.suffix);
    addUpdate("aggregation_method", params.aggregationMethod);
    addUpdate("time_granularity", params.timeGranularity);
    addUpdate("is_active", params.isActive);
    addUpdate("category", params.category);
    addUpdate("tags", params.tags);
    addUpdate("color", params.color);

    if (params.formula) {
      addUpdate("is_valid", isValid);
      addUpdate("validation_error", validationError ?? null);
      addUpdate(
        "formula_variables",
        JSON.stringify(
          extractVariables(params.formula).map(name => ({
            name,
            displayName: name
              .replace(/_/g, " ")
              .replace(/\b\w/g, c => c.toUpperCase()),
          }))
        )
      );
    }

    if (updates.length > 0) {
      values.push(kpiId, orgId);
      await client.query(
        `UPDATE custom_kpi_definitions SET ${updates.join(", ")} WHERE id = $${paramIndex++} AND org_id = $${paramIndex}`,
        values
      );
    }
  });

  return { isValid, validationError };
}

export async function deleteCustomKPI(
  orgId: string,
  kpiId: string
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `DELETE FROM custom_kpi_definitions WHERE id = $1 AND org_id = $2`,
      [kpiId, orgId]
    );
  });
}

export async function fetchCustomKPI(
  orgId: string,
  kpiId: string
): Promise<CustomKPIDefinition | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT * FROM custom_kpi_definitions WHERE id = $1 AND org_id = $2`,
      [kpiId, orgId]
    );

    if (result.rows.length === 0) return null;

    return mapRowToKPI(result.rows[0]);
  });
}

export async function fetchCustomKPIs(
  orgId: string,
  options: {
    activeOnly?: boolean;
    category?: string;
    limit?: number;
  } = {}
): Promise<CustomKPIDefinition[]> {
  const { activeOnly = true, category, limit = 100 } = options;

  return withPgClient(async client => {
    const conditions = ["org_id = $1"];
    const values: unknown[] = [orgId];
    let paramIndex = 2;

    if (activeOnly) {
      conditions.push("is_active = true");
    }
    if (category) {
      conditions.push(`category = $${paramIndex++}`);
      values.push(category);
    }

    values.push(limit);

    const result = await client.query(
      `SELECT * FROM custom_kpi_definitions
       WHERE ${conditions.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT $${paramIndex}`,
      values
    );

    return result.rows.map(mapRowToKPI);
  });
}

// Helper to map DB row to TypeScript type
function mapRowToKPI(row: Record<string, unknown>): CustomKPIDefinition {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    name: row.name as string,
    displayName: row.display_name as string,
    description: row.description as string | undefined,
    formula: row.formula as string,
    formulaVariables: row.formula_variables as FormulaVariable[],
    formatType: row.format_type as CustomKPIDefinition["formatType"],
    decimalPlaces: row.decimal_places as number,
    prefix: row.prefix as string | undefined,
    suffix: row.suffix as string | undefined,
    aggregationMethod:
      row.aggregation_method as CustomKPIDefinition["aggregationMethod"],
    timeGranularity:
      row.time_granularity as CustomKPIDefinition["timeGranularity"],
    isValid: row.is_valid as boolean,
    validationError: row.validation_error as string | undefined,
    isActive: row.is_active as boolean,
    category: row.category as string | undefined,
    tags: row.tags as string[],
    color: row.color as string | undefined,
    createdBy: row.created_by as string | undefined,
    createdAt: (row.created_at as Date).toISOString(),
    updatedAt: (row.updated_at as Date).toISOString(),
  };
}

// ============ KPI Calculation ============

export async function calculateKPIValue(
  orgId: string,
  kpiId: string,
  date: string,
  inputs: Record<string, number>
): Promise<{ value: number | null; error?: string }> {
  return withPgClient(async client => {
    // Get the KPI definition
    const kpi = await fetchCustomKPI(orgId, kpiId);
    if (!kpi) {
      return { value: null, error: "KPI not found" };
    }

    if (!kpi.isValid) {
      return { value: null, error: kpi.validationError || "Invalid formula" };
    }

    // Evaluate the formula
    const result = evaluateFormula(kpi.formula, inputs);

    if (result.value !== null) {
      // Cache the calculated value
      await client.query(
        `INSERT INTO custom_kpi_values (kpi_id, org_id, date, value, raw_inputs)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (kpi_id, date) DO UPDATE SET
           value = EXCLUDED.value,
           raw_inputs = EXCLUDED.raw_inputs,
           computed_at = NOW()`,
        [kpiId, orgId, date, result.value, JSON.stringify(inputs)]
      );
    }

    return result;
  });
}

export async function getKPIValues(
  orgId: string,
  kpiId: string,
  startDate: string,
  endDate: string
): Promise<KPIValue[]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT kpi_id, date, value, raw_inputs
       FROM custom_kpi_values
       WHERE kpi_id = $1 AND org_id = $2 AND date >= $3 AND date <= $4
       ORDER BY date ASC`,
      [kpiId, orgId, startDate, endDate]
    );

    return result.rows.map(row => ({
      kpiId: row.kpi_id,
      date: row.date.toISOString().split("T")[0],
      value: row.value ? parseFloat(row.value) : null,
      rawInputs: row.raw_inputs || {},
    }));
  });
}

// ============ Predefined KPI Templates ============

export const KPI_TEMPLATES = [
  {
    name: "roas",
    displayName: "ROAS",
    description: "Return on Ad Spend",
    formula: "revenue / cost",
    formatType: "ratio" as const,
    decimalPlaces: 2,
    suffix: "x",
    category: "performance",
  },
  {
    name: "profit_margin",
    displayName: "Profit Margin",
    description: "Profit as percentage of revenue",
    formula: "(revenue - cost) / revenue * 100",
    formatType: "percentage" as const,
    decimalPlaces: 1,
    suffix: "%",
    category: "financial",
  },
  {
    name: "cpa",
    displayName: "Cost Per Acquisition",
    description: "Cost per conversion/acquisition",
    formula: "cost / conversions",
    formatType: "currency" as const,
    decimalPlaces: 2,
    prefix: "$",
    category: "performance",
  },
  {
    name: "ctr",
    displayName: "Click-Through Rate",
    description: "Clicks as percentage of impressions",
    formula: "clicks / impressions * 100",
    formatType: "percentage" as const,
    decimalPlaces: 2,
    suffix: "%",
    category: "engagement",
  },
  {
    name: "aov",
    displayName: "Average Order Value",
    description: "Average revenue per order",
    formula: "revenue / orders",
    formatType: "currency" as const,
    decimalPlaces: 2,
    prefix: "$",
    category: "financial",
  },
  {
    name: "conversion_rate",
    displayName: "Conversion Rate",
    description: "Conversions as percentage of sessions",
    formula: "conversions / sessions * 100",
    formatType: "percentage" as const,
    decimalPlaces: 2,
    suffix: "%",
    category: "performance",
  },
];
