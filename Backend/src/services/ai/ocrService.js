import {
  extractStructuredHintsFromText,
  generateStructuredExtraction,
} from './aiService.js';

const OCR_SYSTEM_PROMPT = `You are ProofLoop's strict OCR extraction engine for field service evidence.
Extract ONLY text, labels, error codes, serial numbers, and numeric measurements visibly present in the image.
Rules:
- Never fabricate or guess illegible characters or missing measurements.
- Report illegible or blurry text in "uncertainty".
- Return strictly valid JSON matching:
{
  "observation": "verbatim extracted text summary",
  "extractedValues": { "serialNumber": "", "serialNumberEnding": "", "errorCode": "", "temperatureC": null, "voltageV": null, "pressurePsi": null },
  "sourceEvidenceId": "",
  "confidence": 0.0,
  "uncertainty": [],
  "warnings": [],
  "requiresClarification": false
}`;

/**
 * OCR extraction service for appliance nameplates, serial stickers, error displays, and gauges.
 */
export const ocrService = {
  async extractTextFromImageUrl(imageUrl, { sourceEvidenceId = '', promptHint = '' } = {}) {
    const result = await generateStructuredExtraction({
      systemPrompt: OCR_SYSTEM_PROMPT,
      sourceEvidenceId,
      userContent: [
        {
          type: 'text',
          text: `Extract all visible text, serial numbers, error codes, and gauge readings from this image.${promptHint ? ` Context: ${promptHint}` : ''}`,
        },
        {
          type: 'image_url',
          image_url: { url: imageUrl },
        },
      ],
    });

    // Augment with deterministic pattern extraction without overwriting explicit model values
    const deterministic = extractStructuredHintsFromText(result.observation);
    return {
      ...result,
      extractedValues: {
        ...deterministic,
        ...result.extractedValues,
      },
    };
  },
};
