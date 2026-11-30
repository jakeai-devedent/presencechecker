import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { getCopy, TTS_MODELS, TTS_VOICES } from '../i18n';
import {
  AppSettings,
  ClassConfig,
  TtsLanguageMode,
  TtsModelId,
  TtsVoiceName,
} from '../types/attendance';
import {
  buildGreetingMessage,
  resolveGreetingLang,
  SpeakResult,
} from '../utils/speech';

interface AttendanceSettingsProps {
  settings: AppSettings;
  classLabels: string[];
  classConfigs: Record<string, ClassConfig>;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onUpdateClassConfig: (rawLabel: string, partial: Partial<ClassConfig>) => void;
  onTestVoice: (sampleName: string) => Promise<SpeakResult | void> | void;
  onOpenModelSource: () => void;
}

export function AttendanceSettings({
  settings,
  classLabels,
  classConfigs,
  onUpdateSettings,
  onUpdateClassConfig,
  onTestVoice,
  onOpenModelSource,
}: AttendanceSettingsProps) {
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceFallbackError, setVoiceFallbackError] = useState<string | null>(
    null
  );
  const t = getCopy(settings.language);

  const firstActiveName =
    classLabels
      .map((l) => classConfigs[l])
      .find((c) => c && c.isCheckInTarget)?.displayName ||
    classLabels[0] ||
    (settings.language === 'ko' ? '김수현' : 'Guest');

  const sampleGreeting = buildGreetingMessage(
    firstActiveName,
    resolveGreetingLang(
      firstActiveName,
      settings.ttsLanguage,
      settings.language
    )
  );

  const handleTestClick = async () => {
    setTestingVoice(true);
    setVoiceFallbackError(null);
    try {
      const result = await onTestVoice(firstActiveName);
      if (result && result.source === 'browser') {
        setVoiceFallbackError(result.error || 'Fallback active');
      }
    } finally {
      setTestingVoice(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Class Greeting Names & Check-In Targets */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {t.attendanceSettings.greetingNamesTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {t.attendanceSettings.greetingNamesDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenModelSource}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
          >
            {t.attendanceSettings.manageModelSource}
          </button>
        </div>

        {classLabels.length === 0 ? (
          <p className="text-xs text-slate-500">{t.attendanceSettings.noClasses}</p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {classLabels.map((rawLabel) => {
              const cfg = classConfigs[rawLabel] || {
                rawLabel,
                displayName: rawLabel,
                isCheckInTarget: true,
              };

              return (
                <div
                  key={rawLabel}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor={`label-${rawLabel}`}
                      className="block text-xs font-medium text-slate-500"
                    >
                      {t.attendanceSettings.modelClass}{' '}
                      <span className="font-mono text-slate-800">{rawLabel}</span>
                    </label>
                    <input
                      id={`label-${rawLabel}`}
                      type="text"
                      value={cfg.displayName}
                      onChange={(e) =>
                        onUpdateClassConfig(rawLabel, {
                          displayName: e.target.value,
                        })
                      }
                      placeholder={t.attendanceSettings.namePlaceholder}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0 self-start sm:self-end">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClassConfig(rawLabel, { isCheckInTarget: true })
                      }
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        cfg.isCheckInTarget
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.attendanceSettings.checkInFace}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClassConfig(rawLabel, { isCheckInTarget: false })
                      }
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        !cfg.isCheckInTarget
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.attendanceSettings.ignore}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Language, Natural TTS Voice, Attendance Thresholds & Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {t.attendanceSettings.rulesTitle}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {t.attendanceSettings.rulesDesc}
          </p>
        </div>

        {/* Language & Natural Voice Selectors */}
        <div className="space-y-3.5 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-700">
              {t.attendanceSettings.uiLanguage}
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'ko' })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  settings.language === 'ko'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                한국어
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'en' })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  settings.language === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tts-language-select"
              className="block text-xs font-medium text-slate-700"
            >
              {t.attendanceSettings.ttsLanguage}
            </label>
            <select
              id="tts-language-select"
              value={settings.ttsLanguage}
              onChange={(e) =>
                onUpdateSettings({
                  ttsLanguage: e.target.value as TtsLanguageMode,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none cursor-pointer"
            >
              <option value="auto">{t.attendanceSettings.ttsLangAuto}</option>
              <option value="ko">{t.attendanceSettings.ttsLangKo}</option>
              <option value="en">{t.attendanceSettings.ttsLangEn}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tts-model-select"
              className="block text-xs font-medium text-slate-700"
            >
              {t.attendanceSettings.ttsModel}
            </label>
            <select
              id="tts-model-select"
              value={settings.ttsModel}
              onChange={(e) =>
                onUpdateSettings({
                  ttsModel: e.target.value as TtsModelId,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none cursor-pointer"
            >
              {TTS_MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {settings.language === 'ko' ? model.labelKo : model.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tts-voice-select"
              className="block text-xs font-medium text-slate-700"
            >
              {t.attendanceSettings.ttsVoice}
            </label>
            <select
              id="tts-voice-select"
              value={settings.ttsVoice}
              onChange={(e) =>
                onUpdateSettings({
                  ttsVoice: e.target.value as TtsVoiceName,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none cursor-pointer"
            >
              {TTS_VOICES.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {settings.language === 'ko' ? voice.labelKo : voice.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="threshold-slider"
                className="font-medium text-slate-700"
              >
                {t.attendanceSettings.confidenceThreshold}
              </label>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {(settings.confidenceThreshold * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="threshold-slider"
              type="range"
              min={60}
              max={98}
              step={1}
              value={Math.round(settings.confidenceThreshold * 100)}
              onChange={(e) =>
                onUpdateSettings({
                  confidenceThreshold: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-emerald-600 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="hold-slider" className="font-medium text-slate-700">
                {t.attendanceSettings.holdTime}
              </label>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {(settings.holdDurationMs / 1000).toFixed(1)}s
              </span>
            </div>
            <input
              id="hold-slider"
              type="range"
              min={300}
              max={2500}
              step={100}
              value={settings.holdDurationMs}
              onChange={(e) =>
                onUpdateSettings({ holdDurationMs: Number(e.target.value) })
              }
              className="w-full accent-emerald-600 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="cooldown-slider"
                className="font-medium text-slate-700"
              >
                {t.attendanceSettings.cooldown}
              </label>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {settings.cooldownSeconds}s
              </span>
            </div>
            <input
              id="cooldown-slider"
              type="range"
              min={5}
              max={120}
              step={5}
              value={settings.cooldownSeconds}
              onChange={(e) =>
                onUpdateSettings({ cooldownSeconds: Number(e.target.value) })
              }
              className="w-full accent-emerald-600 cursor-pointer"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium text-slate-900">
                {t.attendanceSettings.voiceGreeting}
              </p>
              <p className="text-xs text-slate-500">&ldquo;{sampleGreeting}&rdquo;</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label={t.attendanceSettings.voiceGreeting}
              aria-checked={settings.voiceEnabled}
              onClick={() =>
                onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                settings.voiceEnabled ? 'bg-emerald-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.voiceEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium text-slate-900">
                {t.attendanceSettings.confirmationChime}
              </p>
              <p className="text-xs text-slate-500">
                {t.attendanceSettings.confirmationChimeDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label={t.attendanceSettings.confirmationChime}
              aria-checked={settings.soundChimeEnabled}
              onClick={() =>
                onUpdateSettings({
                  soundChimeEnabled: !settings.soundChimeEnabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                settings.soundChimeEnabled ? 'bg-emerald-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.soundChimeEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium text-slate-900">
                {t.attendanceSettings.mirrorWebcam}
              </p>
              <p className="text-xs text-slate-500">
                {t.attendanceSettings.mirrorWebcamDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label={t.attendanceSettings.mirrorWebcam}
              aria-checked={settings.mirrorCamera}
              onClick={() =>
                onUpdateSettings({ mirrorCamera: !settings.mirrorCamera })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                settings.mirrorCamera ? 'bg-emerald-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.mirrorCamera ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleTestClick}
          disabled={testingVoice}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
        >
          <Volume2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span>
            {testingVoice
              ? t.attendanceSettings.testingVoice
              : t.attendanceSettings.testVoice}
          </span>
        </button>

        {voiceFallbackError && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {t.attendanceSettings.voiceFallbackNotice} {voiceFallbackError}
          </p>
        )}
      </section>
    </div>
  );
}
