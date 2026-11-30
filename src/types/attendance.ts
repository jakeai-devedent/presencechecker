export type UiLanguage = 'ko' | 'en';

export type TtsLanguageMode = 'auto' | 'ko' | 'en';

export type TtsVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type TtsModelId =
  | 'gemini-3.8-flash-tts'
  | 'gemini-3.8-flash-lite-tts';

export interface Prediction {
  className: string;
  probability: number;
}

export interface ClassConfig {
  rawLabel: string;
  displayName: string;
  isCheckInTarget: boolean;
}

export interface AttendanceRecord {
  id: string;
  rawLabel: string;
  displayName: string;
  timestamp: number;
  confidence: number;
  snapshotDataUrl?: string;
  source: 'webcam' | 'photo';
}

export interface AppSettings {
  modelUrl: string;
  autoSyncEnabled: boolean;
  language: UiLanguage;
  ttsLanguage: TtsLanguageMode;
  ttsModel: TtsModelId;
  ttsVoice: TtsVoiceName;
  confidenceThreshold: number; // 0.60 - 0.98
  holdDurationMs: number; // 300 - 2500
  cooldownSeconds: number; // 5 - 120
  voiceEnabled: boolean;
  soundChimeEnabled: boolean;
  mirrorCamera: boolean;
}

export type ActiveView =
  | 'terminal'
  | 'log'
  | 'attendance-settings'
  | 'model-source';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';
