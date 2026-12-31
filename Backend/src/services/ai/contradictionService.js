import { extractStructuredHintsFromText } from './aiService.js';

/**
 * Deterministic contradiction detection engine.
 * Preserves ALL source observations, links both IDs to each Conflict record,
 * and generates adaptive clarification prompts. Never silently resolves conflicts.
 */

function normalizeValues(obs) {
  const fromStructured = obs?.structuredData && typeof obs.structuredData === 'object'
    ? obs.structuredData
    : {};
  const fromText = extractStructuredHintsFromText(obs?.extractedText || '');
  return { ...fromText, ...fromStructured };
}

function buildSerialClarificationPrompt(valA, valB) {
  return `Conflicting serial number endings detected ("${valA}" vs "${valB}"). Capture a clear close-up photograph of the equipment nameplate or confirm the exact serial number.`;
}

function buildMeasurementClarificationPrompt(field, valA, valB) {
  return `Conflicting ${field} readings detected (${valA} vs ${valB}). Capture a clear gauge/meter photo or confirm the verified measurement.`;
}

/**
 * Pure conflict detector over an array of Observation documents/objects.
 * Each observation may contain: { _id, evidenceId, serviceRequestId, checklistItemId, sourceType, extractedText, structuredData }
 */
export function detectContradictions(observations = []) {
  const conflicts = [];
  const seenPairs = new Set();

  for (let i = 0; i < observations.length; i += 1) {
    for (let j = i + 1; j < observations.length; j += 1) {
      const obsA = observations[i];
      const obsB = observations[j];

      const valsA = normalizeValues(obsA);
      const valsB = normalizeValues(obsB);

      const obsIdA = String(obsA._id || obsA.id || `obs-${i}`);
      const obsIdB = String(obsB._id || obsB.id || `obs-${j}`);

      // 1. Serial number ending mismatch (e.g. Voice: "4521" vs OCR: "4527")
      const endA = valsA.serialNumberEnding
        ? String(valsA.serialNumberEnding).toUpperCase()
        : valsA.serialNumber
        ? String(valsA.serialNumber).toUpperCase().slice(-4)
        : null;
      const endB = valsB.serialNumberEnding
        ? String(valsB.serialNumberEnding).toUpperCase()
        : valsB.serialNumber
        ? String(valsB.serialNumber).toUpperCase().slice(-4)
        : null;

      if (endA && endB && endA !== endB) {
        const key = `serial:${[obsIdA, obsIdB].sort().join(':')}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          conflicts.push({
            serviceRequestId: obsA.serviceRequestId || obsB.serviceRequestId,
            checklistItemId: obsA.checklistItemId || obsB.checklistItemId || null,
            observationIds: [obsA._id, obsB._id].filter(Boolean),
            sourceEvidenceIds: [obsA.evidenceId, obsB.evidenceId].filter(Boolean),
            conflictType: 'value_mismatch',
            field: 'serialNumberEnding',
            values: [
              { observationId: obsIdA, sourceType: obsA.sourceType, value: endA },
              { observationId: obsIdB, sourceType: obsB.sourceType, value: endB },
            ],
            description: `Serial number ending mismatch: ${obsA.sourceType} reported "${endA}" while ${obsB.sourceType} reported "${endB}".`,
            clarificationPrompt: buildSerialClarificationPrompt(endA, endB),
            requiresClarification: true,
            resolutionStatus: 'open',
          });
        }
      }

      // 2. Numeric measurement mismatches (temperature, voltage, pressure)
      const numericFields = [
        { key: 'temperatureC', label: 'temperature (°C)', tolerance: 2 },
        { key: 'voltageV', label: 'voltage (V)', tolerance: 5 },
        { key: 'pressurePsi', label: 'pressure (PSI)', tolerance: 3 },
      ];

      for (const { key, label, tolerance } of numericFields) {
        const numA = Number(valsA[key]);
        const numB = Number(valsB[key]);
        if (
          valsA[key] !== null &&
          valsA[key] !== undefined &&
          valsB[key] !== null &&
          valsB[key] !== undefined &&
          Number.isFinite(numA) &&
          Number.isFinite(numB) &&
          Math.abs(numA - numB) > tolerance
        ) {
          const pairKey = `${key}:${[obsIdA, obsIdB].sort().join(':')}`;
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            conflicts.push({
              serviceRequestId: obsA.serviceRequestId || obsB.serviceRequestId,
              checklistItemId: obsA.checklistItemId || obsB.checklistItemId || null,
              observationIds: [obsA._id, obsB._id].filter(Boolean),
              sourceEvidenceIds: [obsA.evidenceId, obsB.evidenceId].filter(Boolean),
              conflictType: 'claim_vs_reading',
              field: key,
              values: [
                { observationId: obsIdA, sourceType: obsA.sourceType, value: numA },
                { observationId: obsIdB, sourceType: obsB.sourceType, value: numB },
              ],
              description: `${label} mismatch: ${obsA.sourceType} reported ${numA} while ${obsB.sourceType} reported ${numB} (tolerance ±${tolerance}).`,
              clarificationPrompt: buildMeasurementClarificationPrompt(label, numA, numB),
              requiresClarification: true,
              resolutionStatus: 'open',
            });
          }
        }
      }
    }
  }

  return conflicts;
}

/**
 * Generates adaptive clarification prompts for missing evidence items.
 */
export function buildMissingEvidencePrompts(missingItems = []) {
  return missingItems.map((item) => ({
    checklistItemId: item.itemId,
    title: item.title,
    requiredEvidenceTypes: item.requiredEvidenceTypes || [],
    prompt: `Missing mandatory proof for "${item.title}". Please capture ${(item.requiredEvidenceTypes || ['evidence']).join(' or ')} or record a documented exception reason.`,
  }));
}

export const contradictionService = {
  detectContradictions,
  buildMissingEvidencePrompts,
};
