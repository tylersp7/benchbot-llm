\# FunnelLift Essentials UI Specification

\#\# Objective  
Deliver a simplified, beginner-friendly UI for solopreneurs and small businesses.    
Focus on clarity, trust, and quick actions — not technical depth.

\---

\#\# Core Design Principles  
\- Plain language (“How your ads are doing today”)  
\- Simple charts (sparklines, small line charts)  
\- No jargon unless optional tooltips are enabled  
\- Step-by-step guidance  
\- “One recommendation at a time”

\---

\#\# UI Layout Structure

\#\#\# 1\. Welcome Funnel / Onboarding  
Short questionnaire determines:  
\- Industry  
\- Goals (leads, calls, sales)  
\- Platforms used  
\- Typical budget  
\- Region served

Result:  
\- Personalized dashboard preset  
\- Default widgets selected  
\- Simplified forecast explanation scale

\---

\#\#\# 2\. Dashboard Sections

\#\#\#\# A. Performance Summary (top hero section)  
\- Traffic: up/down with percentage  
\- Cost efficiency: simple badge (Good / OK / Needs Attention)  
\- ROI forecast (3-number display)  
\- “What you should focus on today” box (from Analyst AI)

\#\#\#\# B. Forecast Block  
\- 7-day & 30-day estimated outcomes  
\- Simple color-coding:  
  \- Green: expected growth  
  \- Yellow: stable  
  \- Red: risk/decline  
\- One sentence explanation

\#\#\#\# C. Recommendations  
Shown as cards:  
\- “Increase Meta budget by 10 percent in these ZIP codes”  
\- “Your Google Ads bring the highest ROI right now”  
\- “Try switching creative format on TikTok”

Each card shows:  
\- Estimated impact  
\- Why it was suggested

\#\#\#\# D. Map Widget (Essentials Slim Version)  
\- Shows ONE region (local, state, or national)  
\- Highlights your strongest/weakest areas  
\- Actionable insight below map

\#\#\#\# E. Widgets Library (Add More Insights)  
User can add:  
\- Spend breakdown  
\- Platform comparison  
\- Trends over time  
\- Creative performance summary (if available)

\---

\#\#\# 3\. Reports Page  
Reports are simplified versions of the enterprise PDF:  
\- One-page summary  
\- Minimal metrics  
\- Plain explanations  
\- “Key opportunities” section  
\- Optional detailed PDF toggle

\---

\#\# Acceptance Criteria  
\- \[ \] All text \< 8th grade reading level  
\- \[ \] No charts requiring analytics training  
\- \[ \] Forecasts must be explained in \< 2 sentences  
\- \[ \] Essentials mode can be enabled per-org or per-user  
\- \[ \] Widgets customizable but limited to 6 max

\---

\#\# Implementation Notes  
\- Use \`user\_mode \= 'essentials' | 'pro'\`  
\- Conditional rendering throughout dashboard  
\- Shared components must support both visual tiers

