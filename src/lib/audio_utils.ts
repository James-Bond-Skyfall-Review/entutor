/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export class AudioRecorder {
  private audioContext: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private onAudioData: (base64Data: string) => void;

  constructor(onAudioData: (base64Data: string) => void) {
    this.onAudioData = onAudioData;
  }

  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000
        } 
      });
      
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioContext = new AudioContextClass({ sampleRate: 16000 });

      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      this.source = this.audioContext.createMediaStreamSource(this.stream);
      this.processor = this.audioContext.createScriptProcessor(2048, 1, 1);

      this.processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcm16Data = this.float32ToPcm16(inputData);
        
        // Use a more efficient way to build base64
        let binary = '';
        const bytes = new Uint8Array(pcm16Data.buffer);
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        this.onAudioData(btoa(binary));
      };

      this.source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);
    } catch (err) {
      console.error('Microphone error:', err);
      throw err;
    }
  }

  stop() {
    if (this.processor) {
      this.processor.onaudioprocess = null;
      this.processor.disconnect();
    }
    if (this.source) this.source.disconnect();
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.audioContext) this.audioContext.close();
    
    this.processor = null;
    this.source = null;
    this.stream = null;
    this.audioContext = null;
  }

  private float32ToPcm16(f32: Float32Array): Int16Array {
    const pcm = new Int16Array(f32.length);
    for (let i = 0; i < f32.length; i++) {
      const s = Math.max(-1, Math.min(1, f32[i]));
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm;
  }
}

export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private nextStartTime: number = 0;
  private sampleRate: number = 24000;
  private isProcessing: boolean = false;
  private audioQueue: Float32Array[] = [];
  private maxQueueSize: number = 25; // Prevent memory leak

  constructor() {
    this.init();
  }

  private init() {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.audioContext = new AudioContextClass({ sampleRate: this.sampleRate });
    this.nextStartTime = 0;
  }

  async resume() {
    if (this.audioContext?.state === 'suspended') {
      await this.audioContext.resume();
    }
  }

  async playBase64Chunk(base64: string) {
    if (!this.audioContext || this.audioContext.state === 'closed') return;
    
    try {
      await this.resume();

      const binary = atob(base64);
      const buffer = new ArrayBuffer(binary.length);
      const view = new Uint8Array(buffer);
      for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i);
      
      const pcm16 = new Int16Array(buffer);
      const f32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) f32[i] = pcm16[i] / 32768.1;

      if (this.audioQueue.length < this.maxQueueSize) {
        this.audioQueue.push(f32);
        this.processQueue();
      }
    } catch (err) {
      console.error('Audio chunk error:', err);
    }
  }

  private processQueue() {
    if (!this.audioContext || this.isProcessing || this.audioQueue.length === 0) return;

    this.isProcessing = true;
    while (this.audioQueue.length > 0) {
      const data = this.audioQueue.shift();
      if (!data) break;

      const buffer = this.audioContext.createBuffer(1, data.length, this.sampleRate);
      buffer.getChannelData(0).set(data);

      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioContext.destination);

      const now = this.audioContext.currentTime;
      // Jitter buffer: 0.05s lookahead to prevent gaps
      if (this.nextStartTime < now) {
        this.nextStartTime = now + 0.05;
      }
      
      source.start(this.nextStartTime);
      this.nextStartTime += buffer.duration;
    }
    this.isProcessing = false;
  }

  stop() {
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.audioQueue = [];
    this.nextStartTime = 0;
  }
}
