from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import openai
import os
from typing import Optional
import uvicorn

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

openai.api_key = os.getenv("OPENAI_API_KEY")

@app.post("/generate-report/")
async def generate_report(
    file: UploadFile = File(...),
    client_name: str = Form(...),
    vertical: Optional[str] = Form("general")
):
    df = pd.read_csv(file.file)
    sample_data = df.head().to_dict()

    prompt = f"Generate a weekly performance summary for {client_name} ({vertical} vertical). Here's sample data: {sample_data}"

    response = openai.ChatCompletion.create(
        model="gpt-4o",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.7,
        max_tokens=500
    )

    return {
        "summary": response['choices'][0]['message']['content'],
        "client": client_name,
        "vertical": vertical
    }

if __name__ == "__main__":
    uvicorn.run("benchbot_api:app", host="0.0.0.0", port=8000, reload=True)
