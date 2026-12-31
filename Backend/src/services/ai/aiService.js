import { z } from 'zod';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

/**
 * Canonical validated AI output schema required across ProofLoop.
 */
export const aiObservationOutputSchema = z.object({
  observation: z.string().default(''),
  extractedValues: z.record(z.any()).default({}),
  sourceEvidenceId: z.string().default(''),
  confidence: z.number().min(0).max(1).default(0),
  uncertainty: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  requiresClarification: z.boolean().default(false),
});

const UNSAFE_CERTIFICATION_PATTERNS = [
  /\bguaranteed safe\b/i,
  /\bcertified safe\b/i,
  /\b100%\s*safe\b/i,
  /\bfully certified\b/i,
];

/**
 * Executes fetch with an AbortController timeout so slow AI providers never hang requests.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = env.AI_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiError(504, `AI provider request timed out after ${timeoutMs}ms`, 'AI_TIMEOUT');
    }
    throw new ApiError(502, `AI provider network error: ${error.message}`, 'AI_PROVIDER_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns the active AI provider based on configured backend env keys.
 */
export function getActiveAIProvider() {
  if (env.GROQ_API_KEY) return 'groq';
  if (env.GEMINI_API_KEY) return 'gemini';
  if (env.OPENAI_API_KEY) return 'openai';
  return null;
}

/**
 * Validates and sanitizes any raw model response into the strict ProofLoop AI JSON contract.
 * Adds warnings if confidence is low or if text attempts to auto-certify safety.
 */
export function validateAIOutput(rawOutput, fallbackSourceEvidenceId = '') {
  const parsed = aiObservationOutputSchema.safeParse({
    ...rawOutput,
    sourceEvidenceId: rawOutput?.sourceEvidenceId || String(fallbackSourceEvidenceId || ''),
  });

  if (!parsed.success) {
    throw new ApiError(
      502,
      'AI provider returned an invalid structured response',
      'AI_INVALID_RESPONSE',
      parsed.error.flatten().fieldErrors
    );
  }

  const output = { ...parsed.data };
  const warnings = [...output.warnings];

  // Guardrail: never treat confidence as proof
  if (output.confidence < 0.7 && !output.requiresClarification) {
    output.requiresClarification = true;
    warnings.push('Low model confidence (< 0.70); human verification required.');
  }

  // Guardrail: never automatically certify safety or repair completion
  for (const rx of UNSAFE_CERTIFICATION_PATTERNS) {
    if (rx.test(output.observation)) {
      warnings.push('AI cannot certify safety or successful repair; requires qualified human review.');
      output.requiresClarification = true;
      break;
    }
  }

  output.warnings = [...new Set(warnings)];
  return output;
}

/**
 * Fetches remote media URL as base64 + mimeType for Gemini inlineData calls.
 */
export async function fetchMediaAsInlineData(url, fallbackMimeType = 'image/jpeg') {
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new ApiError(502, `Failed to fetch media URL (HTTP ${res.status})`, 'MEDIA_FETCH_FAILED');
  }
  const mimeType = (res.headers.get('content-type') || fallbackMimeType).split(';')[0].trim();
  const buffer = Buffer.from(await res.arrayBuffer());
  return {
    mimeType,
    data: buffer.toString('base64'),
  };
}

/**
 * Low-level call to Google Gemini generateContent REST API using backend GEMINI_API_KEY.
 */
