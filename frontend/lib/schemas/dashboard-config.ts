import { z } from "zod";

export const widgetSchema = z.object({
  id: z.string(),
  position: z.number().int().positive(),
  chartType: z.string().optional(),
  mode: z.enum(["essentials", "pro", "simplified", "simple"]).optional(),
  fallbackMessage: z.string().optional(),
});

export const dashboardConfigSchema = z.object({
  mode: z.enum(["essentials", "pro", "simplified", "simple"]),
  widgets: z.array(widgetSchema).min(1),
  kpis: z.array(z.string()).min(1),
  industry: z.string().optional(),
  geo: z.string().optional(),
  data_sources: z.array(z.string()).optional(),
  primaryGoal: z.string().optional(),
});

export type DashboardConfig = z.infer<typeof dashboardConfigSchema>;
