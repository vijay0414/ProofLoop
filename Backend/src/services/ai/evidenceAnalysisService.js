import { env } from '../../config/env.js';
import {
  Conflict,
  Evidence,
  Observation,
  ServiceRequest,
  ServiceTemplate,
} from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { findMissingMandatoryEvidence } from '../report.service.js';
import { aiService } from './aiService.js';
import { speechService } from './speechService.js';
import { ocrService } from './ocrService.js';
import { visionService } from './visionService.js';
import { contradictionService } from './contradictionService.js';

function getActiveModelVersion(kind = 'vision') {
  const provider = aiService.getActiveAIProvider();
  if (provider === 'groq') return kind === 'speech' ? env.GROQ_SPEECH_MODEL : env.GROQ_VISION_MODEL;
  if (provider === 'gemini') return env.GEMINI_MODEL;
  return kind === 'speech' ? env.OPENAI_SPEECH_MODEL : env.OPENAI_VISION_MODEL;
}

/**
 * Orchestrates multimodal evidence analysis while preserving original Evidence immutability.
 * Stores AI outputs exclusively in separate Observation and Conflict documents.
 */
export const evidenceAnalysisService = {
  /**
   * Analyzes a single Evidence record according to its fileType.
   */
  async analyzeEvidenceById(evidenceId, actor) {
    const evidence = await Evidence.findById(evidenceId);
    if (!evidence) {
      throw new ApiError(404, 'Evidence record not found', 'EVIDENCE_NOT_FOUND');
    }

    const request = await ServiceRequest.findById(evidence.serviceRequestId).select('technicianId');
    if (
      actor?.role === 'technician' &&
      (!request || String(request.technicianId) !== String(actor._id))
    ) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }

    evidence.processingStatus = 'processing';
    await evidence.save();

    const createdObservations = [];
    const results = [];

    try {
      if (evidence.fileType === 'audio') {
        const transcriptOutput = await speechService.transcribeFromUrl(evidence.fileUrl, {
          fileName: evidence.originalFileName,
          mimeType: evidence.mimeType || 'audio/webm',
          sourceEvidenceId: evidence.evidenceId || evidence._id.toString(),
        });

        const obs = await Observation.create({
          evidenceId: evidence._id,
          serviceRequestId: evidence.serviceRequestId,
          sourceType: 'audio_transcript',
          extractedText: transcriptOutput.observation,
          structuredData: transcriptOutput.extractedValues,
          confidence: transcriptOutput.confidence,
          verificationStatus: transcriptOutput.requiresClarification ? 'flagged' : 'pending',
          modelVersion: getActiveModelVersion('speech'),
        });
        createdObservations.push(obs);
        results.push(transcriptOutput);
      } else if (evidence.fileType === 'image') {
        const [ocrResult, visionResult] = await Promise.allSettled([
          ocrService.extractTextFromImageUrl(evidence.fileUrl, {
            sourceEvidenceId: evidence.evidenceId || evidence._id.toString(),
            promptHint: evidence.description,
          }),
          visionService.analyzeImageUrl(evidence.fileUrl, {
            sourceEvidenceId: evidence.evidenceId || evidence._id.toString(),
            checklistContext: evidence.description,
          }),
        ]);

        if (ocrResult.status === 'fulfilled') {
          const ocrOutput = ocrResult.value;
          const obs = await Observation.create({
            evidenceId: evidence._id,
            serviceRequestId: evidence.serviceRequestId,
            sourceType: 'image_ocr',
            extractedText: ocrOutput.observation,
            structuredData: ocrOutput.extractedValues,
            confidence: ocrOutput.confidence,
            verificationStatus: ocrOutput.requiresClarification ? 'flagged' : 'pending',
            modelVersion: getActiveModelVersion('vision'),
          });
          createdObservations.push(obs);
          results.push(ocrOutput);
        }

        if (visionResult.status === 'fulfilled') {
          const visOutput = visionResult.value;
          const obs = await Observation.create({
            evidenceId: evidence._id,
            serviceRequestId: evidence.serviceRequestId,
            sourceType: 'vision_analysis',
            extractedText: visOutput.observation,
            structuredData: visOutput.extractedValues,
            confidence: visOutput.confidence,
            verificationStatus: visOutput.requiresClarification ? 'flagged' : 'pending',
            modelVersion: getActiveModelVersion('vision'),
          });
          createdObservations.push(obs);
          results.push(visOutput);
        }

        if (createdObservations.length === 0) {
          const reason = ocrResult.reason || visionResult.reason;
          throw reason || new ApiError(502, 'Image analysis failed', 'AI_ANALYSIS_FAILED');
        }
      } else {
        throw new ApiError(
          400,
          `Automated AI extraction is not supported for fileType '${evidence.fileType}'`,
          'UNSUPPORTED_ANALYSIS_TYPE'
        );
      }

      evidence.processingStatus = 'processed';
      await evidence.save();

      // Run contradiction check across all observations for this request
      const conflictSummary = await this.detectAndPersistConflicts(evidence.serviceRequestId);

      return {
        evidenceId: evidence._id,
        evidenceCode: evidence.evidenceId,
        processingStatus: evidence.processingStatus,
        outputs: results,
        observationsCreated: createdObservations.length,
        conflictsDetected: conflictSummary.newConflicts.length,
        clarificationPrompts: conflictSummary.clarificationPrompts,
      };
    } catch (error) {
      console.error('[evidence-analysis] Failed', {
        evidenceId: String(evidence._id),
        model: getActiveModelVersion(evidence.fileType === 'audio' ? 'speech' : 'vision'),
        code: error?.code || 'UNKNOWN',
        message: error?.message,
      });
      evidence.processingStatus = 'failed';
      await evidence.save();
      throw error;
    }
  },

  /**
   * Detects contradictions across all observations for a ServiceRequest
   * and persists Conflict records without silently resolving any of them.
   */
  async detectAndPersistConflicts(serviceRequestId) {
    const [observations, request, evidenceList] = await Promise.all([
      Observation.find({ serviceRequestId }).sort({ createdAt: 1 }),
      ServiceRequest.findById(serviceRequestId).select('templateId'),
      Evidence.find({ serviceRequestId }).select('checklistItemId'),
    ]);

    const detected = contradictionService.detectContradictions(observations);
    const newConflicts = [];

    for (const candidate of detected) {
      // Avoid duplicating an identical open conflict between the exact same observation IDs
      const existing = await Conflict.findOne({
        serviceRequestId,
        conflictType: candidate.conflictType,
        observationIds: { $all: candidate.observationIds, $size: candidate.observationIds.length },
      });

      if (!existing) {
        const conflict = await Conflict.create({
          serviceRequestId,
          checklistItemId: candidate.checklistItemId,
          observationIds: candidate.observationIds,
          conflictType: candidate.conflictType,
          description: `${candidate.description} Clarification: ${candidate.clarificationPrompt}`,
          resolutionStatus: 'open',
        });
        newConflicts.push(conflict);
      }
    }

    let missingEvidencePrompts = [];
    if (request?.templateId) {
      const template = await ServiceTemplate.findById(request.templateId);
      if (template) {
        const missing = findMissingMandatoryEvidence(template.checklistItems, evidenceList, []);
        missingEvidencePrompts = contradictionService.buildMissingEvidencePrompts(missing);
      }
    }

    return {
      totalObservationsChecked: observations.length,
      totalConflictsDetected: detected.length,
      newConflicts,
      clarificationPrompts: detected.map((d) => ({
        field: d.field,
        checklistItemId: d.checklistItemId,
        prompt: d.clarificationPrompt,
        observationIds: d.observationIds,
      })),
      missingEvidencePrompts,
    };
  },
};
