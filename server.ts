import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const ALLOWED_TTS_MODELS = new Set([
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
]);
const MAX_CACHE_ENTRIES = 120;
const ttsCache = new Map<string, string>();

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawVoice =
      typeof req.body?.voiceName === 'string' ? req.body.voiceName.trim() : 'Kore';
    const rawModel =
      typeof req.body?.ttsModel === 'string'
        ? req.body.ttsModel.trim()
        : 'gemini-3.8-flash-tts';
    const lang = req.body?.lang === 'ko' ? 'ko' : 'en';

    if (!rawText || rawText.length > 240) {
      res.status(400).json({ error: 'Text must be between 1 and 240 characters.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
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
      res.json({
        audioBase64: cached,
        mimeType: 'audio/wav',
        model: primaryModel,
        cached: true,
      });
      return;
    }

    try {
      const ai = getAiClient();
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
        res.status(502).json({ error: 'No audio data returned by TTS model.' });
        return;
      }

      if (ttsCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) {
          ttsCache.delete(oldestKey);
        }
      }
      ttsCache.set(cacheKey, base64Audio);

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        model: usedModel,
        cached: false,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'TTS generation failed.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
