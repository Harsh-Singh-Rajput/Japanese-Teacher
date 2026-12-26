import base64
import json
import os
import re
from typing import List
from urllib.parse import urlparse

from google import genai
from google.genai import types

from .security import is_safe_http_url

_api_key = os.getenv("GEMINI_API_KEY", "").strip()


def _get_client() -> genai.Client:
    key = os.getenv("GEMINI_API_KEY", "").strip() or _api_key
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env.")
    return genai.Client(api_key=key)


def _extract_json(raw: str) -> dict:
    cleaned = raw.strip()
    cleaned = re.sub(r"^```json\s*|\s*```$", "", cleaned, flags=re.IGNORECASE).strip()
    return json.loads(cleaned)


def ask_jlpt_guide(question: str, jlpt_level: str, region: str) -> dict:
    client = _get_client()
    prompt = (
        f"You are Nihongo Sensei, an accurate JLPT advisor.\n"
        f"Question: {question}\n"
        f"Level focus: {jlpt_level}\n"
        f"Region/Country: {region}\n\n"
        "Use live web search to verify current JLPT dates, registration windows, fees, "
        "passing scores, or grammar requirements. Write clearly in concise sections with bullet points."
    )
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            tools=[types.Tool(google_search=types.GoogleSearch())],
            temperature=0.2,
        ),
    )
    answer = response.text or "No response returned."
    sources = []
    seen = set()
    try:
        candidates = getattr(response, "candidates", None) or []
        if candidates:
            meta = getattr(candidates[0], "grounding_metadata", None)
            chunks = getattr(meta, "grounding_chunks", None) or []
            for ch in chunks:
                web = getattr(ch, "web", None)
                uri = getattr(web, "uri", "") if web else ""
                title = getattr(web, "title", "") if web else ""
                if uri and uri not in seen and is_safe_http_url(uri):
                    seen.add(uri)
                    domain = urlparse(uri).hostname or "source"
                    sources.append({"title": title or domain, "url": uri, "domain": domain})
    except Exception:
        pass
    return {"answer": answer, "sources": sources[:8]}


def synthesize_object_blueprint(slug: str, name_hint: str) -> dict:
    client = _get_client()
    prompt = f"""Design a safe, compact 3D procedural JSON recipe for the Japanese cultural object "{name_hint}" (slug: "{slug}").
Return strictly JSON matching:
{{
  "slug": "{slug}",
  "objectName": "string",
  "japaneseLabel": "日本語",
  "reading": "かな",
  "romaji": "romaji",
  "meaning": "short English meaning",
  "culturalNote": "1-2 concise sentences",
  "etiquetteTip": "1 practical Japanese etiquette tip",
  "sourceTier": "ai_synthesized",
  "parts": [
    {{
      "id": "part_1",
      "name": "string",
      "geometry": "box|cylinder|sphere|cone|torus",
      "dimensions": [w, h, d],
      "position": [x, y, z],
      "rotation": [rx, ry, rz],
      "color": "#hex",
      "roughness": 0.65,
      "metalness": 0.05
    }}
  ],
  "hotspots": [
    {{
      "id": "hs_1",
      "labelJp": "部分",
      "reading": "ぶぶん",
      "romaji": "bubun",
      "meaning": "part",
      "tip": "etiquette tip",
      "position": [x, y, z]
    }}
  ]
}}
Use 4 to 8 well-proportioned parts centered near [0, 0.35, 0]."""
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    data = _extract_json(response.text or "{}")
    data["slug"] = slug
    data["sourceTier"] = "ai_synthesized"
    return data


def generate_personalized_lesson(topic: str, jlpt_level: str, track: str, politeness: str) -> dict:
    client = _get_client()
    prompt = f"""Create an authentic Japanese lesson for "{topic}".
JLPT Level: {jlpt_level} | Track: {track} | Default Register: {politeness}.
Return JSON with: title, subtitle, scenarioSummary, dialogue (array of 4 objects with id, speaker ('Learner'|'Partner'), speakerName, japanese, romaji, english, nuanceHint),
registers (casual, polite, keigo each having japanese, romaji, english, whenToUse),
culturalNotes (array of 3 strings), vocabulary (array of 4 objects with word, reading, romaji, meaning, register, note),
objects (array of 2 objects with slug, labelJp, reading, romaji, meaning, etiquetteTip)."""
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    data = _extract_json(response.text or "{}")
    data["jlptLevel"] = jlpt_level
    data["track"] = track
    data["completed"] = False
    return data


def coach_turn_reply(
    user_spoken: str,
    scenario_role: str,
    scenario_title: str,
    jlpt_level: str,
    register: str,
    history: List[dict],
) -> dict:
    client = _get_client()
    hist_text = "\n".join(f"{h['role']}: {h['japanese']}" for h in history[-6:])
    prompt = f"""Role: {scenario_role}
Scenario: {scenario_title} | Target level: {jlpt_level} | Target register: {register}
History:
{hist_text}

Learner said: "{user_spoken}"

Return strictly JSON:
{{
  "replyJapanese": "natural in-character Japanese reply",
  "replyRomaji": "romaji",
  "replyEnglish": "English meaning",
  "naturalUpgrade": "optional more natural phrasing",
  "politenessCheck": "register feedback",
  "grammarNote": "concise grammar note",
  "culturalTip": "real-world Japanese etiquette nuance",
  "aizuchiSuggestion": "short natural backchannel word"
}}"""
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    return _extract_json(response.text or "{}")


def synthesize_tts_wav(text: str, voice: str = "Kore") -> dict:
    client = _get_client()
    response = client.models.generate_content(
        model="gemini-2.5-flash-preview-tts",
        contents=f"Speak naturally in Japanese: {text}",
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
                )
            ),
        ),
    )
    part = response.candidates[0].content.parts[0]
    audio_bytes = part.inline_data.data
    mime = part.inline_data.mime_type or "audio/wav"
    return {
        "data": base64.b64encode(audio_bytes).decode("ascii"),
        "mimeType": mime,
    }
