import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  callGeminiGenerateContent,
  extractStructuredHintsFromText,
  fetchWithTimeout,
  getActiveAIProvider,
  validateAIOutput,
} from './aiService.js';

/**
 * Speech-to-Text service supporting Google Gemini multimodal audio (default when GEMINI_API_KEY is set)
 * and OpenAI Whisper fallback. Never fabricates transcripts when unconfigured.
 */
export const speechService = {
  async transcribeAudioBuffer(audioBuffer, { fileName = 'note.webm', mimeType = 'audio/webm', sourceEvidenceId = '' } = {}) {
    const provider = getActiveAIProvider();
    if (!provider) {
      throw new ApiError(
        503,
        'Speech-to-text provider is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in Backend/.env.',
        'AI_PROVIDER_UNCONFIGURED'
      );
    }

    if (!audioBuffer || audioBuffer.length === 0) {
      throw new ApiError(400, 'Audio buffer is empty', 'EMPTY_AUDIO');
    }

    let transcript = '';

    if (provider === 'groq') {
      const formData = new FormData();
      formData.append('model', env.GROQ_SPEECH_MODEL);
      formData.append('file', new Blob([audioBuffer], { type: mimeType }), fileName);

      const response = await fetchWithTimeout(`${env.GROQ_BASE_URL}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        console.error('[groq-speech] Request failed', {
          model: env.GROQ_SPEECH_MODEL,
          httpStatus: response.status,
        });
        throw new ApiError(
          502,
          `Groq speech-to-text returned HTTP ${response.status}`,
          'AI_PROVIDER_ERROR',
          errText.slice(0, 300)
        );
      }

      const data = await response.json();
      transcript = String(data?.text || '').trim();
    } else if (provider === 'gemini') {
      const rawText = await callGeminiGenerateContent({
        systemPrompt:
          'Transcribe the audio verbatim. Output only the spoken transcript text. If nothing audible is present, output an empty string.',
        parts: [
          { text: 'Transcribe this technician voice note accurately.' },
          {
            inline_data: {
              mimeType: mimeType.split(';')[0].trim(),
              data: audioBuffer.toString('base64'),
            },
          },
        ],
        expectJson: false,
      });
      transcript = String(rawText || '').trim();
    } else {
      const formData = new FormData();
      formData.append('model', env.OPENAI_SPEECH_MODEL);
      formData.append('file', new Blob([audioBuffer], { type: mimeType }), fileName);

      const response = await fetchWithTimeout(`${env.OPENAI_BASE_URL}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new ApiError(
          502,
          `Speech-to-text provider returned HTTP ${response.status}`,
          'AI_PROVIDER_ERROR',
          errText.slice(0, 300)
        );
      }

      const data = await response.json();
      transcript = String(data?.text || '').trim();
    }

    const extractedValues = extractStructuredHintsFromText(transcript);

    return validateAIOutput(
      {
        observation: transcript,
        extractedValues,
        sourceEvidenceId: String(sourceEvidenceId || ''),
        confidence: transcript ? 0.85 : 0,
        uncertainty: transcript ? [] : ['No audible speech detected in recording.'],
        warnings: [],
        requiresClarification: !transcript,
      },
      sourceEvidenceId
    );
  },

  async transcribeFromUrl(audioUrl, { fileName = 'note.webm', mimeType = 'audio/webm', sourceEvidenceId = '' } = {}) {
    if (!getActiveAIProvider()) {
      throw new ApiError(
        503,
        'Speech-to-text provider is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in Backend/.env.',
        'AI_PROVIDER_UNCONFIGURED'
      );
    }

    const mediaRes = await fetchWithTimeout(audioUrl);
    if (!mediaRes.ok) {
      throw new ApiError(502, `Failed to fetch audio media (HTTP ${mediaRes.status})`, 'MEDIA_FETCH_FAILED');
    }

    const arrayBuffer = await mediaRes.arrayBuffer();
    return this.transcribeAudioBuffer(Buffer.from(arrayBuffer), {
      fileName,
      mimeType,
      sourceEvidenceId,
    });
  },
};
