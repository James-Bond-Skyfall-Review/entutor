# Gemini AI Language Tutor

A production-ready mobile-friendly chat application powered by Gemini 2.0 Flash Live API and Express.
Optimized for voice-to-voice interaction and text-based language tutoring.

## Features

- **Live Mode**: Real-time voice interaction using Gemini 2.0 Flash Live API via WebSockets.
- **Streaming Chat**: Standard text chat with streaming responses for high perceived performance.
- **Language Tutor Mode**: Specialized prompts for Beginner, Intermediate, and Advanced learners.
- **Mobile First**: Responsive UI built with Tailwind CSS and Framer Motion.
- **Audio Engineering**: PCM16 encoding/decoding with jitter filtering for smooth playback.

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, Lucide icons, Framer Motion.
- **Backend**: Express, ws (WebSocket), @google/genai SDK.
- **AI**: Gemini 3 Flash (Text), Gemini 2.0 Flash Live (Voice).

## Setup

1. Copy `.env.example` to `.env`.
2. Add your `GEMINI_API_KEY`.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev`: Starts Express server with Vite middleware.
- `npm run build`: Compiles frontend assets and bundles the backend server.
- `npm run start`: Runs the production-ready CJS bundle.
- `npm run lint`: Checks for TypeScript errors.
