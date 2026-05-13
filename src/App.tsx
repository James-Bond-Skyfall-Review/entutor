/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, User, Bot, Loader2, MessageSquare, Trash2, Mic, MicOff, Volume2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AudioRecorder, AudioPlayer } from './lib/audio_utils';
import { Onboarding } from './components/Onboarding';

interface Message {
  role: 'user' | 'model';
  parts: [{ text: string }];
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<AudioRecorder | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Handle Onboarding check
  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem('gemini_tutor_onboarding');
    if (!hasSeenOnboarding) {
      setShowOnboarding(true);
    }
  }, []);

  const completeOnboarding = () => {
    localStorage.setItem('gemini_tutor_onboarding', 'true');
    setShowOnboarding(false);
  };

  // Handle Live Mode
  const toggleLive = useCallback(async () => {
    if (isConnecting) return;

    if (isLive) {
      // Stop Live
      recorderRef.current?.stop();
      playerRef.current?.stop();
      wsRef.current?.close();
      setIsLive(false);
      return;
    }

    try {
      setIsConnecting(true);
      // Start Live
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}?level=${level}`);
      wsRef.current = ws;

      const player = new AudioPlayer();
      playerRef.current = player;

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Gemini Live API returns audio in serverContent.modelTurn.parts
          if (data.serverContent?.modelTurn?.parts) {
            for (const part of data.serverContent.modelTurn.parts) {
              if (part.inlineData?.data) {
                player.playBase64Chunk(part.inlineData.data);
              }
              if (part.text) {
                setMessages(prev => {
                  const last = prev[prev.length - 1];
                  if (last?.role === 'model') {
                    const newParts = [{ text: last.parts[0].text + part.text }];
                    return [...prev.slice(0, -1), { ...last, parts: newParts } as Message];
                  }
                  return [...prev, { role: 'model', parts: [{ text: part.text }] }];
                });
              }
            }
          }
        } catch (e) {
          console.error('WS Message Parse Error:', e);
        }
      };

      ws.onopen = async () => {
        const recorder = new AudioRecorder((base64) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ audio: base64 }));
          }
        });
        recorderRef.current = recorder;
        await recorder.start();
        setIsLive(true);
        setIsConnecting(false);
      };

      ws.onclose = () => {
        setIsLive(false);
        setIsConnecting(false);
      };

      ws.onerror = () => {
        setIsConnecting(false);
      };

    } catch (err) {
      console.error('Failed to start live mode:', err);
      setIsConnecting(false);
    }
  }, [isLive, level, isConnecting]);

  // Global Cleanup
  useEffect(() => {
    return () => {
      wsRef.current?.close();
      recorderRef.current?.stop();
      playerRef.current?.stop();
    };
  }, []);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      role: 'user',
      parts: [{ text: input.trim() }]
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    const modelMessage: Message = {
      role: 'model',
      parts: [{ text: '' }]
    };

    setMessages(prev => [...prev, modelMessage]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage.parts[0].text,
          history: messages,
          level: level
        })
      });

      if (!response.ok) throw new Error('Failed to send message');
      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let accumulatedText = '';

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        const chunk = decoder.decode(value, { stream: true });
        accumulatedText += chunk;
        
        setMessages(prev => {
          const newMessages = [...prev];
          const lastMsg = newMessages[newMessages.length - 1];
          if (lastMsg.role === 'model') {
            lastMsg.parts[0].text = accumulatedText;
          }
          return newMessages;
        });
      }
    } catch (error) {
      console.error('Chat error:', error);
      setMessages(prev => {
        const newMessages = [...prev];
        const lastMsg = newMessages[newMessages.length - 1];
        if (lastMsg.role === 'model' && !lastMsg.parts[0].text) {
          lastMsg.parts[0].text = "I'm sorry, I encountered an error. Please try again later.";
        }
        return newMessages;
      });
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50 text-slate-900 font-sans selection:bg-blue-100">
      <AnimatePresence>
        {showOnboarding && <Onboarding onComplete={completeOnboarding} />}
      </AnimatePresence>

      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200 sticky top-0 z-10 safe-top">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white">
            <MessageSquare size={18} />
          </div>
          <h1 className="font-semibold text-lg tracking-tight">Gemini Chat</h1>
        </div>
        <div className="flex items-center gap-2">
          <select 
            value={level}
            onChange={(e) => setLevel(e.target.value as any)}
            className="text-xs bg-slate-50 border-slate-200 rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-blue-500 transition-all font-medium"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <button 
            onClick={toggleLive}
            className={`p-2 rounded-full transition-all flex items-center justify-center ${
              isLive ? 'bg-red-500 text-white shadow-lg shadow-red-100 animate-pulse' : 
              isConnecting ? 'bg-slate-200 text-slate-400 animate-spin' :
              'bg-slate-100 text-slate-400 hover:bg-slate-200'
            }`}
            title={isLive ? "Stop Live Session" : isConnecting ? "Connecting..." : "Start Live Session"}
            disabled={isConnecting}
          >
            {isLive ? <Mic size={20} /> : isConnecting ? <Loader2 size={20} /> : <MicOff size={20} />}
          </button>
          <button 
            onClick={clearChat}
            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
            title="Clear chat"
          >
            <Trash2 size={20} />
          </button>
        </div>
      </header>

      {/* Messages */}
      <main 
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-6 space-y-6 scroll-smooth no-scrollbar"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center opacity-40 px-8">
            <Bot size={48} className="mb-4 text-blue-600" />
            <p className="text-lg font-medium">Hello! I'm Gemini.</p>
            <p className="text-sm">How can I help you today?</p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                  msg.role === 'user' ? 'bg-blue-100 text-blue-600' : 'bg-slate-200 text-slate-600'
                }`}>
                  {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                </div>
                <div className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-[15px] leading-relaxed shadow-sm ${
                  msg.role === 'user' 
                    ? 'bg-blue-600 text-white rounded-tr-none' 
                    : 'bg-white text-slate-800 border border-slate-100 rounded-tl-none'
                }`}>
                  {msg.parts[0].text}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
        {isLoading && (
          <div className="flex gap-3">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center">
              <Bot size={16} />
            </div>
            <div className="bg-white border border-slate-100 px-4 py-2.5 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-2">
              <Loader2 size={16} className="animate-spin text-slate-400" />
              <span className="text-slate-400 text-sm italic">Thinking...</span>
            </div>
          </div>
        )}
      </main>

      {/* Input */}
      <footer className="p-4 bg-white border-t border-slate-200 safe-bottom">
        <div className="max-w-3xl mx-auto flex items-end gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-1.5 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
          <div className="flex-shrink-0 flex items-center pl-2 pb-2">
            {isLive && <Volume2 size={18} className="text-blue-500 animate-bounce" />}
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Type a message..."
            className="flex-1 max-h-32 min-h-[44px] bg-transparent border-none focus:ring-0 resize-none py-2.5 px-3 text-[15px] leading-snug"
            rows={1}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className={`p-2.5 rounded-xl transition-all ${
              input.trim() && !isLoading 
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-100 active:scale-95' 
                : 'text-slate-300'
            }`}
          >
            <Send size={20} />
          </button>
        </div>
        <p className="text-[10px] text-center text-slate-400 mt-2">
          Gemini 3 Flash • Built with AI Studio
        </p>
      </footer>
    </div>
  );
}
