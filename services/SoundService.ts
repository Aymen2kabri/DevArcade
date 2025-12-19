import { GoogleGenAI, Modality } from "@google/genai";

class SoundService {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private ai: GoogleGenAI;
  private audioCache: Map<string, AudioBuffer> = new Map();
  private readonly SAMPLE_RATE = 24000;

  constructor() {
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)({
          sampleRate: this.SAMPLE_RATE
      });
      this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    } catch (e) {
      console.warn('AudioContext or AI not supported', e);
    }
  }

  toggle(enabled: boolean) {
    this.enabled = enabled;
    if (enabled && this.ctx?.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /**
   * Speaks the text using Gemini TTS (Funny Voice) or fallback to Browser TTS
   */
  async speak(text: string) {
    if (!this.enabled) return;
    
    // Auto-resume if suspended (common browser policy fix)
    if (this.ctx?.state === 'suspended') {
        try { await this.ctx.resume(); } catch(e) {}
    }

    // 1. Check Cache
    if (this.audioCache.has(text)) {
        this.playBuffer(this.audioCache.get(text)!);
        return;
    }

    // 2. Try Gemini TTS
    try {
        if (!process.env.API_KEY) throw new Error("No API Key");

        // Add some flavor to the prompt to encourage intonation
        const promptText = `Say this cheerfully and dramatically: ${text}`;

        const response = await this.ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text: promptText }] }],
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                    voiceConfig: {
                        // 'Puck' is playful/impish
                        prebuiltVoiceConfig: { voiceName: 'Puck' } 
                    }
                }
            }
        });

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
            const buffer = await this.decodePCM(base64Audio);
            if (buffer) {
                this.audioCache.set(text, buffer);
                this.playBuffer(buffer);
                return;
            }
        }
    } catch (e) {
        console.warn("Gemini TTS Failed, using fallback. Error:", e);
    }

    // 3. Fallback to Browser TTS (with funny pitch)
    this.fallbackSpeak(text);
  }

  /**
   * Manual PCM Decoding for Gemini TTS Raw Output
   * Gemini returns raw PCM 16-bit mono at 24kHz (usually)
   */
  private async decodePCM(base64String: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    try {
        const binaryString = atob(base64String);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        // Convert Uint8Array bytes to Int16Array samples
        const dataInt16 = new Int16Array(bytes.buffer);
        const numChannels = 1; // Gemini TTS is usually mono
        
        // Create buffer
        const buffer = this.ctx.createBuffer(numChannels, dataInt16.length, this.SAMPLE_RATE);
        const channelData = buffer.getChannelData(0);

        // Normalize 16-bit integer to float [-1.0, 1.0]
        for (let i = 0; i < dataInt16.length; i++) {
            channelData[i] = dataInt16[i] / 32768.0;
        }

        return buffer;
    } catch (e) {
        console.error("PCM Decode Error", e);
        return null;
    }
  }

  private playBuffer(buffer: AudioBuffer) {
      if (!this.ctx) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.ctx.destination);
      source.start(0);
  }

  private fallbackSpeak(text: string) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.2;
    // Random high pitch to sound "funny" and robotic
    utterance.pitch = 1.2 + (Math.random() * 0.4); 
    window.speechSynthesis.speak(utterance);
  }

  // --- FUNNY ARCADE SFX ---

  playBonk() {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    // Spring/Boing sound: Sine wave sweeping low-high-low quickly
    osc.type = 'sine';
    osc.frequency.setValueAtTime(100, t);
    osc.frequency.linearRampToValueAtTime(300, t + 0.1);
    osc.frequency.linearRampToValueAtTime(100, t + 0.3);

    // Envelope
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(t + 0.3);
  }

  playElimination() {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    
    // Cartoon "falling" whistle + pop
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.4);
    
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.4);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(t + 0.4);
  }

  playWin() {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    
    const t = this.ctx.currentTime;
     
    // Simple Arpeggio (Fanfare)
    [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
         const osc = this.ctx!.createOscillator();
         const g = this.ctx!.createGain();
         osc.type = 'square';
         osc.frequency.value = freq;
         g.gain.value = 0.1;
         g.gain.exponentialRampToValueAtTime(0.01, t + 0.2 + (i*0.1));
         osc.connect(g);
         g.connect(this.ctx!.destination);
         osc.start(t + (i*0.1));
         osc.stop(t + 0.5 + (i*0.1));
     });
  }

  playTick(urgency: number) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    // High pitched tick
    osc.type = 'square';
    osc.frequency.setValueAtTime(800 + (urgency * 200), t);
    
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(t + 0.05);
  }

  playZap() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.linearRampToValueAtTime(800, t + 0.1);
    
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(t + 0.2);
  }

  playCrash() {
    if (!this.enabled || !this.ctx) return;
    // White noise burst
    const bufferSize = this.ctx.sampleRate * 0.5; // 0.5 sec
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.5);
    
    noise.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }
}

export const soundService = new SoundService();