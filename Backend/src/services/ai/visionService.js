import { generateStructuredExtraction } from './aiService.js';

const VISION_SYSTEM_PROMPT = `You are ProofLoop's evidence-first visual inspection assistant.
Describe only objectively visible conditions in the photograph (e.g., dust buildup, water stain, corrosion, bent fins, disconnected wire, ice formation).
Strict Rules:
- Never invent repair activities that are not visibly documented.
- Never fabricate measurements that are not readable.
- Never certify electrical/mechanical safety or declare a repair successful.
- Flag blurry, dark, or obstructed photos with requiresClarification: true.
- Return strictly valid JSON matching:
{
  "observation": "objective visual description",
  "extractedValues": { "component": "", "visibleCondition": "", "defectIndicators": [] },
  "sourceEvidenceId": "",
  "confidence": 0.0,
  "uncertainty": [],
  "warnings": [],
  "requiresClarification": false
}`;

/**
 * Image understanding service for technician field inspection photographs.
 */
export const visionService = {
  async analyzeImageUrl(imageUrl, { sourceEvidenceId = '', checklistContext = '' } = {}) {
    return generateStructuredExtraction({
      systemPrompt: VISION_SYSTEM_PROMPT,
      sourceEvidenceId,
      userContent: [
        {
          type: 'text',
          text: `Analyze this field service inspection photo objectively.${checklistContext ? ` Checklist context: ${checklistContext}` : ''}`,
        },
        {
          type: 'image_url',
          image_url: { url: imageUrl },
        },
      ],
    });
  },
};
