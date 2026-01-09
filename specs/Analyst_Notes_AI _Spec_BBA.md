\# Analyst Notes AI Specification

\#\# Objective  
Provide an AI-powered “Analyst Notes” system that:  
\- Summarizes key performance changes  
\- Highlights anomalies  
\- Explains trends plainly (Essentials) or in detail (Pro)  
\- Suggests actions, optimizations, or areas needing attention  
\- Accepts user prompts (“give deeper analysis on Meta CPC trends”)

Acts as an embedded AI analyst for both product tiers.

\---

\#\# Core Features

\#\#\# 1\. Auto-Generated Analyst Notes  
Triggered after each report/fetch:  
\- Performance summary (“CPC dropped 12 percent week-over-week”)  
\- Trend explanations  
\- Forecast interpretation  
\- Benchmarks vs industry or region  
\- Risk alerts (“Data volume too low for reliable CVR modeling”)

Notes stored in:  
\`analyst\_notes (org\_id, report\_id, content, ai\_model\_version, created\_at)\`

\---

\#\#\# 2\. Prompt-Based “Ask the Analyst” UI  
User types:  
\> “Explain why conversions dipped yesterday”

System:  
\- Injects context from unified metrics, forecasts, public data, and competitors  
\- Produces:  
  \- Explanation  
  \- Supporting chart callouts  
  \- Recommended next steps

\---

\#\#\# 3\. Formatting Templates  
Pro Mode:  
\- Bullet points with technical metrics  
\- CI bands, volatility tags  
\- References to external signals (“competitor search volume dropped”)

Essentials Mode:  
\- Friendly tone  
\- No statistical terms  
\- “Here’s what happened and why it matters to you”

Example template:

\[Summary\]  
 \[Why it matters\]  
 \[Most important metric\]  
 \[Recommended action\]

`---`

`### 4. Codex Integration: Required Utilities`  
`` - `assemble_ai_context(org_id)` ``  
`` - `generate_analyst_notes(report_id)` ``  
`` - `ask_ai_analyst(prompt, org_id)` ``  
`- Notes caching to reduce token usage`

`---`

`## Acceptance Criteria`  
`- [ ] Notes generated within 2 seconds`  
`- [ ] Mode-switching changes tone automatically`  
`- [ ] Notes reflect both forecasting + real metrics + public data`  
`- [ ] Prompt queries always include latest unified data`

`---`

`## Implementation Notes`  
`- Use ChatGPT 4.1 or o3-mini for generation`  
`- Reinforce safety + accuracy with system prompts`  
