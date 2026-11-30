import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as tmImage from '@teachablemachine/image';
import { Header } from './components/Header';
import { CameraTerminal } from './components/CameraTerminal';
import { AttendanceLog } from './components/AttendanceLog';
import { AttendanceSettings } from './components/AttendanceSettings';
import { ModelSourceSettings } from './components/ModelSourceSettings';
import {
  ActiveView,
  AppSettings,
  AttendanceRecord,
  CameraStatus,
  ClassConfig,
  ModelStatus,
  Prediction,
} from './types/attendance';
import { getCopy } from './i18n';
import {
  playConfirmationChime,
  prewarmGreetingAudio,
  speakGreeting,
} from './utils/speech';
import { exportAttendanceCsv } from './utils/csv';

const DEFAULT_MODEL_URL =
  'https://teachablemachine.withgoogle.com/models/Ft0OcA-zI/';

const STORAGE_KEYS = {
  records: 'presencecheck_records_v1',
  settings: 'presencecheck_settings_v1',
  classes: 'presencecheck_classes_v1',
};

const DEFAULT_UI_LANGUAGE =
  typeof navigator !== 'undefined' &&
  navigator.language.toLowerCase().startsWith('ko')
    ? 'ko'
    : 'en';

const DEFAULT_SETTINGS: AppSettings = {
  modelUrl: DEFAULT_MODEL_URL,
  autoSyncEnabled: true,
  language: DEFAULT_UI_LANGUAGE,
  ttsLanguage: 'auto',
  ttsModel: 'gemini-3.8-flash-tts',
  ttsVoice: 'Kore',
  confidenceThreshold: 0.85,
  holdDurationMs: 800,
  cooldownSeconds: 15,
  voiceEnabled: true,
  soundChimeEnabled: true,
  mirrorCamera: true,
};

