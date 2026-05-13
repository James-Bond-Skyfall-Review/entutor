/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, Globe, Zap, MessageSquare, ArrowRight, X } from 'lucide-react';

interface OnboardingProps {
  onComplete: () => void;
}

const steps = [
  {
    title: "Welcome to Gemini Tutor",
    description: "Your personal AI language companion. Practice speaking and writing in any language with real-time feedback.",
    icon: <Globe className="w-12 h-12 text-blue-500" />,
    color: "bg-blue-50"
  },
  {
    title: "Adaptive Learning",
    description: "Choose your level: Beginner, Intermediate, or Advanced. Gemini adjusts its vocabulary and complexity to match your needs.",
    icon: <Zap className="w-12 h-12 text-amber-500" />,
    color: "bg-amber-50"
  },
  {
    title: "Go Hands-Free",
    description: "Tap the microphone to start a Live Session. Speak naturally—Gemini listens and responds instantly with voice.",
    icon: <Mic className="w-12 h-12 text-red-500" />,
    color: "bg-red-50"
  },
  {
    title: "Natural Translation",
    description: "Stuck on a word? Use [TRANSLATE] markers or just ask. Gemini provides context-aware help without breaking the flow.",
    icon: <MessageSquare className="w-12 h-12 text-indigo-500" />,
    color: "bg-indigo-50"
  }
];

export function Onboarding({ onComplete }: OnboardingProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const next = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(curr => curr + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden relative"
      >
        <button 
          onClick={onComplete}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors z-10"
        >
          <X size={20} />
        </button>

        <div className="p-8 pb-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col items-center text-center"
            >
              <div className={`p-6 rounded-full mb-6 ${steps[currentStep].color}`}>
                {steps[currentStep].icon}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">
                {steps[currentStep].title}
              </h2>
              <p className="text-slate-600 leading-relaxed min-h-[5rem]">
                {steps[currentStep].description}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="p-8 pt-4 flex flex-col gap-4">
          {/* Progress dots */}
          <div className="flex justify-center gap-2 mb-2">
            {steps.map((_, i) => (
              <div 
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === currentStep ? 'w-6 bg-blue-500' : 'w-1.5 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <button
            onClick={next}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-lg shadow-blue-100"
          >
            {currentStep === steps.length - 1 ? 'Get Started' : 'Next'}
            <ArrowRight size={18} />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
