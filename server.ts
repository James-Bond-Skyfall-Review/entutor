import express from 'express';
import cors from 'cors';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from "vite";
import { WebSocketServer } from 'ws';
import http from 'http';
import { buildTutorPrompt } from './src/lib/prompts.ts';
import { expressErrorHandler, timeoutGuard, memoryGuard, logger, handleWsError } from './src/lib/middleware.ts';

dotenv.config();

// Global Process Error Handlers
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', { promise, reason });
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  // Initialize Guards
  memoryGuard();

  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());
  app.use(timeoutGuard(60)); // 60s timeout protection

  // Initialize Gemini
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  // Chat endpoint
  app.post('/api/chat', async (req, res, next) => {
    try {
      const { message, history, level } = req.body;
      if (!message) return res.status(400).json({ error: 'Message is required' });

      const result = await ai.models.generateContentStream({
        model: "gemini-3-flash-preview",
        contents: [
          ...(history || []),
          { role: 'user', parts: [{ text: message }] }
        ],
        config: {
          systemInstruction: buildTutorPrompt(level || 'beginner'),
        }
      });

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Transfer-Encoding', 'chunked');

      for await (const chunk of result) {
        const chunkText = chunk.text;
        if (chunkText) res.write(chunkText);
      }
      res.end();
    } catch (error: any) {
      next(error); // Delegate to Express Error Handler
    }
  });

  // WebSocket Live API Bridge
  wss.on('connection', async (clientWs, req) => {
    logger.info('Client connected to WebSocket');
    
    // Heartbeat mechanism to prevent ghost connections
    let isAlive = true;
    clientWs.on('pong', () => { isAlive = true; });
    const pingInterval = setInterval(() => {
      if (!isAlive) return clientWs.terminate();
      isAlive = false;
      clientWs.ping();
    }, 30000);

    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const level = (url.searchParams.get('level') as any) || 'beginner';

    try {
      const session = await ai.live.connect({
        model: "gemini-3.1-flash-live-preview", 
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: buildTutorPrompt(level),
        },
        callbacks: {
          onmessage: (msg: LiveServerMessage) => {
            if (clientWs.readyState === 1 /* OPEN */) {
              clientWs.send(JSON.stringify(msg));
            }
          },
          onerror: (error) => {
            handleWsError(clientWs, error, 'Gemini_Live_Callback');
          },
          onclose: (event: any) => {
            logger.info(`Gemini Live session closed: ${event.code} - ${event.reason}`);
            clientWs.close();
          }
        },
      });

      clientWs.on('message', (data) => {
        try {
          const payload = JSON.parse(data.toString());
          if (payload.audio) {
            session.sendRealtimeInput({
              audio: { 
                data: payload.audio, 
                mimeType: "audio/pcm;rate=16000" 
              },
            });
          }
          if (payload.text) {
            session.sendRealtimeInput({ text: payload.text });
          }
        } catch (err) {
          logger.error('WS message processing error:', err);
        }
      });

      clientWs.on('close', () => {
        clearInterval(pingInterval);
        session.close();
      });

      clientWs.on('error', (err) => {
        logger.error('Client WS error:', err);
        clearInterval(pingInterval);
        session.close();
      });

    } catch (error) {
      clearInterval(pingInterval);
      handleWsError(clientWs, error, 'WebSocket_Init');
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    logger.info(`Server running on port ${PORT}`);
  });

  // Global Express Error Handler (must be last)
  app.use(expressErrorHandler);
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
