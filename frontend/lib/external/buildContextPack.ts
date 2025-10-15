// src/external/buildContextPack.ts  
import type { ContextPackInput, ExternalSignal } from './types';  
import { fetchSemrush } from './semrush';  
import { fetchGTrends } from './gtrends';  
import { fetchMoz } from './moz';  
import { fetchAhrefs } from './ahrefs';  
import { fetchSimilarweb } from './similarweb';  
import { computeCalendarFlags } from './calendar';

export type ExternalContextPack = {  
  weekEnd: string;  
  geo?: string;  
  category?: string;  
  brandTerms: string[];  
  categoryTerms: string[];  
  signals: ExternalSignal[];  
  annotations: string[];  
};

export async function buildExternalContextPack(input: ContextPackInput): Promise<ExternalContextPack> {  
  const { weekEnd, geo, category, brandTerms, categoryTerms, domain } = input;

  const [sem, gtr, moz, ahrefs, sw] = await Promise.all([  
    fetchSemrush({ categoryTerms, weekEnd }),  
    fetchGTrends({ brandTerms, categoryTerms, weekEnd, geo }),  
    fetchMoz({ domain, weekEnd }),  
    fetchAhrefs({ domain, weekEnd }),  
    fetchSimilarweb({ category, weekEnd }),  
  ]);

  const cal = computeCalendarFlags(weekEnd, geo);

  const signals = [...sem, ...gtr, ...moz, ...ahrefs, ...sw, ...cal];

  // Simple annotations (compact bullets)  
  const annotations: string[] = [];  
  const catDemand = signals.find(s => s.metric === 'demand_index' || s.metric === 'category_interest');  
  if (catDemand?.changeWk != null) {  
    if (catDemand.changeWk > 0.12) annotations.push('Category demand rising strongly WoW.');  
    else if (catDemand.changeWk < -0.12) annotations.push('Category demand fell notably WoW.');  
  }  
  const comp = signals.find(s => s.metric === 'competitiveness');  
  if ((comp?.value ?? 0) > 0.7) annotations.push('Competitive pressure is high.');  
  if (signals.some(s => s.metric === 'seasonality')) annotations.push('Seasonal event likely impacts performance.');

  return { weekEnd, geo, category, brandTerms, categoryTerms, signals, annotations };  
}
