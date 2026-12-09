# Bayan Studio v6.2 — Microsoft Azure AI Speech F0 vs. Azure AI Foundry Report

**Report Date:** 2026-12-09  
**Azure Speech F0 Production Status:** **`standby_unconfigured` (NOT activated)**  
**Azure AI Foundry Production Status:** **`excluded / disabled` (PAYG — NOT activated)**

---

## 1. Critical Distinction: Azure Speech F0 vs. Azure AI Foundry

Do **not** confuse these two separate Microsoft Azure resource types:

| Attribute | Azure AI Speech (**Free F0 SKU**) | Microsoft Azure AI Foundry / Azure AI Services |
|---|---|---|
| **Recurring Free Allocation** | **YES — Permanent Free F0:** `5 audio hours/month` real-time STT + `5 audio hours/month` real-time Speech Translation (SDK only). | **NO permanent recurring free LLM/Whisper deployment tier** — serverless model deployments (GPT-4o, Whisper, Llama, etc.) are **Pay-As-You-Go** per token/hour (outside temporary trial/student credits). |
| **Concurrency & Batch Limits** | Strictly **1 concurrent request**; **NO batch transcription** in F0 (Batch requires paid S0). | Requires dedicated Resource Endpoint URL (`https://<resource>.services.ai.azure.com`) + active Model Deployment Name. |
| **What Our Live Probe Found (2026-12-09)** | The Speech key provided did **not** authenticate on STS (`/sts/v1.0/issueToken`) across any of **53 global Azure regions** (`NO_STS_REGION_MATCHED` — key is revoked, deleted, inactive, or restricted to a custom domain/private endpoint). | The separate Foundry key authenticated on `westus3` STS (`HTTP 200`), confirming an active multi-service resource in `westus3`. **Zero inference calls were made** so zero PAYG billing could occur. |
| **Bayan Studio v6.2 Decision** | **Adapter ready & hardened** (`worker/src/providers/azureSpeech.ts`: `1`-concurrent-request lock, `<=60 s` PCM WAV/OGG REST with `format=detailed` word timestamps, `16,500 s/mo` safety cap). Kept **`standby_unconfigured`** until an active F0 key + exact region are supplied. | **Explicitly excluded from public production** in `worker/src/index.ts` under strict `$0` / zero-PAYG policy. |

---

## 2. Payment Commitment Warning (Read Before Creating an Azure Resource)

- **Standard Azure Free Account:** Microsoft requires a **credit or debit card for identity verification** when opening a standard Azure account, even if you only create a Free F0 Speech resource. If you do not want to attach any payment method, **stop here** — Bayan Studio already has **~578 translated audio minutes/day (`~17,350 min/month`)** of recurring zero-card free capacity via **Groq + Cloudflare Workers AI**.
- **Azure for Students (No Card Required):** Eligible university students (with a verified institutional email or GitHub Student Pack) can open an **Azure for Students** subscription without a credit card and create a **Free F0** Speech resource inside it.

---

## 3. Exact Steps to Locate or Create a Genuine Azure Speech F0 Resource (Optional)

If you already have an Azure for Students or existing Azure subscription and want to activate Azure Speech F0 as your tertiary monthly recurring backup (`+275 min/month`):

1. Open [portal.azure.com](https://portal.azure.com/) and search for **`Speech services`** (choose **Speech**, **NOT** *Azure AI Foundry* and **NOT** *Azure OpenAI*).
2. Open your Speech resource (or click **Create**):
   - Under **Pricing tier**, verify it is set strictly to **`Free F0`** (5 audio hours/month free, 1 concurrent request). **NEVER select Standard S0.**
   - Choose a standard public region (e.g., `southeastasia`, `centralindia`, `eastus`, or `westus3`).
3. In the left sidebar of that Speech resource, click **Resource Management → Keys and Endpoint**.
4. Note ONLY:
   - **`KEY 1`** (your `AZURE_SPEECH_KEY`)
   - **`Location/Region`** (exact lowercase string such as `eastus` or `southeastasia` — your `AZURE_SPEECH_REGION`)
5. Bind both securely in your local **Windows PowerShell** terminal (zero code redeploy required — Worker `v6.2.0` activates Azure Speech F0 automatically):

```powershell
Set-Location "c:\Shuv\Antigravity\Video editing\projects\captions-ai-translator\worker"

npx wrangler secret put AZURE_SPEECH_KEY
# Wait for "Enter a secret value:", paste KEY 1, press Enter

npx wrangler secret put AZURE_SPEECH_REGION
# Wait for "Enter a secret value:", type exact lowercase region (e.g. eastus), press Enter
```

6. Verify live activation via:
   - `GET https://bayan-studio-api.bayan-studio.workers.dev/v1/providers` -> confirm `azure_speech_f0` shows `configured: true`, `live_active: true`, `status: "ready"`.
   - Test a short `<=60 s` 16 kHz mono `.wav` clip with `preferred_provider=azure` to verify real F0 transcription + word timestamps without touching S0.
