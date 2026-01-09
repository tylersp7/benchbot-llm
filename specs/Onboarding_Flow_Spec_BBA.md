  
\# Onboarding Flow Specification (FunnelLift AI)

\#\# Objective  
Create a unified onboarding experience for both FunnelLift Essentials and FunnelLift Pro that:  
\- Captures the user's business context quickly.  
\- Determines the appropriate dashboard layout.  
\- Selects the correct complexity level (Simplified vs Enterprise).  
\- Connects relevant data sources.  
\- Outputs a structured config document used by Dashboard Auto-Generation.

\---

\#\# User Story  
As a new user, I want to fill out a simple, quick form that automatically configures my analytics dashboard so I can immediately see relevant insights without manual setup.

\---

\#\# Functional Requirements

\#\#\# 1\. Business Information Capture  
Fields:  
\- Business Name  
\- Website URL  
\- Industry (dropdown taxonomy)  
\- Operating Geography:  
  \- Local → ZIP, City, County  
  \- Regional → Multi-county or state  
  \- National  
  \- Global

\#\#\# 2\. Business Goals  
User selects 1–3:  
\- Increase leads  
\- Increase revenue  
\- Improve ROAS  
\- Lower ad cost  
\- Get better customer targeting  
\- Track performance more clearly

This determines:  
\- KPI defaults per goal category.  
\- Chart and widget prioritization.

\#\#\# 3\. User Experience Level  
Dropdown:  
\- Beginner (auto-simplify dashboard)  
\- Intermediate  
\- Advanced (show Pro-level options)

\#\#\# 4\. Data Source Connections  
Required Connectors:  
\- Google Analytics  
\- Google Ads  
\- Meta Ads  
\- TikTok Ads (optional)

Optional Upload:  
\- CSV of historical ad spend or results.

Each connector must register a “data source profile” in the \`data\_sources\` table.

\#\#\# 5\. AI-Assisted KPI Identification  
Once sources are connected, backend runs:  
\`inferKPIs(dataSources, industry, goals)\`

Outputs:  
\- Recommended KPIs (3–8)  
\- Recommended widget types (line, bar, map, forecast)  
\- Data quality notes (missing values, insufficient rows, limited date range)

\#\#\# 6\. Dashboard Auto-Generation Trigger  
On “Continue,” system generates a \`dashboard\_config\` record containing:  
\- Widgets (IDs \+ ordering)  
\- KPIs bound to widgets  
\- Data source linkages  
\- Complexity mode (Essentials or Pro)  
\- Industry context settings  
\- Geo settings and map layers

User is then routed to \`/dashboard\`.

\---

\#\# Non-Functional Requirements  
\- Time to complete: \< 60 seconds.  
\- Zero technical terminology for Essentials users.  
\- API-first design (form submits to \`/api/onboarding/create-config\`).  
\- Safe fallback for missing data (still create dashboard with skeleton widgets).

\---

\#\# Database Additions  
\#\#\# \`user\_onboarding\_answers\`  
| id | user\_id | org\_id | industry | geography | goals | experience\_level | created\_at |

\#\#\# \`dashboard\_configs\`  
| id | org\_id | config\_json | mode ("essentials" | "pro") | created\_at |

\---

\#\# Acceptance Criteria  
\- \[ \] Form renders across desktop \+ mobile with no errors.  
\- \[ \] Dashboard is generated automatically after onboarding.  
\- \[ \] Essentials mode shows simplified widget list (\< 8 widgets).  
\- \[ \] Pro mode enables unlimited widget customization.  
\- \[ \] Dashboard updates correctly on re-onboarding (user reruns the flow).  
\- \[ \] AI recommendations reflect selected industry \+ goals.

\---

\#\# Implementation Notes  
\- Use Clerk user ID for all onboarding records.  
\- Use server actions for code that calls external APIs.  
\- Codex should build modular components so the Essentials onboarding can be reused in Pro.

