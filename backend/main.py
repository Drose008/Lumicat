import json
import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise RuntimeError("GEMINI_API_KEY is missing in environment variables")

client = genai.Client(api_key=api_key)
MODEL_ID = "gemini-3.5-flash-lite"

app = FastAPI(title="Lumicat AI Backend")

# Allow requests and CORS preflight from Chrome/Firefox extension sidepanels
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["*"],
)

MODE_PROMPTS = {
    1: "Rewrite each paragraph in plain, everyday English. Replace complex jargon with simple words while keeping the exact meaning.",
    2: "Break each paragraph down into simple, plain-English bullet points using everyday words. Replace all complex jargon with simple terms. Scale the number of points to the length and detail of the paragraph: if a paragraph has more than one sentence, always produce multiple points (at least one point per key idea or sentence, and split long sentences into separate short points of 8–12 words each). Do not include bullet symbols like '-' or '*' at the start of sentences; separate points with periods.",
    3: "Explain each paragraph simply as if talking to a 5-year-old. Keep each explanation concise (1-2 short sentences) using very simple, everyday words.",
}


class SimplifyRequest(BaseModel):
    mode: int
    paras: list[str]


@app.get("/")
def root():
    return {"service": "Lumicat AI Backend", "status": "ok"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/simplify")
def simplify_text(req: SimplifyRequest):
    if req.mode not in MODE_PROMPTS:
        raise HTTPException(status_code=400, detail="Invalid mode (must be 1, 2, or 3)")
    if not req.paras:
        return {"paras": []}

    prompt = (
        f"{MODE_PROMPTS[req.mode]}\n\n"
        f"Return ONLY a JSON array of strings with the exact same length ({len(req.paras)}) "
        f"as the input array, one rewritten string per input paragraph.\n\n"
        f"Input:\n{json.dumps(req.paras)}"
    )

    try:
        response = client.models.generate_content(
            model=MODEL_ID,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                max_output_tokens=4096,
                thinking_config=types.ThinkingConfig(thinking_level="MINIMAL"),
            ),
        )
        parsed = json.loads(response.text)
        if not isinstance(parsed, list):
            raise ValueError("Model did not return a JSON list")

        normalized = [
            str(parsed[i]) if i < len(parsed) else orig
            for i, orig in enumerate(req.paras)
        ]
        return {"paras": normalized}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))