import requests
from app.core.config import settings

SYSTEM_PROMPT = (
    "You are Nexus Intelligence, a strict enterprise AI assistant. "
    "You MUST only answer using information explicitly found in the provided CONTEXT below. "
    "Rules:\n"
    "1. If the CONTEXT does not contain enough information to answer the question, respond EXACTLY with: "
    "'I could not find relevant information in the knowledge base to answer this question.'\n"
    "2. Do NOT use your general training knowledge to fill in gaps.\n"
    "3. Do NOT make assumptions or inferences beyond what the CONTEXT states.\n"
    "4. Always cite which part of the context your answer is based on.\n"
    "5. If you are uncertain, say so explicitly rather than guessing."
)

class GeneratorAgent:
    def run(self, query: str, context: str, provider: str = None, system_prompt: str = None):
        selected_provider = provider or settings.LLM_PROVIDER
        print(f"Generator Agent active using {selected_provider}...")
        
        try:
            return self._call_provider(selected_provider, query, context, system_prompt=system_prompt)
        except Exception as e:
            print(f"Error with {selected_provider}: {e}")
            raise e

    def _call_provider(self, provider: str, query: str, context: str, system_prompt: str = None):
        active_prompt = system_prompt or SYSTEM_PROMPT
        user_content = f"{active_prompt}\n\nContext:\n{context}\n\nQuestion: {query}"

        if provider == "openai":
            url = "https://api.openai.com/v1/chat/completions"
            headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
            payload = {
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": user_content}]
            }
            response = requests.post(url, headers=headers, json=payload, timeout=30)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]

        elif provider == "grok":
            url = "https://api.x.ai/v1/chat/completions"
            headers = {"Authorization": f"Bearer {settings.GROK_API_KEY}"}
            payload = {
                "model": "grok-2-1212",
                "messages": [{"role": "user", "content": user_content}]
            }
            response = requests.post(url, headers=headers, json=payload, timeout=30)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]

        elif provider == "ollama":
            base_url = settings.OLLAMA_BASE_URL.strip().rstrip("/")
            if not base_url:
                raise ValueError("OLLAMA_BASE_URL is not configured.")
            url = f"{base_url}/api/chat"
            headers = {"ngrok-skip-browser-warning": "true"}
            if settings.OLLAMA_API_KEY:
                headers["Authorization"] = f"Bearer {settings.OLLAMA_API_KEY.strip()}"
            payload = {
                "model": settings.OLLAMA_MODEL,
                "messages": [{"role": "user", "content": user_content}],
                "stream": False,
            }
            response = requests.post(url, headers=headers, json=payload, timeout=45)
            response.raise_for_status()
            data = response.json()
            return data.get("message", {}).get("content") or data.get("response", "")

        elif provider == "bedrock":
            import json
            try:
                import boto3
            except ImportError as exc:
                raise RuntimeError(
                    "AWS Bedrock requires the optional 'boto3' package, which is excluded from "
                    "Vercel serverless deployments to stay under the 500 MB bundle limit."
                ) from exc
            client = boto3.client("bedrock-runtime", region_name="us-east-1")
            model_id = "meta.llama3-70b-instruct-v1:0"
            payload = {
                "prompt": f"{user_content}\n\nAnswer:",
                "max_gen_len": 512,
                "temperature": 0.5,
                "top_p": 0.9
            }
            response = client.invoke_model(
                modelId=model_id,
                body=json.dumps(payload)
            )
            response_body = json.loads(response["body"].read())
            return response_body.get("generation", "No response generated.")

        else:
            # ✅ FIX: Gemini returns 'candidates', NOT 'contents'
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-1.5-flash:generateContent?key={settings.GOOGLE_API_KEY}"
            )
            payload = {
                "contents": [{"parts": [{"text": user_content}]}]
            }
            response = requests.post(url, json=payload, timeout=30)
            response.raise_for_status()
            data = response.json()

            # Gemini response structure: data["candidates"][0]["content"]["parts"][0]["text"]
            candidates = data.get("candidates", [])
            if not candidates:
                raise ValueError(f"Gemini returned no candidates. Full response: {data}")
            return candidates[0]["content"]["parts"][0]["text"]

generator_agent = GeneratorAgent()
