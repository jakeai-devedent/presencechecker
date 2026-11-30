import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

const ALLOWED_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const ALLOWED_TTS_MODELS = new Set([
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
]);
const MAX_CACHE_ENTRIES = 120;
const ttsCache = new Map<string, string>();

let aiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(apiKey: string): GoogleGenAI {
  if (!aiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    aiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function synthesizeWithModel(
  ai: GoogleGenAI,
  model: string,
  text: string,
  style: string,
  voiceName: string
): Promise<string | undefined> {
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
}

type VercelRequest = IncomingMessage & {
  body?: unknown;
};

type VercelResponse = ServerResponse & {
  status?: (code: number) => VercelResponse;
  json?: (body: unknown) => void;
};

function sendJson(res: VercelResponse, statusCode: number, body: unknown): void {
  if (typeof res.status === 'function') {
    const withStatus = res.status(statusCode);
    if (typeof withStatus.json === 'function') {
      withStatus.json(body);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  const rawVoice =
    typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Kore';
  const rawModel =
    typeof body.ttsModel === 'string'
      ? body.ttsModel.trim()
      : 'gemini-3.8-flash-tts';
  const lang = body.lang === 'ko' ? 'ko' : 'en';

  if (!rawText || rawText.length > 240) {
    sendJson(res, 400, {
      error: 'Text must be between 1 and 240 characters.',
    });
    return;
  }

  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    sendJson(res, 503, {
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
    return;
  }

  const voiceName = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Kore';
  const primaryModel = ALLOWED_TTS_MODELS.has(rawModel)
    ? rawModel
    : 'gemini-3.8-flash-tts';
  const cacheKey = `${primaryModel}:${voiceName}:${lang}:${rawText}`;

  const cached = ttsCache.get(cacheKey);
  if (cached) {
    sendJson(res, 200, {
      audioBase64: cached,
      mimeType: 'audio/wav',
      model: primaryModel,
      cached: true,
    });
    return;
  }

  try {
    const ai = getAiClient(apiKey);
    const style =
      lang === 'ko'
        ? 'Speak like a warm, friendly native Korean person in natural everyday conversation, with smooth pacing, gentle intonation, and a soft polite ending—never robotic.'
        : 'Speak like a warm, natural, friendly human host in relaxed conversation, with smooth phrasing and clear pronunciation.';

    let usedModel = primaryModel;
    let base64Audio: string | undefined;

    try {
      base64Audio = await synthesizeWithModel(
        ai,
        primaryModel,
        rawText,
        style,
        voiceName
      );
    } catch (primaryErr) {
      if (primaryModel === 'gemini-3.8-flash-tts') {
        usedModel = 'gemini-3.8-flash-lite-tts';
        base64Audio = await synthesizeWithModel(
          ai,
          usedModel,
          rawText,
          style,
          voiceName
        );
      } else {
        throw primaryErr;
      }
    }

    if (!base64Audio) {
      sendJson(res, 502, { error: 'No audio data returned by TTS model.' });
      return;
    }

    if (ttsCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) {
        ttsCache.delete(oldestKey);
      }
    }
    ttsCache.set(cacheKey, base64Audio);

    sendJson(res, 200, {
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
      model: usedModel,
      cached: false,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'TTS generation failed.';
    sendJson(res, 500, { error: message });
  }
}
