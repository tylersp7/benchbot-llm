from fastapi import FastAPI, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import pandas as pd
import os

BENCHBOT_DRY_RUN = os.getenv("BENCHBOT_DRY_RUN", "false").lower() == "true"

# NEW: v1 client
from openai import OpenAI
client = None
def get_openai_client():
	key = os.getenv("OPENAI_API_KEY")
	if not key:
		raise RuntimeError("OPENAI_API_KEY missing")
	return OpenAI(api_key=key)


app = FastAPI()

app.add_middleware(
	CORSMiddleware,
	allow_origins=["*"],  # tighten later
	allow_credentials=True,
	allow_methods=["*"],
	allow_headers=["*"],
)

@app.get("/health")
def health():
	return {"status": "ok"}

@app.get("/debug")
def debug():
	return {
		"has_openai_key": bool(os.getenv("OPENAI_API_KEY")),
		"env_port": os.getenv("PORT"),
		"status": "ok"
	}


@app.post("/api/generate-report")
async def generate_report(file: UploadFile, client_name: str = Form(...), user: str = Form(...)):
	import tempfile
	with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
		tmp.write(await file.read())
		tmp_path = tmp.name

	df = pd.read_csv(tmp_path, parse_dates=["Date"])
	df["Week"] = df["Date"].dt.isocalendar().week

	weekly = df.groupby(["Week", "Channel"]).agg({
		"Spend": "sum",
		"Leads": "sum",
		"Clicks": "sum",
		"Impressions": "sum",
		"Conversions": "sum"
	}).reset_index()

	weekly["CPL"] = weekly["Spend"] / weekly["Leads"]
	weekly["CTR"] = weekly["Clicks"] / weekly["Impressions"]
	weekly["Conversion Rate"] = weekly["Conversions"] / weekly["Clicks"]

	week_now = int(weekly["Week"].max())
	week_prev = week_now - 1

	summaries = []
	for channel in weekly["Channel"].unique():
		this_week = weekly[(weekly["Week"] == week_now) & (weekly["Channel"] == channel)]
		last_week = weekly[(weekly["Week"] == week_prev) & (weekly["Channel"] == channel)]
		if this_week.empty or last_week.empty:
			continue

		prompt = f"""
		Act like a senior marketing analyst. Compare these two weeks of data for the {channel} channel:
		- This week: {this_week.to_dict(orient='records')[0]}
		- Last week: {last_week.to_dict(orient='records')[0]}

		Write:
		1) A brief summary of performance
		2) 3 actionable recommendations
		"""

		if BENCHBOT_DRY_RUN:
			# simple computed summary without OpenAI
			s = this_week.iloc[0]
			summaries.append(
			f"[DRY RUN] {channel}: Spend=${s['Spend']:.2f}, Leads={int(s['Leads'])}, "
			f"CPL=${(s['Spend']/max(1, int(s['Leads']))) :.2f}, CTR={(s['Clicks']/max(1, s['Impressions'])):.3f}")
		else:
			client = get_openai_client()
			try:
				resp = client.chat.completions.create(
					model="gpt-5-mini",  # pick a model available to your account
					messages=[{"role": "user", "content": prompt}],
					temperature=1,
				)
				summaries.append(resp.choices[0].message.content)
				if not summaries:
				    msg = "No comparable weeks found. Ensure at least two ISO weeks in the CSV."
				    return JSONResponse({"report": f"📊 BenchBot Report for {client_name}\n\n{msg}"})
			except Exception as e:
				# Make the issue visible in the response so you don't get an opaque 500
				#summaries.append(f"[AI error] {type(e).__name__}: {str(e)}")
				return JSONResponse({"report": f"[Server error] {str(e)}"}, status_code=200)

	report = f"📊 BenchBot Report for {client_name}\n\n" + "\n\n".join(summaries)
	return JSONResponse(content={"report": report})

# For local dev; Fly runs via Docker CMD using PORT
if __name__ == "__main__":
	import uvicorn
	port = int(os.getenv("PORT", "8000"))
	uvicorn.run("benchbot_api:app", host="0.0.0.0", port=port)