function normalizeModelUrl(url: string): string {
  const trimmed = url.trim();
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

function resolveDirectModelBase(rawUrl: string): string {
  const normalized = normalizeModelUrl(rawUrl);
  const tmMatch = normalized.match(
    /^https?:\/\/teachablemachine\.withgoogle\.com\/models\/([^/]+)\/$/i
  );
  if (tmMatch) {
    return `https://storage.googleapis.com/tm-model/${tmMatch[1]}/`;
  }
  return normalized;
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('terminal');

  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJsonStorage<Partial<AppSettings>>(STORAGE_KEYS.settings, {}),
  }));

  const [classConfigsByModel, setClassConfigsByModel] = useState<
    Record<string, Record<string, ClassConfig>>
  >(() => loadJsonStorage(STORAGE_KEYS.classes, {}));

  const [records, setRecords] = useState<AttendanceRecord[]>(() =>
    loadJsonStorage<AttendanceRecord[]>(STORAGE_KEYS.records, [])
  );

  const [modelStatus, setModelStatus] = useState<ModelStatus>('loading');
  const [modelError, setModelError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [modelTimestamp, setModelTimestamp] = useState<string | null>(null);
  const [classLabels, setClassLabels] = useState<string[]>([]);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [testedPhotoUrl, setTestedPhotoUrl] = useState<string | null>(null);

  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [holdCandidate, setHoldCandidate] = useState<{
    rawLabel: string;
    displayName: string;
    progress: number;
    confidence: number;
  } | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState<{
    displayName: string;
    secondsLeft: number;
  } | null>(null);
  const [latestGreeting, setLatestGreeting] =
    useState<AttendanceRecord | null>(null);

  const modelRef = useRef<tmImage.CustomMobileNet | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const predictingRef = useRef(false);
  const lastInferTimeRef = useRef(0);
  const holdStateRef = useRef<{ rawLabel: string; startedAt: number } | null>(
    null
  );
  const lastCheckedInAtRef = useRef<Record<string, number>>({});
  const greetingTimerRef = useRef<number | null>(null);
  const snapshotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedMetaRef = useRef<{
    baseUrl: string;
    timeStamp?: string;
    labelsKey: string;
  } | null>(null);
  const syncInFlightRef = useRef(false);

  const normalizedModelUrl = useMemo(
    () => normalizeModelUrl(settings.modelUrl),
    [settings.modelUrl]
  );

  const currentClassConfigs = useMemo(() => {
    return classConfigsByModel[normalizedModelUrl] || {};
  }, [classConfigsByModel, normalizedModelUrl]);

  // Persist settings, class configs, and attendance records
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.classes,
        JSON.stringify(classConfigsByModel)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [classConfigsByModel]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.records, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors
    }
  }, [records]);

  // Load Teachable Machine Model directly from resolved storage URL with cache-busting
  const loadModel = useCallback(
    async (rawUrl: string, options?: { silent?: boolean }) => {
      const storageKeyBase = normalizeModelUrl(rawUrl);
      const directBase = resolveDirectModelBase(rawUrl);
      const silent = options?.silent ?? false;

      if (!silent) {
        setModelStatus('loading');
        setModelError(null);
        setPredictions([]);
        holdStateRef.current = null;
        setHoldCandidate(null);
      }
      setIsSyncing(true);

      try {
        const bust = Date.now();
        const metaRes = await fetch(`${directBase}metadata.json?t=${bust}`);
        if (!metaRes.ok) {
          throw new Error(`Failed to fetch model metadata (${metaRes.status})`);
        }
        const freshMeta = (await metaRes.json()) as tmImage.Metadata;

        // If a non-TM URL redirected elsewhere, resolve relative paths against its final URL
        const resolvedBase = metaRes.url
          ? metaRes.url.replace(/metadata\.json(\?.*)?$/i, '')
          : directBase;

        const bustFetch: typeof fetch = (input, init) => {
          const urlStr =
            typeof input === 'string'
              ? input
              : input instanceof URL
                ? input.toString()
                : input.url;
          const bustedUrl = urlStr.includes('t=')
            ? urlStr
            : `${urlStr}${urlStr.includes('?') ? '&' : '?'}t=${bust}`;
          return fetch(bustedUrl, init);
        };

        const tfModel = await tf.loadLayersModel(
          `${resolvedBase}model.json?t=${bust}`,
          { fetchFunc: bustFetch }
        );
        const loaded = new tmImage.CustomMobileNet(tfModel, freshMeta);

        const prevModel = modelRef.current;
        modelRef.current = loaded;
        if (prevModel) {
          window.setTimeout(() => {
            try {
              prevModel.model?.dispose();
            } catch {
              // Ignore disposal errors
            }
          }, 150);
        }

        const labels = loaded.getClassLabels();
        const nextLabelsKey = JSON.stringify(labels);
        const prevLabelsKey = loadedMetaRef.current?.labelsKey;
        if (prevLabelsKey && prevLabelsKey !== nextLabelsKey) {
          setPredictions([]);
          holdStateRef.current = null;
          setHoldCandidate(null);
        }

        setClassLabels(labels);
        setModelTimestamp(freshMeta.timeStamp || null);
        setLastSyncedAt(Date.now());
        loadedMetaRef.current = {
          baseUrl: storageKeyBase,
          timeStamp: freshMeta.timeStamp,
          labelsKey: nextLabelsKey,
        };

        setClassConfigsByModel((prev) => {
          const existing = prev[storageKeyBase] || {};
          const nextForModel: Record<string, ClassConfig> = {};
          labels.forEach((label) => {
            if (existing[label]) {
              nextForModel[label] = existing[label];
            } else {
              const lower = label.toLowerCase();
              const looksLikeBackground =
                lower === 'background' ||
                lower === 'empty' ||
                lower === 'none' ||
                lower === 'no face';
              nextForModel[label] = {
                rawLabel: label,
                displayName: label,
                isCheckInTarget: !looksLikeBackground,
              };
            }
          });
          return { ...prev, [storageKeyBase]: nextForModel };
        });

        setModelStatus('ready');
        setModelError(null);
      } catch (err) {
        if (!silent) {
          setModelStatus('error');
          setModelError(
            err instanceof Error
              ? err.message
              : 'Could not fetch model.json or metadata.json from Teachable Machine.'
          );
        }
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  // Check remote metadata.json directly (bypassing CDN/302 cache) and hot-reload on change
  const checkRemoteModelUpdate = useCallback(
    async (forceReload = false) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;

      const storageKeyBase = normalizeModelUrl(settings.modelUrl);
      const directBase = resolveDirectModelBase(settings.modelUrl);
      setIsSyncing(true);

      try {
        const res = await fetch(`${directBase}metadata.json?t=${Date.now()}`);
        if (!res.ok) {
          return;
        }
        const remoteMeta = (await res.json()) as tmImage.Metadata;
        setLastSyncedAt(Date.now());

        const remoteLabelsKey = JSON.stringify(remoteMeta.labels || []);
        const current = loadedMetaRef.current;

        const hasChanged =
          forceReload ||
          !current ||
          current.baseUrl !== storageKeyBase ||
          current.timeStamp !== remoteMeta.timeStamp ||
          current.labelsKey !== remoteLabelsKey;

        if (hasChanged) {
          await loadModel(storageKeyBase, {
            silent: Boolean(modelRef.current),
          });
        }
      } catch {
        // Ignore transient background network errors during polling
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [loadModel, settings.modelUrl]
  );

  useEffect(() => {
    loadModel(settings.modelUrl);
  }, [loadModel, settings.modelUrl]);

  useEffect(() => {
    return () => {
      if (modelRef.current) {
        try {
          modelRef.current.model?.dispose();
        } catch {
          // Ignore disposal errors
        }
        modelRef.current = null;
      }
    };
  }, []);

  // Automatic periodic (8s) & tab-focus sync against remote Teachable Machine model source
  useEffect(() => {
    if (!settings.autoSyncEnabled) {
      return;
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkRemoteModelUpdate(false);
      }
    }, 8000);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        checkRemoteModelUpdate(false);
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [settings.autoSyncEnabled, checkRemoteModelUpdate]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    holdStateRef.current = null;
    setHoldCandidate(null);
    setCooldownRemaining(null);
    setCameraStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (greetingTimerRef.current !== null) {
        window.clearTimeout(greetingTimerRef.current);
      }
    };
  }, [stopCamera]);

  const captureSnapshotFromSource = useCallback(
    (source: HTMLVideoElement | HTMLImageElement, mirror: boolean): string | undefined => {
      try {
        if (!snapshotCanvasRef.current) {
          snapshotCanvasRef.current = document.createElement('canvas');
        }
        const canvas = snapshotCanvasRef.current;
        const size = 160;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const srcW =
          source instanceof HTMLVideoElement
            ? source.videoWidth
            : source.naturalWidth;
        const srcH =
          source instanceof HTMLVideoElement
            ? source.videoHeight
            : source.naturalHeight;

        if (!srcW || !srcH) return undefined;

        // Center-crop square thumbnail
        const minSide = Math.min(srcW, srcH);
        const sx = (srcW - minSide) / 2;
        const sy = (srcH - minSide) / 2;

        ctx.save();
        if (mirror) {
          ctx.translate(size, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(source, sx, sy, minSide, minSide, 0, 0, size, size);
        ctx.restore();

        return canvas.toDataURL('image/jpeg', 0.82);
      } catch {
        return undefined;
      }
    },
    []
  );

  const recordCheckIn = useCallback(
    (
      rawLabel: string,
      confidence: number,
      source: 'webcam' | 'photo',
      snapshotDataUrl?: string
    ) => {
      const cfg = currentClassConfigs[rawLabel];
      const displayName = (cfg?.displayName || rawLabel).trim() || rawLabel;

      const entry: AttendanceRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        rawLabel,
        displayName,
        timestamp: Date.now(),
        confidence,
        snapshotDataUrl,
        source,
      };

      setRecords((prev) => [entry, ...prev]);
      setLatestGreeting(entry);

      if (greetingTimerRef.current !== null) {
        window.clearTimeout(greetingTimerRef.current);
      }
      greetingTimerRef.current = window.setTimeout(() => {
        setLatestGreeting((curr) => (curr?.id === entry.id ? null : curr));
      }, 2000);

      if (settings.soundChimeEnabled) {
        playConfirmationChime();
      }
      if (settings.voiceEnabled) {
        speakGreeting(displayName, {
          ttsLanguage: settings.ttsLanguage,
          uiLanguage: settings.language,
          voiceName: settings.ttsVoice,
          ttsModel: settings.ttsModel,
        });
      }
    },
    [
      currentClassConfigs,
      settings.soundChimeEnabled,
      settings.voiceEnabled,
      settings.ttsLanguage,
      settings.language,
      settings.ttsVoice,
      settings.ttsModel,
    ]
  );

  const handleSpeakGreeting = useCallback(
    (name: string) => {
      return speakGreeting(name, {
        ttsLanguage: settings.ttsLanguage,
        uiLanguage: settings.language,
        voiceName: settings.ttsVoice,
        ttsModel: settings.ttsModel,
      });
    },
    [
      settings.ttsLanguage,
      settings.language,
      settings.ttsVoice,
      settings.ttsModel,
    ]
  );

  // Pre-warm natural Gemini TTS audio for active class labels so check-in playback is instant
  useEffect(() => {
    if (modelStatus !== 'ready' || !settings.voiceEnabled) {
      return;
    }

    const targets = classLabels
      .map((label) => currentClassConfigs[label])
      .filter((cfg) => cfg && cfg.isCheckInTarget)
      .map((cfg) => (cfg.displayName || cfg.rawLabel).trim())
      .filter(Boolean);

    if (targets.length === 0) return;

    const timer = window.setTimeout(() => {
      targets.slice(0, 6).forEach((name) => {
        prewarmGreetingAudio(name, {
          ttsLanguage: settings.ttsLanguage,
          uiLanguage: settings.language,
          voiceName: settings.ttsVoice,
          ttsModel: settings.ttsModel,
        });
      });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    modelStatus,
    classLabels,
    currentClassConfigs,
    settings.voiceEnabled,
    settings.ttsLanguage,
    settings.language,
    settings.ttsVoice,
    settings.ttsModel,
  ]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraStatus('unavailable');
      setCameraError(
        settings.language === 'ko'
          ? '이 브라우저 환경에서 카메라 API를 사용할 수 없습니다. 사진 테스트를 이용해 보세요.'
          : 'Camera API is not available in this browser context. Try testing with a photo.'
      );
      return;
    }

    // Release any previous camera stream before requesting a fresh one
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setTestedPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    setCameraStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Video element may still be stabilizing; re-attach effect ensures playback
        }
      }
      setCameraStatus('active');
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraStatus('denied');
        setCameraError(
          settings.language === 'ko'
            ? '카메라 권한이 거부되었습니다. 브라우저 주소창에서 권한을 허용하거나 사진 테스트를 이용하세요.'
            : 'Camera permission was denied. Allow camera access in your browser bar or test with a photo.'
        );
      } else {
        setCameraStatus('unavailable');
        setCameraError(
          settings.language === 'ko'
            ? '웹캠을 열 수 없습니다. 카메라를 연결하거나 사진 테스트를 이용해 보세요.'
            : 'No webcam could be opened. Connect a camera or use Test Photo to run recognition.'
        );
      }
    }
  }, [settings.language]);

  // Re-attach live MediaStream to the newly mounted <video> whenever returning to Detection view
  useEffect(() => {
    if (activeView !== 'terminal' || cameraStatus !== 'active') {
      return;
    }

    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) {
      return;
    }

    const hasLiveTrack = stream
      .getVideoTracks()
      .some((track) => track.readyState === 'live');

    if (!hasLiveTrack) {
      startCamera();
      return;
    }

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.play().catch(() => {});
  }, [activeView, cameraStatus, startCamera]);

  // Real-time webcam prediction loop
  useEffect(() => {
    if (cameraStatus !== 'active' || modelStatus !== 'ready') {
      return;
    }

    let cancelled = false;

    const tick = async (timestamp: number) => {
      if (cancelled) return;

      const video = videoRef.current;
      const model = modelRef.current;

      if (
        video &&
        model &&
        video.readyState >= 2 &&
        !predictingRef.current &&
        timestamp - lastInferTimeRef.current >= 90
      ) {
        predictingRef.current = true;
        lastInferTimeRef.current = timestamp;
        try {
          const results = await model.predict(video, settings.mirrorCamera);
          if (cancelled) return;

          const sorted = [...results].sort(
            (a, b) => b.probability - a.probability
          );
          setPredictions(sorted);

          // Evaluate highest check-in candidate
          const topTarget = sorted.find(
            (p) => currentClassConfigs[p.className]?.isCheckInTarget !== false
          );

          const now = Date.now();

          if (
            topTarget &&
            topTarget.probability >= settings.confidenceThreshold
          ) {
            const cfg = currentClassConfigs[topTarget.className];
            const displayName =
              (cfg?.displayName || topTarget.className).trim() ||
              topTarget.className;

            const lastCheckIn =
              lastCheckedInAtRef.current[topTarget.className] || 0;
            const cooldownMs = settings.cooldownSeconds * 1000;

            if (now - lastCheckIn < cooldownMs) {
              const secondsLeft = Math.ceil(
                (cooldownMs - (now - lastCheckIn)) / 1000
              );
              holdStateRef.current = null;
              setHoldCandidate(null);
              setCooldownRemaining({ displayName, secondsLeft });
            } else {
              setCooldownRemaining(null);
              if (holdStateRef.current?.rawLabel === topTarget.className) {
                const elapsed = now - holdStateRef.current.startedAt;
                const progress = Math.min(1, elapsed / settings.holdDurationMs);

                if (elapsed >= settings.holdDurationMs) {
                  lastCheckedInAtRef.current[topTarget.className] = now;
                  holdStateRef.current = null;
                  setHoldCandidate(null);
                  const snapshot = captureSnapshotFromSource(
                    video,
                    settings.mirrorCamera
                  );
                  recordCheckIn(
                    topTarget.className,
                    topTarget.probability,
                    'webcam',
                    snapshot
                  );
                } else {
                  setHoldCandidate({
                    rawLabel: topTarget.className,
                    displayName,
                    progress,
                    confidence: topTarget.probability,
                  });
                }
              } else {
                holdStateRef.current = {
                  rawLabel: topTarget.className,
                  startedAt: now,
                };
                setHoldCandidate({
                  rawLabel: topTarget.className,
                  displayName,
                  progress: 0.05,
                  confidence: topTarget.probability,
                });
              }
            }
          } else {
            holdStateRef.current = null;
            setHoldCandidate(null);
            setCooldownRemaining(null);
          }
        } catch {
          // Ignore transient frame prediction error
        } finally {
          predictingRef.current = false;
        }
      }

      if (!cancelled) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    cameraStatus,
    modelStatus,
    settings.mirrorCamera,
    settings.confidenceThreshold,
    settings.holdDurationMs,
    settings.cooldownSeconds,
    currentClassConfigs,
    captureSnapshotFromSource,
    recordCheckIn,
  ]);

  const handleUploadPhoto = useCallback(
    (file: File) => {
      if (!modelRef.current || modelStatus !== 'ready') return;

      stopCamera();
      const objectUrl = URL.createObjectURL(file);
      setTestedPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });

      const img = new Image();
      img.onload = async () => {
        if (!modelRef.current) return;
        try {
          const results = await modelRef.current.predict(img, false);
          const sorted = [...results].sort(
            (a, b) => b.probability - a.probability
          );
          setPredictions(sorted);

          const topTarget = sorted.find(
            (p) => currentClassConfigs[p.className]?.isCheckInTarget !== false
          );
          if (
            topTarget &&
            topTarget.probability >= settings.confidenceThreshold
          ) {
            const snapshot = captureSnapshotFromSource(img, false);
            recordCheckIn(
              topTarget.className,
              topTarget.probability,
              'photo',
              snapshot
            );
          }
        } catch {
          // Ignore image inference errors
        }
      };
      img.src = objectUrl;
    },
    [
      modelStatus,
      stopCamera,
      currentClassConfigs,
      settings.confidenceThreshold,
      captureSnapshotFromSource,
      recordCheckIn,
    ]
  );

  const handleClearPhoto = useCallback(() => {
    setTestedPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPredictions([]);
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleUpdateClassConfig = useCallback(
    (rawLabel: string, partial: Partial<ClassConfig>) => {
      setClassConfigsByModel((prev) => {
        const current = prev[normalizedModelUrl] || {};
        const existing = current[rawLabel] || {
          rawLabel,
          displayName: rawLabel,
          isCheckInTarget: true,
        };
        return {
          ...prev,
          [normalizedModelUrl]: {
            ...current,
            [rawLabel]: { ...existing, ...partial },
          },
        };
      });
    },
    [normalizedModelUrl]
  );

  const handleLoadModelUrl = useCallback(
    (url: string) => {
      const clean = normalizeModelUrl(url);
      if (clean === normalizeModelUrl(settings.modelUrl)) {
        loadModel(clean);
      } else {
        setSettings((prev) => ({ ...prev, modelUrl: clean }));
      }
    },
    [loadModel, settings.modelUrl]
  );

  const handleSyncNow = useCallback(() => {
    checkRemoteModelUpdate(true);
  }, [checkRemoteModelUpdate]);

  const handleRemoveRecord = useCallback((id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleClearAll = useCallback(() => {
    setRecords([]);
    setLatestGreeting(null);
    lastCheckedInAtRef.current = {};
  }, []);

  // Today's summary stats
  const summaryStats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayTs = startOfDay.getTime();
    const todayRecords = records.filter((r) => r.timestamp >= todayTs);
    const uniqueNames = new Set(todayRecords.map((r) => r.displayName));
    const latest = records[0] || null;

    return {
      todayCount: todayRecords.length,
      uniqueCount: uniqueNames.size,
      latest,
    };
  }, [records]);

  const t = getCopy(settings.language);
  const locale = settings.language === 'ko' ? 'ko-KR' : 'en-US';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeView={activeView}
        language={settings.language}
        onSelectView={setActiveView}
        recordCount={records.length}
        onExportCsv={() => exportAttendanceCsv(records, settings.language)}
      />

      <main className="mx-auto max-w-[1360px] px-6 py-6 space-y-6">
        {/* Compact Workspace Language Switcher */}
        <div className="flex items-center justify-end">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
          >
            <button
              type="button"
              onClick={() => handleUpdateSettings({ language: 'ko' })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settings.language === 'ko'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              한국어
            </button>
            <button
              type="button"
              onClick={() => handleUpdateSettings({ language: 'en' })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settings.language === 'en'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {activeView === 'terminal' && (
          <>
            {/* 4-column Summary Metric Strip */}
            <section
              aria-label="Attendance summary"
              className="grid grid-cols-2 gap-4 lg:grid-cols-4"
            >
              <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
                <p className="text-xs font-medium text-slate-500">
                  {t.summary.checkedInToday}
                </p>
                <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {summaryStats.todayCount}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
                <p className="text-xs font-medium text-slate-500">
                  {t.summary.uniqueFaces}
                </p>
                <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {summaryStats.uniqueCount}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
                <p className="text-xs font-medium text-slate-500">
                  {t.summary.latestCheckIn}
                </p>
                <p className="mt-1.5 font-display text-lg font-semibold text-slate-900 truncate">
                  {summaryStats.latest
                    ? summaryStats.latest.displayName
                    : t.summary.waitingForFace}
                </p>
                <p className="text-xs text-slate-400 font-mono tabular-nums">
                  {summaryStats.latest
                    ? new Date(summaryStats.latest.timestamp).toLocaleTimeString(
                        locale,
                        {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        }
                      )
                    : t.summary.noRecordsYet}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
                <p className="text-xs font-medium text-slate-500">
                  {t.summary.verificationRule}
                </p>
                <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {(settings.confidenceThreshold * 100).toFixed(0)}%
                </p>
                <p className="text-xs text-slate-400 font-mono tabular-nums">
                  {(settings.holdDurationMs / 1000).toFixed(1)}s{' '}
                  {t.summary.holdShort} · {settings.cooldownSeconds}s{' '}
                  {t.summary.cooldownShort}
                </p>
              </div>
            </section>

            {/* Primary 2-Column Workspace */}
            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <CameraTerminal
                  videoRef={videoRef}
                  modelStatus={modelStatus}
                  modelError={modelError}
                  isSyncing={isSyncing}
                  cameraStatus={cameraStatus}
                  cameraError={cameraError}
                  predictions={predictions}
                  classLabels={classLabels}
                  classConfigs={currentClassConfigs}
                  settings={settings}
                  holdCandidate={holdCandidate}
                  cooldownRemaining={cooldownRemaining}
                  latestGreeting={latestGreeting}
                  testedPhotoUrl={testedPhotoUrl}
                  onStartCamera={startCamera}
                  onStopCamera={stopCamera}
                  onUploadPhoto={handleUploadPhoto}
                  onClearPhoto={handleClearPhoto}
                  onToggleVoice={() =>
                    handleUpdateSettings({
                      voiceEnabled: !settings.voiceEnabled,
                    })
                  }
                  onReplayGreeting={handleSpeakGreeting}
                  onDismissGreeting={() => setLatestGreeting(null)}
                  onOpenAttendanceSettings={() =>
                    setActiveView('attendance-settings')
                  }
                  onOpenModelSource={() => setActiveView('model-source')}
                  onRetryModel={() => loadModel(settings.modelUrl)}
                />
              </div>

              <div className="lg:col-span-5">
                <AttendanceLog
                  records={records}
                  language={settings.language}
                  variant="sidebar"
                  onRemoveRecord={handleRemoveRecord}
                  onClearAll={handleClearAll}
                  onReplayGreeting={handleSpeakGreeting}
                />
              </div>
            </div>
          </>
        )}

        {activeView === 'log' && (
          <AttendanceLog
            records={records}
            language={settings.language}
            variant="full"
            onRemoveRecord={handleRemoveRecord}
            onClearAll={handleClearAll}
            onReplayGreeting={handleSpeakGreeting}
            onStartCheckIn={() => setActiveView('terminal')}
          />
        )}

        {activeView === 'attendance-settings' && (
          <AttendanceSettings
            settings={settings}
            classLabels={classLabels}
            classConfigs={currentClassConfigs}
            onUpdateSettings={handleUpdateSettings}
            onUpdateClassConfig={handleUpdateClassConfig}
            onTestVoice={handleSpeakGreeting}
            onOpenModelSource={() => setActiveView('model-source')}
          />
        )}

        {activeView === 'model-source' && (
          <ModelSourceSettings
            settings={settings}
            defaultModelUrl={DEFAULT_MODEL_URL}
            modelStatus={modelStatus}
            modelError={modelError}
            isSyncing={isSyncing}
            lastSyncedAt={lastSyncedAt}
            modelTimestamp={modelTimestamp}
            classLabels={classLabels}
            onUpdateSettings={handleUpdateSettings}
            onLoadModelUrl={handleLoadModelUrl}
            onSyncNow={handleSyncNow}
          />
        )}
      </main>
    </div>
  );
}
