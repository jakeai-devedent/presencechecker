import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AttendanceRecord,
  CameraStatus,
  ClassConfig,
  ModelStatus,
  Prediction,
} from '../types/attendance';

interface CameraTerminalProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  modelStatus: ModelStatus;
  modelError: string | null;
  isSyncing: boolean;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  predictions: Prediction[];
  classLabels: string[];
  classConfigs: Record<string, ClassConfig>;
  settings: AppSettings;
  holdCandidate: {
    rawLabel: string;
    displayName: string;
    progress: number;
    confidence: number;
  } | null;
  cooldownRemaining: { displayName: string; secondsLeft: number } | null;
  latestGreeting: AttendanceRecord | null;
  testedPhotoUrl: string | null;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onUploadPhoto: (file: File) => void;
  onClearPhoto: () => void;
  onToggleVoice: () => void;
  onReplayGreeting: (name: string) => void;
  onDismissGreeting: () => void;
  onOpenAttendanceSettings: () => void;
  onOpenModelSource: () => void;
  onRetryModel: () => void;
}

export function CameraTerminal({
  videoRef,
  modelStatus,
  modelError,
  isSyncing,
  cameraStatus,
  cameraError,
  predictions,
  classLabels,
  classConfigs,
  settings,
  holdCandidate,
  cooldownRemaining,
  latestGreeting,
  testedPhotoUrl,
  onStartCamera,
  onStopCamera,
  onUploadPhoto,
  onClearPhoto,
  onToggleVoice,
  onReplayGreeting,
  onDismissGreeting,
  onOpenAttendanceSettings,
  onOpenModelSource,
  onRetryModel,
}: CameraTerminalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const exitFullscreen = () => {
    setIsFullscreen(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const enterFullscreen = () => {
    setIsFullscreen(true);
    if (viewportRef.current?.requestFullscreen) {
      viewportRef.current.requestFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    if (!isFullscreen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitFullscreen();
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        // Keep viewport fullscreen only if native fullscreen was exited via browser UI
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isFullscreen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPhoto(file);
    }
    e.target.value = '';
  };

  const modelIdShort =
    settings.modelUrl.replace(/\/+$/, '').split('/').pop() || 'Model';

  const syncSuffix = isSyncing
    ? ' · Syncing updates...'
    : settings.autoSyncEnabled
      ? ' · Auto-sync on'
      : '';

  const statusText =
    modelStatus === 'loading'
      ? 'Loading Teachable Machine model...'
      : modelStatus === 'error'
        ? 'Model failed to load'
        : cameraStatus === 'active'
          ? `Camera active · Model ${modelIdShort}${syncSuffix}`
          : testedPhotoUrl
            ? `Photo check-in · Model ${modelIdShort}${syncSuffix}`
            : `Model ready · ${modelIdShort}${syncSuffix}`;

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Terminal Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Face Recognition Check-In
          </h2>
          <p className="text-xs text-slate-500 truncate">{statusText}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleVoice}
            title={settings.voiceEnabled ? 'Mute voice greeting' : 'Enable voice greeting'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            {settings.voiceEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{settings.voiceEnabled ? 'Voice On' : 'Muted'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={modelStatus !== 'ready'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <ImageUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Test Photo</span>
          </button>

          <button
            type="button"
            onClick={enterFullscreen}
            title="Full screen camera"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Full Screen</span>
          </button>

          {cameraStatus === 'active' ? (
            <button
              type="button"
              onClick={onStopCamera}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stop Camera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartCamera}
              disabled={modelStatus !== 'ready' || cameraStatus === 'requesting'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {cameraStatus === 'requesting' ? 'Starting...' : 'Start Camera'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Camera / Photo Viewport */}
      <div
        ref={viewportRef}
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 h-screen w-screen bg-slate-950 overflow-hidden'
            : 'relative aspect-[4/3] w-full bg-slate-950 overflow-hidden'
        }
      >
        {/* Full-Screen Floating Top Controls */}
        {isFullscreen && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-6 py-4">
            <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-white">
                  Face Recognition Check-In
                </p>
                <p className="text-xs text-slate-300 truncate">{statusText}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleVoice}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-slate-900/75 px-3 py-2 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {settings.voiceEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  )}
                  <span>{settings.voiceEnabled ? 'Voice On' : 'Muted'}</span>
                </button>

                {cameraStatus === 'active' ? (
                  <button
                    type="button"
                    onClick={onStopCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-slate-900/75 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Stop Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartCamera}
                    disabled={modelStatus !== 'ready' || cameraStatus === 'requesting'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {cameraStatus === 'requesting' ? 'Starting...' : 'Start Camera'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={exitFullscreen}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exit Full Screen</span>
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Live Video Element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover transition-opacity duration-200 ${
            settings.mirrorCamera ? '-scale-x-100' : ''
          } ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        />

        {/* Uploaded Photo Preview */}
        {testedPhotoUrl && cameraStatus !== 'active' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950">
            <img
              src={testedPhotoUrl}
              alt="Uploaded face test frame"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
            <button
              type="button"
              onClick={onClearPhoto}
              className={`absolute z-20 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900 cursor-pointer ${
                isFullscreen ? 'right-6 top-20' : 'right-4 top-4'
              }`}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Photo</span>
            </button>
          </div>
        )}

        {/* Corner Framing Reticle (only when live or photo visible) */}
        {(cameraStatus === 'active' || testedPhotoUrl) && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute ${
              isFullscreen ? 'inset-x-8 top-20 bottom-24 sm:inset-x-14' : 'inset-6 sm:inset-10'
            }`}
          >
            <div className="absolute left-0 top-0 h-6 w-6 border-l-2 border-t-2 border-white/45 rounded-tl-sm" />
            <div className="absolute right-0 top-0 h-6 w-6 border-r-2 border-t-2 border-white/45 rounded-tr-sm" />
            <div className="absolute bottom-0 left-0 h-6 w-6 border-b-2 border-l-2 border-white/45 rounded-bl-sm" />
            <div className="absolute bottom-0 right-0 h-6 w-6 border-b-2 border-r-2 border-white/45 rounded-br-sm" />
          </div>
        )}

        {/* Idle / Loading / Error Empty States */}
        {cameraStatus !== 'active' && !testedPhotoUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            {modelStatus === 'loading' ? (
              <div className="max-w-sm space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-emerald-400">
                  <RotateCcw className="h-5 w-5 animate-spin" aria-hidden="true" />
                </div>
                <p className="font-display text-base font-semibold text-white">
                  Loading Face Recognition Model
                </p>
                <p className="text-sm text-slate-400">
                  Fetching weights and class labels from Teachable Machine.
                </p>
              </div>
            ) : modelStatus === 'error' ? (
              <div className="max-w-md space-y-3">
                <p className="font-display text-base font-semibold text-white">
                  Unable to Load Model
                </p>
                <p className="text-sm text-rose-300">
                  {modelError || 'Check that the Teachable Machine URL is public and reachable.'}
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onRetryModel}
                    className="rounded-lg bg-white px-4 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 cursor-pointer"
                  >
                    Retry Load
                  </button>
                  <button
                    type="button"
                    onClick={onOpenModelSource}
                    className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    Model Source
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-w-sm space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200">
                  <Camera className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-base font-semibold text-white">
                    {cameraStatus === 'denied'
                      ? 'Camera Access Blocked'
                      : cameraStatus === 'unavailable'
                        ? 'No Camera Detected'
                        : 'Ready for Face Check-In'}
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {cameraError ||
                      'Start your webcam to detect faces automatically, or test recognition with an uploaded photo.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onStartCamera}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-500 whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>Start Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <ImageUp className="h-4 w-4" aria-hidden="true" />
                    <span>Test Photo</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Measured Gradient Scrim + Verification / Cooldown / Greeting Overlays */}
        {(holdCandidate ||
          cooldownRemaining ||
          latestGreeting ||
          (isFullscreen && predictions.length > 0)) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-14 sm:px-6 sm:pb-6">
            <div className="pointer-events-auto mx-auto flex max-w-4xl flex-col gap-2.5">
              {/* Holding / Verifying Progress Bar */}
              {holdCandidate && !latestGreeting && (
                <div className="rounded-lg border border-white/15 bg-slate-900/90 p-3 backdrop-blur-sm">
                  <div className="flex items-center justify-between text-xs font-medium text-white mb-2">
                    <span>Verifying {holdCandidate.displayName}...</span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      {(holdCandidate.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
                    <div
                      className="h-full bg-emerald-500 transition-transform duration-75 origin-left"
                      style={{ transform: `scaleX(${Math.min(1, holdCandidate.progress)})` }}
                    />
                  </div>
                </div>
              )}

              {/* Cooldown Notice */}
              {cooldownRemaining && !latestGreeting && !holdCandidate && (
                <div className="flex items-center justify-between rounded-lg border border-white/15 bg-slate-900/85 px-3.5 py-2.5 text-xs text-slate-200 backdrop-blur-sm">
                  <span>
                    {cooldownRemaining.displayName} already checked in
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    Ready in {cooldownRemaining.secondsLeft}s
                  </span>
                </div>
              )}

              {/* Confirmed Greeting Banner */}
              {latestGreeting && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/40 bg-emerald-950/90 px-4 py-3 text-white shadow-lg backdrop-blur-md">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white">
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-base font-semibold tracking-tight text-white">
                        Hello, {latestGreeting.displayName}! Attendance checked!
                      </p>
                      <p className="text-xs text-emerald-200/90 font-mono tabular-nums">
                        {new Date(latestGreeting.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}{' '}
                        · {(latestGreeting.confidence * 100).toFixed(1)}% match
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReplayGreeting(latestGreeting.displayName)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-900/70 px-3 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-800 cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Say Hello</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDismissGreeting}
                      aria-label="Dismiss greeting"
                      className="rounded-lg p-1.5 text-emerald-200 hover:bg-emerald-900/80 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Compact Full-Screen Classification Strip */}
              {isFullscreen && predictions.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300">
                  {predictions.map((pred) => {
                    const cfg = classConfigs[pred.className];
                    const name = cfg?.displayName || pred.className;
                    const pct = (pred.probability * 100).toFixed(0);
                    const active =
                      (cfg?.isCheckInTarget ?? true) &&
                      pred.probability >= settings.confidenceThreshold;
                    return (
                      <span key={pred.className} className="font-mono tabular-nums">
                        <span className={active ? 'font-semibold text-emerald-400' : 'text-slate-300'}>
                          {name}
                        </span>{' '}
                        {pct}%
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Model Class Confidence Bars */}
      <div className="border-t border-slate-200 bg-white px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">Live Classification</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Threshold {(settings.confidenceThreshold * 100).toFixed(0)}%
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAttendanceSettings}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Attendance Settings</span>
          </button>
        </div>

        {predictions.length === 0 ? (
          classLabels.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                Loaded model classes:{' '}
                <span className="font-medium text-slate-800">
                  {classLabels
                    .map((l) => classConfigs[l]?.displayName || l)
                    .join(' · ')}
                </span>
              </p>
              <p className="text-xs text-slate-400">
                Start the camera or upload a photo to view live confidence scores.
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {modelStatus === 'ready'
                ? 'Start the camera or upload a photo to view live class confidence scores.'
                : 'Waiting for model classes...'}
            </p>
          )
        ) : (
          <div className="space-y-2.5">
            {predictions.map((pred) => {
              const cfg = classConfigs[pred.className];
              const displayName = cfg?.displayName || pred.className;
              const isTarget = cfg?.isCheckInTarget ?? true;
              const pct = Math.round(pred.probability * 1000) / 10;
              const isAboveThreshold =
                isTarget && pred.probability >= settings.confidenceThreshold;

              return (
                <div key={pred.className} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-medium truncate ${
                          isTarget ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {displayName}
                      </span>
                      {displayName !== pred.className && (
                        <span className="text-slate-400 truncate">
                          ({pred.className})
                        </span>
                      )}
                      {!isTarget && (
                        <span className="text-slate-400">· Ignored</span>
                      )}
                    </div>
                    <span
                      className={`font-mono tabular-nums shrink-0 ${
                        isAboveThreshold
                          ? 'font-semibold text-emerald-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    {/* Threshold tick mark */}
                    {isTarget && (
                      <div
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 z-10 w-0.5 bg-slate-300"
                        style={{ left: `${settings.confidenceThreshold * 100}%` }}
                      />
                    )}
                    <div
                      className={`h-full rounded-full transition-[width] duration-100 ${
                        !isTarget
                          ? 'bg-slate-300'
                          : isAboveThreshold
                            ? 'bg-emerald-600'
                            : 'bg-slate-700'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
