import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Mic,
  RefreshCw,
  Square,
  SwitchCamera,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Badge, Button } from '../ui';
import { evidenceService } from '../../services/evidenceService';

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Mobile-friendly browser camera capture + MediaRecorder voice note recorder
 * with image/audio preview, upload progress tracking, visible errors, and retry.
 */
export function MediaCaptureControl({
  serviceRequestId,
  checklistItemId = null,
  allowedTypes = ['image', 'audio'],
  onUploaded,
}) {
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const [pendingFile, setPendingFile] = useState(null); // { file, previewUrl, fileType, capturedAt }
  const [description, setDescription] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recorderError, setRecorderError] = useState(null);

  const [uploadState, setUploadState] = useState('idle'); // idle | uploading | success | error
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState(null);

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopCameraStream();
    };
  }, [pendingFile?.previewUrl]);

  useEffect(() => {
    if (isCameraOpen && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraOpen]);

  const openCamera = async (mode = facingMode) => {
    setCameraError(null);
    setRecorderError(null);
    setUploadState('idle');
    setUploadError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is not supported in this browser. Use "Upload File" instead.');
      return;
    }

    stopCameraStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setFacingMode(mode);
      setIsCameraOpen(true);
    } catch (err) {
      setIsCameraOpen(false);
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings and try again.'
          : err?.message || 'Unable to access camera. You can still use "Upload File".'
      );
    }
  };

  const closeCamera = () => {
    stopCameraStream();
    setIsCameraOpen(false);
    setCameraError(null);
  };

  const switchCamera = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    openCamera(nextMode);
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is still initializing. Wait a moment and tap Capture again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Failed to capture image frame. Please try again.');
          return;
        }
        if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
        const file = new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setPendingFile({
          file,
          previewUrl: URL.createObjectURL(blob),
          fileType: 'image',
          capturedAt: new Date().toISOString(),
        });
        closeCamera();
      },
      'image/jpeg',
      0.9
    );
  };

  const clearPending = () => {
    if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    setPendingFile(null);
    setDescription('');
    setUploadState('idle');
    setUploadProgress(0);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImagePick = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);

    setRecorderError(null);
    setUploadState('idle');
    setUploadError(null);
    const detectedType = file.type.startsWith('audio/')
      ? 'audio'
      : file.type.startsWith('video/')
      ? 'video'
      : file.type.startsWith('image/')
      ? 'image'
      : 'document';
    setPendingFile({
      file,
      previewUrl: URL.createObjectURL(file),
      fileType: detectedType,
      capturedAt: new Date().toISOString(),
    });
  };

  const startRecording = async () => {
    setRecorderError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRecorderError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
        ? 'audio/ogg'
        : '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blobType = recorder.mimeType || 'audio/webm';
        const extension = blobType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        const file = new File([blob], `voice-note-${Date.now()}.${extension}`, {
          type: blobType,
        });

        setPendingFile({
          file,
          previewUrl: URL.createObjectURL(blob),
          fileType: 'audio',
          capturedAt: new Date().toISOString(),
        });
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setRecorderError(err?.message || 'Microphone permission denied.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const performUpload = async () => {
    if (!pendingFile || !serviceRequestId) return;

    setUploadState('uploading');
    setUploadProgress(0);
    setUploadError(null);

    const formData = new FormData();
    formData.append('file', pendingFile.file);
    formData.append('serviceRequestId', serviceRequestId);
    if (checklistItemId) formData.append('checklistItemId', checklistItemId);
    formData.append('capturedAt', pendingFile.capturedAt);
    if (description.trim()) formData.append('description', description.trim());

    try {
      const res = await evidenceService.uploadEvidence(formData, (pct) => {
        setUploadProgress(pct);
      });
      setUploadState('success');
      setUploadProgress(100);
      if (onUploaded) onUploaded(res?.data ?? null);
      setTimeout(() => {
        clearPending();
      }, 900);
    } catch (err) {
      // Preserve pendingFile so technician can retry with one tap
      setUploadState('error');
      setUploadError(err?.message || 'Upload failed. Tap Retry to try again.');
    }
  };

  const showImageBtn = allowedTypes.length === 0 || allowedTypes.includes('image') || allowedTypes.includes('photo');
  const showVideoBtn = allowedTypes.length === 0 || allowedTypes.includes('video');
  const showAudioBtn = allowedTypes.length === 0 || allowedTypes.includes('audio');
  const showDocumentBtn = allowedTypes.length === 0 || allowedTypes.includes('document');

  const acceptList = [
    showImageBtn ? 'image/*' : '',
    showVideoBtn ? 'video/mp4,video/webm,video/quicktime' : '',
    showDocumentBtn ? 'application/pdf,text/plain,.pdf,.doc,.docx,.txt' : '',
  ]
    .filter(Boolean)
    .join(',');

  return (
    <div className="space-y-3">
      {/* Capture triggers */}
      <div className="flex flex-wrap items-center gap-2">
        {showImageBtn && !isCameraOpen && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Camera className="h-3.5 w-3.5" />}
            onClick={() => openCamera(facingMode)}
            disabled={isRecording || uploadState === 'uploading'}
          >
            Take Photo
          </Button>
        )}

        {(showImageBtn || showVideoBtn || showDocumentBtn) && !isCameraOpen && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptList}
              className="sr-only"
              onChange={handleImagePick}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
              disabled={isRecording || uploadState === 'uploading'}
            >
              {showDocumentBtn && !showImageBtn && !showVideoBtn
                ? 'Upload Document'
                : showVideoBtn
                ? 'Upload Photo / Video'
                : 'Upload File'}
            </Button>
          </>
        )}

        {showAudioBtn && !isRecording && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Mic className="h-3.5 w-3.5" />}
            onClick={startRecording}
            disabled={uploadState === 'uploading'}
          >
            Record Voice Note
          </Button>
        )}

        {isRecording && (
          <Button
            type="button"
            variant="danger"
            size="sm"
            leftIcon={<Square className="h-3 w-3 fill-current" />}
            onClick={stopRecording}
          >
            Stop ({formatDuration(recordSeconds)})
          </Button>
        )}
      </div>

      {cameraError && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {cameraError}
        </p>
      )}

      {/* Live Camera Viewfinder */}
      {isCameraOpen && (
        <div className="rounded-control border border-primary/30 bg-surface p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="primary" dot>
              Live Camera ({facingMode === 'environment' ? 'Rear' : 'Front'})
            </Badge>
            <button
              type="button"
              onClick={closeCamera}
              aria-label="Close camera"
              className="text-ink-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative overflow-hidden rounded-md border border-line bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="max-h-72 w-full object-cover"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="flex-1"
              onClick={captureFromCamera}
              leftIcon={<Camera className="h-3.5 w-3.5" />}
            >
              Capture Photo
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={switchCamera}
              leftIcon={<SwitchCamera className="h-3.5 w-3.5" />}
            >
              Flip
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeCamera}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {recorderError && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {recorderError}
        </p>
      )}

      {/* Preview & Upload Panel */}
      {pendingFile && (
        <div className="rounded-control border border-line bg-surface p-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <Badge
              variant={
                pendingFile.fileType === 'audio'
                  ? 'info'
                  : pendingFile.fileType === 'video'
                  ? 'warning'
                  : pendingFile.fileType === 'document'
                  ? 'neutral'
                  : 'primary'
              }
            >
              {pendingFile.fileType === 'audio'
                ? 'Voice Note Ready'
                : pendingFile.fileType === 'video'
                ? 'Video Preview'
                : pendingFile.fileType === 'document'
                ? 'Document Ready'
                : 'Photo Preview'}
            </Badge>
            <button
              type="button"
              onClick={clearPending}
              disabled={uploadState === 'uploading'}
              aria-label="Discard captured media"
              className="text-ink-muted hover:text-red-600 dark:hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {pendingFile.fileType === 'image' ? (
            <img
              src={pendingFile.previewUrl}
              alt="Captured evidence preview"
              className="max-h-48 w-full object-cover rounded-md border border-line"
            />
          ) : pendingFile.fileType === 'video' ? (
            <video
              controls
              src={pendingFile.previewUrl}
              className="max-h-56 w-full rounded-md border border-line bg-black"
            />
          ) : pendingFile.fileType === 'document' ? (
            <div className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink">
              Selected file: <span className="font-medium">{pendingFile.file?.name}</span>
            </div>
          ) : (
            <audio controls src={pendingFile.previewUrl} className="w-full h-10" />
          )}

          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional note (e.g., dirty filter before wash)"
            className="h-9 w-full rounded-control border border-line bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
          />

          {/* Progress Bar */}
          {uploadState === 'uploading' && (
            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                <div
                  className="h-full bg-primary dark:bg-primary-accent transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-ink-secondary">Uploading... {uploadProgress}%</p>
            </div>
          )}

          {uploadState === 'success' && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Evidence uploaded and linked!
            </p>
          )}

          {uploadState === 'error' && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50/70 p-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 space-y-2">
              <p className="flex items-start gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={performUpload}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Retry Upload
              </Button>
            </div>
          )}

          {uploadState === 'idle' && (
            <Button
              type="button"
              size="sm"
              className="w-full"
              onClick={performUpload}
              leftIcon={<UploadCloud className="h-4 w-4" />}
            >
              Upload Evidence
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
