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

// Client-side cache of synthesized WAV data URLs keyed by `${ttsModel}:${voice}:${lang}:${text}`
const audioDataCache = new Map<string, string>();
const pendingFetchCache = new Map<string, Promise<string | null>>();
let activeAudioElement: HTMLAudioElement | null = null;
let speechRequestSeq = 0;

async function fetchGeminiTtsDataUrl(
  text: string,
  ttsModel: TtsModelId,
  voiceName: TtsVoiceName,
  lang: 'ko' | 'en'
): Promise<string | null> {
  const key = `${ttsModel}:${voiceName}:${lang}:${text}`;
  const cached = audioDataCache.get(key);
  if (cached) return cached;

  const inflight = pendingFetchCache.get(key);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, ttsModel, voiceName, lang }),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!data.audioBase64) {
        return null;
      }
      const mime = data.mimeType || 'audio/wav';
      const dataUrl = `data:${mime};base64,${data.audioBase64}`;
      audioDataCache.set(key, dataUrl);
      return dataUrl;
    } catch {
      return null;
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
  await fetchGeminiTtsDataUrl(text, options.ttsModel, options.voiceName, lang);
}

export async function speakGreeting(
  name: string,
  options?: {
    ttsLanguage?: TtsLanguageMode;
    ttsModel?: TtsModelId;
    uiLanguage?: UiLanguage;
    voiceName?: TtsVoiceName;
  }
): Promise<void> {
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

  const dataUrl = await fetchGeminiTtsDataUrl(
    text,
    ttsModel,
    voiceName,
    lang
  );
  if (mySeq !== speechRequestSeq) {
    return;
  }

  if (dataUrl) {
    try {
      const audio = new Audio(dataUrl);
      activeAudioElement = audio;
      await audio.play();
      return;
    } catch {
      // Fall back to Web Speech API if HTMLAudioElement playback is blocked
    }
  }

  speakWithBrowserFallback(text, lang);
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
