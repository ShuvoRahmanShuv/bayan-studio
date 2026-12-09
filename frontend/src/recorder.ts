export interface RecorderCallbacks {
  onLevel: (level: number) => void;
  onTick: (elapsedSeconds: number) => void;
  onComplete: (file: File) => void;
  onError: (message: string) => void;
}

export class MicrophoneRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;

  get isRecording(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === "recording";
  }

  async start(callbacks: RecorderCallbacks): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      callbacks.onError("Microphone recording is not supported in this browser.");
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Microphone access denied.";
      callbacks.onError(`Could not open microphone: ${msg}`);
      return;
    }

    const mimeCandidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
      "audio/mp4",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

    this.chunks = [];
    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.chunks.push(ev.data);
    };

    this.mediaRecorder.onerror = () => {
      this.cleanup();
      callbacks.onError("Recording failed unexpectedly.");
    };

    this.mediaRecorder.onstop = () => {
      const usedMime = this.mediaRecorder?.mimeType || mimeType || "audio/webm";
      const ext = usedMime.includes("ogg") ? "ogg" : usedMime.includes("mp4") ? "m4a" : "webm";
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const blob = new Blob(this.chunks, { type: usedMime });
      this.cleanup();
      if (blob.size === 0) {
        callbacks.onError("Recorded audio was empty.");
        return;
      }
      const file = new File([blob], `mic_recording_${stamp}.${ext}`, { type: usedMime });
      callbacks.onComplete(file);
    };

    // Real-time audio level visualization
    try {
      this.audioCtx = new AudioContext();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const sample = () => {
        if (!this.isRecording) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const centered = (data[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / data.length);
        callbacks.onLevel(Math.min(1, rms * 3.5));
        this.rafId = requestAnimationFrame(sample);
      };
      this.rafId = requestAnimationFrame(sample);
    } catch {
      /* Level meter is optional progressive enhancement. */
    }

    this.startedAt = Date.now();
    this.mediaRecorder.start(250);
    callbacks.onTick(0);
    this.timerId = window.setInterval(() => {
      const secs = Math.floor((Date.now() - this.startedAt) / 1000);
      callbacks.onTick(secs);
    }, 500);
  }

  stop(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === "recording") {
      this.mediaRecorder.stop();
    } else {
      this.cleanup();
    }
  }

  private cleanup(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.mediaRecorder = null;
  }
}
