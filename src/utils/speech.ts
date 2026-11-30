import {
  TtsLanguageMode,
  TtsModelId,
  TtsVoiceName,
  UiLanguage,
} from '../types/attendance';

const HANGUL_REGEX = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;

export function resolveGreetingLang(
  name: string,
  ttsLanguage: TtsLanguageMode,
  uiLanguage: UiLanguage
): 'ko' | 'en' {
  if (ttsLanguage === 'ko') return 'ko';
  if (ttsLanguage === 'en') return 'en';
  if (HANGUL_REGEX.test(name)) return 'ko';
  return uiLanguage;
}

export function buildGreetingMessage(name: string, lang: 'ko' | 'en'): string {
  if (lang === 'ko') {
    return `안녕하세요, ${name} 님. 출석이 확인되었습니다.`;
  }
  return `Hello, ${name}! Attendance checked!`;
}

export interface SpeakResult {
  source: 'gemini' | 'browser' | 'cancelled';
  model?: string;
  error?: string;
}

interface TtsFetchResult {
  dataUrl: string | null;
  model?: string;
  error?: string;
}

// Client-side cache of synthesized WAV data URLs keyed by `${ttsModel}:${voice}:${lang}:${text}`
const audioDataCache = new Map<string, string>();
const pendingFetchCache = new Map<string, Promise<TtsFetchResult>>();
let activeAudioElement: HTMLAudioElement | null = null;
let speechRequestSeq = 0;

async function fetchGeminiTtsResult(
  text: string,
  ttsModel: TtsModelId,
  voiceName: TtsVoiceName,
  lang: 'ko' | 'en'
): Promise<TtsFetchResult> {
  const key = `${ttsModel}:${voiceName}:${lang}:${text}`;
  const cached = audioDataCache.get(key);
  if (cached) return { dataUrl: cached, model: ttsModel };

  const inflight = pendingFetchCache.get(key);
  if (inflight) return inflight;

  const promise = (async (): Promise<TtsFetchResult> => {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, ttsModel, voiceName, lang }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        model?: string;
        error?: string;
      };
      if (!res.ok) {
        return {
          dataUrl: null,
          error: data.error || `HTTP ${res.status}`,
        };
      }
      if (!data.audioBase64) {
        return {
          dataUrl: null,
          error: 'No audio data returned by server.',
        };
      }
      const mime = data.mimeType || 'audio/wav';
      const dataUrl = `data:${mime};base64,${data.audioBase64}`;
      audioDataCache.set(key, dataUrl);
      return { dataUrl, model: data.model || ttsModel };
    } catch (err) {
      return {
        dataUrl: null,
        error: err instanceof Error ? err.message : 'Network error',
      };
    } finally {
      pendingFetchCache.delete(key);
    }
  })();

  pendingFetchCache.set(key, promise);
  return promise;
}

function speakWithBrowserFallback(text: string, lang: 'ko' | 'en'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ko' ? 'ko-KR' : 'en-US';
    utterance.rate = lang === 'ko' ? 0.98 : 1.0;
    utterance.pitch = 1.02;
    utterance.volume = 1.0;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const targetPrefix = lang === 'ko' ? 'ko' : 'en';
      const matchingVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(targetPrefix)
      );
      const preferred =
        matchingVoices.find((v) =>
          /natural|neural|google|yuna|sora|sunhi|heami|samantha/i.test(v.name)
        ) || matchingVoices[0];

      if (preferred) {
        utterance.voice = preferred;
      }
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors in restricted browser contexts
  }
}

export async function prewarmGreetingAudio(
  name: string,
  options: {
    ttsLanguage: TtsLanguageMode;
    ttsModel: TtsModelId;
    uiLanguage: UiLanguage;
    voiceName: TtsVoiceName;
  }
): Promise<void> {
  const lang = resolveGreetingLang(
    name,
    options.ttsLanguage,
    options.uiLanguage
  );
  const text = buildGreetingMessage(name, lang);
  await fetchGeminiTtsResult(text, options.ttsModel, options.voiceName, lang);
}

export async function speakGreeting(
  name: string,
  options?: {
    ttsLanguage?: TtsLanguageMode;
    ttsModel?: TtsModelId;
    uiLanguage?: UiLanguage;
    voiceName?: TtsVoiceName;
  }
): Promise<SpeakResult> {
  const ttsLanguage = options?.ttsLanguage ?? 'auto';
  const ttsModel = options?.ttsModel ?? 'gemini-3.8-flash-tts';
  const uiLanguage = options?.uiLanguage ?? 'ko';
  const voiceName = options?.voiceName ?? 'Kore';

  const lang = resolveGreetingLang(name, ttsLanguage, uiLanguage);
  const text = buildGreetingMessage(name, lang);

  const mySeq = ++speechRequestSeq;

  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore audio stop errors
    }
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }

  const ttsResult = await fetchGeminiTtsResult(
    text,
    ttsModel,
    voiceName,
    lang
  );
  if (mySeq !== speechRequestSeq) {
    return { source: 'cancelled' };
  }

  let playbackError = ttsResult.error;
  if (ttsResult.dataUrl) {
    try {
      const audio = new Audio(ttsResult.dataUrl);
      activeAudioElement = audio;
      await audio.play();
      return { source: 'gemini', model: ttsResult.model };
    } catch (err) {
      playbackError =
        err instanceof Error ? err.message : 'Browser audio playback blocked.';
    }
  }

  speakWithBrowserFallback(text, lang);
  return { source: 'browser', error: playbackError };
}

export function playConfirmationChime(): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 crisp confirmation fifth
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.26);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.28);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore Web Audio errors when autoplay is blocked
  }
}