export async function callGeminiGenerateContent({
  systemPrompt,
  parts,
  expectJson = true,
  model = env.GEMINI_MODEL,
}) {
  if (!env.GEMINI_API_KEY) {
    throw new ApiError(
      503,
      'Google Gemini API key is not configured. Set GEMINI_API_KEY in Backend/.env.',
      'AI_PROVIDER_UNCONFIGURED'
    );
  }

  const normalizedModel = String(model || env.GEMINI_MODEL || 'gemini-3.8-flash')
    .trim()
    .replace(/^models\//, '');
  const apiVersion = 'v1beta';
  const endpointPath = `https://generativelanguage.googleapis.com/${apiVersion}/models/${encodeURIComponent(normalizedModel)}:generateContent`;
  const endpoint = `${endpointPath}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const body = {
    ...(systemPrompt ? { system_instruction: { parts: [{ text: systemPrompt }] } } : {}),
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0,
      ...(expectJson ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let googleMessage = errText.slice(0, 300);
    try {
      const parsedErr = JSON.parse(errText);
      if (parsedErr?.error?.message) googleMessage = parsedErr.error.message;
    } catch {
      // keep raw snippet
    }

    // Safe diagnostic log (never logs API key or secret)
    console.error('[gemini] Request failed', {
      model: normalizedModel,
      apiVersion,
      endpoint: endpointPath,
      httpStatus: response.status,
      message: googleMessage,
    });

    if (response.status === 404) {
      throw new ApiError(
        502,
        `Google Gemini model '${normalizedModel}' is unavailable (HTTP 404): ${googleMessage}`,
        'AI_MODEL_NOT_FOUND'
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(
        502,
        `Google Gemini authentication failed (HTTP ${response.status}). Check GEMINI_API_KEY permissions.`,
        'AI_AUTH_ERROR'
      );
    }
    if (response.status === 429) {
      throw new ApiError(
        429,
        `Google Gemini quota or rate limit exceeded (HTTP 429): ${googleMessage}`,
        'AI_RATE_LIMITED'
      );
    }
    if (response.status === 503) {
      throw new ApiError(
        503,
        `Google Gemini model '${normalizedModel}' is temporarily experiencing high demand (HTTP 503). Please retry shortly or switch GEMINI_MODEL.`,
        'AI_TEMPORARILY_UNAVAILABLE'
      );
    }

    throw new ApiError(
      502,
      `Google Gemini returned HTTP ${response.status}: ${googleMessage}`,
      'AI_PROVIDER_ERROR'
    );
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return text;
}

/**
 * Structured extraction supporting Google Gemini (default when GEMINI_API_KEY is set)
 * and OpenAI fallback.
 */
export async function generateStructuredExtraction({
  systemPrompt,
  userContent,
  imageUrl = null,
  sourceEvidenceId = '',
  model = env.OPENAI_VISION_MODEL,
}) {
  const provider = getActiveAIProvider();

  if (!provider) {
    throw new ApiError(
      503,
      'AI service is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in Backend/.env.',
      'AI_PROVIDER_UNCONFIGURED'
    );
  }

  let rawText = '';

  if (provider === 'groq') {
    const resolvedImageUrl =
      imageUrl ||
      (Array.isArray(userContent)
        ? userContent.find((c) => c.type === 'image_url')?.image_url?.url
        : null);

    const textPrompt = Array.isArray(userContent)
      ? userContent.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
      : String(userContent || '');

    const groqModel = resolvedImageUrl
      ? env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b'
      : env.GROQ_MODEL || 'openai/gpt-oss-20b';

    // Prefer secure backend base64 data URL for images so private/signed Cloudinary URLs always work
    let messageContent = textPrompt;
    if (resolvedImageUrl) {
      let imagePayloadUrl = resolvedImageUrl;
      try {
        const inlineData = await fetchMediaAsInlineData(resolvedImageUrl, 'image/jpeg');
        imagePayloadUrl = `data:${inlineData.mimeType};base64,${inlineData.data}`;
      } catch {
        // Fallback to direct URL if backend fetch failed
      }
      messageContent = [
        { type: 'text', text: textPrompt || 'Analyze this inspection photograph objectively.' },
        { type: 'image_url', image_url: { url: imagePayloadUrl } },
      ];
    }

    const response = await fetchWithTimeout(`${env.GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: groqModel,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${systemPrompt}\nAlways respond with a single JSON object (not an array).`,
          },
          { role: 'user', content: messageContent },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      let msg = errText.slice(0, 300);
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.error?.message) msg = parsed.error.message;
      } catch {
        // keep snippet
      }
      console.error('[groq] Request failed', {
        model: groqModel,
        httpStatus: response.status,
        message: msg,
      });
      throw new ApiError(
        response.status === 429 ? 429 : 502,
        `Groq (${groqModel}) returned HTTP ${response.status}: ${msg}`,
        'AI_PROVIDER_ERROR'
      );
    }

    const data = await response.json();
    rawText = data?.choices?.[0]?.message?.content || '';
  } else if (provider === 'gemini') {
    const parts = [];
    const textPrompt = Array.isArray(userContent)
      ? userContent.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
      : String(userContent || '');

    if (textPrompt) parts.push({ text: textPrompt });

    const resolvedImageUrl =
      imageUrl ||
      (Array.isArray(userContent)
        ? userContent.find((c) => c.type === 'image_url')?.image_url?.url
        : null);

    if (resolvedImageUrl) {
      const inlineData = await fetchMediaAsInlineData(resolvedImageUrl, 'image/jpeg');
      parts.push({ inline_data: inlineData });
    }

    rawText = await callGeminiGenerateContent({
      systemPrompt,
      parts,
      expectJson: true,
    });
  } else {
    const response = await fetchWithTimeout(`${env.OPENAI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new ApiError(
        502,
        `AI provider returned HTTP ${response.status}`,
        'AI_PROVIDER_ERROR',
        errText.slice(0, 300)
      );
    }

    const data = await response.json();
    rawText = data?.choices?.[0]?.message?.content || '';
  }

  let json;
  try {
    const cleaned = String(rawText || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');
    json = JSON.parse(cleaned);
    // Normalize array responses cleanly into a single structured observation object
    if (Array.isArray(json)) {
      const items = json.filter((it) => it && typeof it === 'object');
      const observations = items.map((it) => it.observation).filter(Boolean);
      const maxConf = items.reduce((m, it) => Math.max(m, Number(it.confidence) || 0), 0);
      const mergedValues = Object.assign({}, ...items.map((it) => (it.extractedValues && typeof it.extractedValues === 'object' ? it.extractedValues : {})));
      json = {
        observation: observations.join(' '),
        extractedValues: mergedValues,
        sourceEvidenceId: sourceEvidenceId || '',
        confidence: Math.min(1, Math.max(0, maxConf)),
        uncertainty: items.flatMap((it) => (Array.isArray(it.uncertainty) ? it.uncertainty : [])),
        warnings: items.flatMap((it) => (Array.isArray(it.warnings) ? it.warnings : [])),
        requiresClarification: items.some((it) => Boolean(it.requiresClarification)),
      };
    }
  } catch {
    throw new ApiError(502, 'AI provider returned non-JSON content', 'AI_INVALID_RESPONSE');
  }

  return validateAIOutput(json, sourceEvidenceId);
}

/**
 * Deterministic serial/value extractor for structured field text (no fabrication).
 */
export function extractStructuredHintsFromText(text = '') {
  const extracted = {};
  const source = String(text || '');

  const serialEndingMatch = source.match(/serial(?:\s+number)?\s+(?:ends?\s+with|ending\s+in)\s*[:#]?\s*([A-Z0-9-]{3,})/i);
  if (serialEndingMatch) {
    extracted.serialNumberEnding = serialEndingMatch[1].toUpperCase();
  }

  const serialFullMatch = source.match(/(?:serial(?:\s+number)?|s\/n)\s*[:#]\s*([A-Z0-9-]{4,})/i);
  if (serialFullMatch && !extracted.serialNumberEnding) {
    extracted.serialNumber = serialFullMatch[1].toUpperCase();
    extracted.serialNumberEnding = extracted.serialNumber.slice(-4);
  }

  const tempMatch = source.match(/(-?\d+(?:\.\d+)?)\s*(?:°\s*C|\bdeg(?:rees)?\s*C\b)/i);
  if (tempMatch) {
    extracted.temperatureC = Number(tempMatch[1]);
  }

  const voltMatch = source.match(/(\d+(?:\.\d+)?)\s*(?:V|volts?)\b/i);
  if (voltMatch) {
    extracted.voltageV = Number(voltMatch[1]);
  }

  const psiMatch = source.match(/(\d+(?:\.\d+)?)\s*PSI\b/i);
  if (psiMatch) {
    extracted.pressurePsi = Number(psiMatch[1]);
  }

  return extracted;
}

export const aiService = {
  aiObservationOutputSchema,
  fetchWithTimeout,
  getActiveAIProvider,
  fetchMediaAsInlineData,
  callGeminiGenerateContent,
  validateAIOutput,
  generateStructuredExtraction,
  extractStructuredHintsFromText,
};
