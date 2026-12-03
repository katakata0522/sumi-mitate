/**
 * 墨見立 SUMI-MITATE — Web Audio API Synthesis Engine
 * Synthesizes:
 *  - Organic Sumi brush-on-washi friction (起筆・運筆・払い) using Pink Noise + velocity-tracked filters
 *  - Power-scaled slam impact, gold shimmer, vermilion seal stamp
 *  - Warm Concert-Hall Grand Piano synthesis for Beethoven's "Pathétique" BGM (filtered harmonics + hall reverb)
 */
(function (exports) {
  'use strict';

  const SHIMMER_FREQS = [1318.5, 1568.0, 2093.0, 2637.0, 3136.0];
  const PIANO_HARMONICS = [
    { mult: 1, detune: -1.8, amp: 0.72, type: 'triangle' },
    { mult: 1, detune: 1.8, amp: 0.68, type: 'sine' },
    { mult: 2, detune: 0.5, amp: 0.34, type: 'sine' },
    { mult: 3, detune: -0.6, amp: 0.14, type: 'sine' },
    { mult: 4, detune: 1.0, amp: 0.05, type: 'sine' }
  ];
  const PATHETIQUE_SEQUENCE = [
    // Phrase 1: Grave -> Allegro molto e con brio (C minor dramatic rising motif)
    [130.81, 261.63, 311.13, 392.00],
    [130.81, 261.63],
    [196.00, 293.66, 392.00],
    [130.81, 311.13],
    [174.61, 349.23, 415.30],
    [130.81, 392.00],
    [196.00, 415.30, 493.88],
    [261.63, 523.25],
    // Phrase 2: F minor -> D dim7 -> G7 tension build
    [174.61, 349.23, 415.30, 523.25],
    [174.61, 349.23],
    [155.56, 311.13, 392.00, 466.16],
    [155.56, 392.00],
    [146.83, 293.66, 349.23, 440.00],
    [146.83, 349.23],
    [196.00, 293.66, 392.00, 493.88],
    [196.00, 493.88],
    // Phrase 3: Climax & cadence resolution (Ab -> Fm6 -> G7 -> Cm)
    [207.65, 311.13, 415.30, 523.25],
    [207.65, 415.30],
    [174.61, 293.66, 349.23, 440.00],
    [174.61, 349.23],
    [196.00, 311.13, 392.00, 523.25],
    [196.00, 293.66, 392.00, 493.88],
    [130.81, 261.63, 311.13, 523.25],
    [130.81, 196.00, 261.63]
  ];

  class SoundEngine {
    constructor(options = {}) {
      this.audioCtx = null;
      this.masterBus = null;
      this.pianoBus = null;
      this.speakerGain = null;
      this.recordDest = null;
      this.cachedSlamNoiseBuffer = null;
      this.cachedPinkNoiseBuffer = null;
      this.bgmIntervalId = null;
      this.nextNoteTime = 0;
      this.bgmStep = 0;
      this.getState = options.getState || (() => ({ soundEnabled: true, phase: 'idle' }));

      this.brushSource = null;
      this.brushBandpass = null;
      this.brushLowpass = null;
      this.brushGain = null;
      this.brushIdleTimer = null;
      this.lastGoldSparkleTime = 0;
      this.lastTimelapsePulseTime = 0;
    }

    ensureAudioContext(forceForRecording = false) {
      const st = this.getState();
      if (!st.soundEnabled && !forceForRecording && !st.isRecordingVideo) return null;
      if (
        !forceForRecording &&
        !st.isRecordingVideo &&
        typeof navigator !== 'undefined' &&
        navigator.userActivation &&
        !navigator.userActivation.hasBeenActive
      ) {
        return null;
      }
      if (!this.audioCtx && typeof window !== 'undefined') {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
          this.masterBus = this.audioCtx.createGain();
          this.speakerGain = this.audioCtx.createGain();
          this.masterBus.connect(this.speakerGain);
          this.speakerGain.connect(this.audioCtx.destination);
          if (typeof this.audioCtx.createMediaStreamDestination === 'function') {
            this.recordDest = this.audioCtx.createMediaStreamDestination();
            this.masterBus.connect(this.recordDest);
          }
          this.initWarmPianoBus(this.audioCtx);
        }
      }
      if (this.audioCtx) {
        if (this.speakerGain) {
          this.speakerGain.gain.setValueAtTime(st.soundEnabled ? 1.0 : 0.0, this.audioCtx.currentTime);
        }
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
      }
      return this.audioCtx;
    }

    /**
     * Builds a zero-asset concert-hall ambience bus for the Pathétique piano
     * (warm cabinet lowpass + dual damped delay reflections) so it sounds resonant
     * rather than dry chiptune oscillators.
     */
    initWarmPianoBus(ctx) {
      try {
        const input = ctx.createGain();
        const dry = ctx.createGain();
        dry.gain.value = 0.78;

        const bodyFilter = ctx.createBiquadFilter();
        bodyFilter.type = 'lowpass';
        bodyFilter.frequency.value = 2350;
        bodyFilter.Q.value = 0.65;

        const delayL = ctx.createDelay(0.5);
        delayL.delayTime.value = 0.067;
        const delayR = ctx.createDelay(0.5);
        delayR.delayTime.value = 0.113;

        const dampL = ctx.createBiquadFilter();
        dampL.type = 'lowpass';
        dampL.frequency.value = 1400;
        const dampR = ctx.createBiquadFilter();
        dampR.type = 'lowpass';
        dampR.frequency.value = 1150;

        const fbL = ctx.createGain();
        fbL.gain.value = 0.28;
        const fbR = ctx.createGain();
        fbR.gain.value = 0.24;

        const wet = ctx.createGain();
        wet.gain.value = 0.34;

        input.connect(bodyFilter);
        bodyFilter.connect(dry);
        dry.connect(this.masterBus);

        bodyFilter.connect(delayL);
        delayL.connect(dampL);
        dampL.connect(wet);
        dampL.connect(fbL);
        fbL.connect(delayR);

        bodyFilter.connect(delayR);
        delayR.connect(dampR);
        dampR.connect(wet);
        dampR.connect(fbR);
        fbR.connect(delayL);

        wet.connect(this.masterBus);
        this.pianoBus = input;
      } catch (_) {
        this.pianoBus = this.masterBus;
      }
    }

    getOutputNode(ctx) {
      return this.masterBus || ctx.destination;
    }

    getRecordingAudioTracks() {
      const ctx = this.ensureAudioContext(true);
      if (!ctx || !this.recordDest || !this.recordDest.stream) return [];
      return this.recordDest.stream.getAudioTracks();
    }

    getSlamNoiseBuffer(ctx) {
      if (this.cachedSlamNoiseBuffer && this.cachedSlamNoiseBuffer.sampleRate === ctx.sampleRate) {
        return this.cachedSlamNoiseBuffer;
      }
      const bufferSize = Math.floor(ctx.sampleRate * 0.25);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      const attackSamples = ctx.sampleRate * 0.018;
      const decaySamples = ctx.sampleRate * 0.065;

      for (let i = 0; i < bufferSize; i++) {
        const env = i < attackSamples
          ? i / attackSamples
          : Math.exp(-(i - attackSamples) / decaySamples);
        output[i] = (Math.random() * 2 - 1) * env;
      }
      this.cachedSlamNoiseBuffer = noiseBuffer;
      return noiseBuffer;
    }

    getPinkNoiseBuffer(ctx) {
      if (this.cachedPinkNoiseBuffer && this.cachedPinkNoiseBuffer.sampleRate === ctx.sampleRate) {
        return this.cachedPinkNoiseBuffer;
      }
      const bufferSize = Math.floor(ctx.sampleRate * 2.0);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      this.cachedPinkNoiseBuffer = buffer;
      return buffer;
    }

    startBrushStroke(tool = 'sumi', brushSize = 13) {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      this.stopBrushNodesImmediate();

      const out = this.getOutputNode(ctx);
      const now = ctx.currentTime;

      const touchOsc = ctx.createOscillator();
      const touchGain = ctx.createGain();
      touchOsc.type = 'sine';
      const baseTouchFreq = tool === 'eraser' ? 140 : Math.max(85, 165 - brushSize * 2.2);
      touchOsc.frequency.setValueAtTime(baseTouchFreq, now);
      touchOsc.frequency.exponentialRampToValueAtTime(42, now + 0.045);

      touchGain.gain.setValueAtTime(0.05, now);
      touchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      touchOsc.connect(touchGain);
      touchGain.connect(out);
      touchOsc.onended = () => {
        touchOsc.disconnect();
        touchGain.disconnect();
      };
      touchOsc.start(now);
      touchOsc.stop(now + 0.055);

      const source = ctx.createBufferSource();
      source.buffer = this.getPinkNoiseBuffer(ctx);
      source.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      const initFreq = tool === 'eraser' ? 360 : Math.max(340, 680 - brushSize * 10);
      bandpass.frequency.setValueAtTime(initFreq, now);
      bandpass.Q.setValueAtTime(tool === 'eraser' ? 1.8 : 1.15, now);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(1650, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.012, now);

      source.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(out);
      source.start(now);

      this.brushSource = source;
      this.brushBandpass = bandpass;
      this.brushLowpass = lowpass;
      this.brushGain = gain;

      this.scheduleBrushIdleFade();
    }

    updateBrushStroke(speed, brushSize = 13, tool = 'sumi') {
      if (!this.brushGain || !this.brushBandpass || !this.audioCtx) return;
      const st = this.getState();
      if (!st.soundEnabled) {
        this.stopBrushNodesImmediate();
        return;
      }

      const now = this.audioCtx.currentTime;
      const clampedSpeed = Math.min(80, Math.max(0, speed));

      const sizeOffset = Math.max(0, (26 - brushSize) * 14);
      const targetFreq = tool === 'eraser'
        ? 300 + clampedSpeed * 6.5
        : 320 + sizeOffset + clampedSpeed * 11.5;

      const sizeVolBoost = 0.85 + (brushSize / 26) * 0.45;
      const targetGain = Math.min(0.14, (0.018 + clampedSpeed * 0.0018) * sizeVolBoost);

      this.brushBandpass.frequency.setTargetAtTime(targetFreq, now, 0.02);
      this.brushGain.gain.setTargetAtTime(targetGain, now, 0.018);

      if (tool === 'gold' && clampedSpeed > 8 && now - this.lastGoldSparkleTime > 0.09) {
        this.lastGoldSparkleTime = now;
        const out = this.getOutputNode(this.audioCtx);
        const osc = this.audioCtx.createOscillator();
        const g = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2200 + Math.random() * 1100, now);
        g.gain.setValueAtTime(0.008, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(g);
        g.connect(out);
        osc.onended = () => {
          osc.disconnect();
          g.disconnect();
        };
        osc.start(now);
        osc.stop(now + 0.095);
      }

      this.scheduleBrushIdleFade();
    }

    scheduleBrushIdleFade() {
      if (this.brushIdleTimer) {
        clearTimeout(this.brushIdleTimer);
      }
      this.brushIdleTimer = setTimeout(() => {
        if (this.brushGain && this.audioCtx) {
          this.brushGain.gain.setTargetAtTime(0.0001, this.audioCtx.currentTime, 0.025);
        }
      }, 55);
    }

    endBrushStroke(lastSpeed = 0) {
      if (this.brushIdleTimer) {
        clearTimeout(this.brushIdleTimer);
        this.brushIdleTimer = null;
      }
      if (!this.brushSource || !this.brushGain || !this.audioCtx) return;

      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const src = this.brushSource;
      const bp = this.brushBandpass;
      const lp = this.brushLowpass;
      const gn = this.brushGain;

      this.brushSource = null;
      this.brushBandpass = null;
      this.brushLowpass = null;
      this.brushGain = null;

      if (lastSpeed > 14 && bp) {
        bp.frequency.setTargetAtTime(1350, now, 0.02);
        gn.gain.setTargetAtTime(0.065, now, 0.01);
        gn.gain.setTargetAtTime(0.0001, now + 0.025, 0.025);
      } else {
        gn.gain.setTargetAtTime(0.0001, now, 0.02);
      }

      setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
          bp.disconnect();
          lp.disconnect();
          gn.disconnect();
        } catch (_) {}
      }, 110);
    }

    playTimelapseBrushPulse(tool = 'sumi', brushSize = 13, speed = 18) {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - this.lastTimelapsePulseTime < 0.052) return;
      this.lastTimelapsePulseTime = now;

      const out = this.getOutputNode(ctx);
      const src = ctx.createBufferSource();
      src.buffer = this.getPinkNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const baseFreq = tool === 'gold' ? 920 : (tool === 'white' ? 680 : Math.max(420, 780 - brushSize * 12));
      const sweepFreq = Math.min(2200, baseFreq + Math.min(60, speed) * 14);
      bp.frequency.setValueAtTime(baseFreq, now);
      bp.frequency.exponentialRampToValueAtTime(sweepFreq, now + 0.042);
      bp.Q.setValueAtTime(1.35, now);

      const gain = ctx.createGain();
      const peakGain = Math.min(0.048, 0.022 + (brushSize / 26) * 0.018);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      const offset = Math.random() * 1.4;
      src.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        gain.disconnect();
      };
      src.start(now, offset, 0.052);
    }

    stopBrushNodesImmediate() {
      this.stopChargeSound();
      if (this.brushIdleTimer) {
        clearTimeout(this.brushIdleTimer);
        this.brushIdleTimer = null;
      }
      if (this.brushSource) {
        try {
          this.brushSource.stop();
          this.brushSource.disconnect();
          this.brushBandpass.disconnect();
          this.brushLowpass.disconnect();
          this.brushGain.disconnect();
        } catch (_) {}
        this.brushSource = null;
        this.brushBandpass = null;
        this.brushLowpass = null;
        this.brushGain = null;
      }
    }

    startChargeSound() {
      this.stopChargeSound();
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const out = this.getOutputNode(ctx);
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(52, now);
      osc.frequency.exponentialRampToValueAtTime(124, now + 1.3);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(160, now);
      filter.frequency.exponentialRampToValueAtTime(460, now + 1.3);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.35);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);

      this.chargeOsc = osc;
      this.chargeFilter = filter;
      this.chargeGain = gain;
    }

    stopChargeSound() {
      if (!this.chargeOsc || !this.audioCtx) return;
      const osc = this.chargeOsc;
      const filter = this.chargeFilter;
      const gain = this.chargeGain;
      this.chargeOsc = null;
      this.chargeFilter = null;
      this.chargeGain = null;

      try {
        const now = this.audioCtx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.018);
        setTimeout(() => {
          try {
            osc.stop();
            osc.disconnect();
            filter.disconnect();
            gain.disconnect();
          } catch (_) {}
        }, 70);
      } catch (_) {}
    }

    /**
     * Synthesizes slam impact scaled authentically by physical charge power (0=繊細, 1=標準, 2=豪快).
     */
    playSlamSound(isPink = false, power = 1) {
      this.stopChargeSound();
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const out = this.getOutputNode(ctx);
      const now = ctx.currentTime;
      const pMult = power === 2 ? 1.24 : (power === 0 ? 0.78 : 1.0);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(isPink ? 128 : (power === 2 ? 88 : 98), now);
      subOsc.frequency.exponentialRampToValueAtTime(power === 2 ? 22 : 28, now + 0.44 * pMult);
      subGain.gain.setValueAtTime(Math.min(0.66, 0.50 * pMult), now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46 * pMult);
      subOsc.connect(subGain);
      subGain.connect(out);
      subOsc.onended = () => {
        subOsc.disconnect();
        subGain.disconnect();
      };
      subOsc.start(now);
      subOsc.stop(now + 0.48 * pMult);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isPink ? 210 : (power === 2 ? 142 : 162), now);
      osc.frequency.exponentialRampToValueAtTime(isPink ? 42 : 24, now + 0.36);

      gain.gain.setValueAtTime(Math.min(0.68, 0.56 * pMult), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.39);

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = this.getSlamNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isPink ? 2100 : (power === 2 ? 1900 : 1600), now);
      filter.frequency.exponentialRampToValueAtTime(680, now + 0.24);
      filter.Q.setValueAtTime(1.15, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(Math.min(0.62, 0.48 * pMult), now);
      noiseGain.gain.exponentialRampToValueAtTime(0.008, now + 0.25);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(out);
      whiteNoise.onended = () => {
        whiteNoise.disconnect();
        filter.disconnect();
        noiseGain.disconnect();
      };
      whiteNoise.start(now);
    }

    playGoldShimmerSound() {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const out = this.getOutputNode(ctx);
      const now = ctx.currentTime;

      SHIMMER_FREQS.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.045;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.042, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        osc.connect(gain);
        gain.connect(out);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }

    playStampSound() {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const out = this.getOutputNode(ctx);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.2);
    }

    /**
     * Warm acoustic-inspired piano voice with per-note hammer brightness filter envelope
     * routed through the concert-hall delay/damp bus.
     */
    triggerPianoVoice(ctx, freq, startTime, duration, volume) {
      const targetOut = this.pianoBus || this.getOutputNode(ctx);
      const noteFilter = ctx.createBiquadFilter();
      noteFilter.type = 'lowpass';
      const brightPeak = Math.min(4800, freq * 6.5);
      const warmTail = Math.max(520, freq * 2.1);
      noteFilter.frequency.setValueAtTime(brightPeak, startTime);
      noteFilter.frequency.exponentialRampToValueAtTime(warmTail, startTime + Math.min(0.28, duration * 0.7));

      const noteEnv = ctx.createGain();
      noteEnv.gain.setValueAtTime(0.0001, startTime);
      noteEnv.gain.linearRampToValueAtTime(volume, startTime + 0.009);
      noteEnv.gain.exponentialRampToValueAtTime(Math.max(0.0008, volume * 0.36), startTime + Math.min(0.14, duration * 0.38));
      noteEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      noteFilter.connect(noteEnv);
      noteEnv.connect(targetOut);

      for (const h of PIANO_HARMONICS) {
        const osc = ctx.createOscillator();
        const hGain = ctx.createGain();
        osc.type = h.type;
        osc.frequency.setValueAtTime(freq * h.mult, startTime);
        if (h.detune) {
          osc.detune.setValueAtTime(h.detune, startTime);
        }
        hGain.gain.setValueAtTime(h.amp * 0.55, startTime);

        osc.connect(hGain);
        hGain.connect(noteFilter);
        osc.onended = () => {
          osc.disconnect();
          hGain.disconnect();
        };
        osc.start(startTime);
        osc.stop(startTime + duration + 0.03);
      }

      setTimeout(() => {
        try {
          noteFilter.disconnect();
          noteEnv.disconnect();
        } catch (_) {}
      }, Math.ceil((duration + 0.25) * 1000));
    }

    startPathetiqueBgm() {
      this.stopPathetiqueBgm();
      const ctx = this.ensureAudioContext();
      if (!ctx) return;

      const stepDurationSec = 0.145;
      const lookaheadWindowSec = 0.18;
      this.bgmStep = 0;
      this.nextNoteTime = ctx.currentTime + 0.02;

      const scheduleNotes = () => {
        const st = this.getState();
        if ((!st.soundEnabled && !st.isRecordingVideo) || st.phase !== 'showcase') {
          this.stopPathetiqueBgm();
          return;
        }
        while (this.nextNoteTime < ctx.currentTime + lookaheadWindowSec) {
          const stepInCycle = this.bgmStep % PATHETIQUE_SEQUENCE.length;
          const chord = PATHETIQUE_SEQUENCE[stepInCycle];
          const isPhraseHead = stepInCycle % 8 === 0;
          const isAccent = stepInCycle % 4 === 0;
          const crescendoBoost = stepInCycle >= 16 ? 1.15 : (stepInCycle >= 8 ? 1.06 : 1.0);
          const dur = isPhraseHead ? 0.52 : (isAccent ? 0.38 : 0.26);
          const vol = (isPhraseHead ? 0.068 : (isAccent ? 0.052 : 0.036)) * crescendoBoost;

          for (const freq of chord) {
            this.triggerPianoVoice(ctx, freq, this.nextNoteTime, dur, vol);
          }
          this.nextNoteTime += stepDurationSec;
          this.bgmStep++;
        }
      };

      scheduleNotes();
      this.bgmIntervalId = window.setInterval(scheduleNotes, 50);
    }

    stopPathetiqueBgm() {
      if (this.bgmIntervalId !== null) {
        clearInterval(this.bgmIntervalId);
        this.bgmIntervalId = null;
      }
    }
  }

  exports.SoundEngine = SoundEngine;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
