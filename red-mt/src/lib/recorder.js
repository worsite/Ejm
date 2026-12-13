// Grabación de voz con MediaRecorder (pulsar para hablar).

export function recordingSupported() {
  return Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
}

function pickMime() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return options.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
}

/**
 * Pide el micrófono y empieza a grabar. Devuelve { stop(), cancel() }.
 * El micrófono se libera siempre al terminar (privacidad: no queda abierto).
 * Lanza Error con `code`: 'denied' | 'unsupported' | 'busy'.
 */
export async function startRecording({ onLevel } = {}) {
  if (!recordingSupported()) { const e = new Error('unsupported'); e.code = 'unsupported'; throw e; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    const e = new Error(err.name); e.code = err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'denied' : 'busy';
    throw e;
  }
  const mimeType = pickMime();
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  const t0 = performance.now();
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  // Medidor de nivel (retroalimentación visual: se ve que el micrófono te escucha).
  let meter = null; let actx = null;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    actx = new C();
    const an = actx.createAnalyser(); an.fftSize = 256;
    actx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    meter = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += ((v - 128) / 128) ** 2;
      onLevel && onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
    }, 90);
  } catch { /* sin medidor: no es crítico */ }
  const release = () => { clearInterval(meter); actx && actx.close().catch(() => {}); stream.getTracks().forEach((t) => t.stop()); };
  rec.start(250);

  return {
    stop() {
      return new Promise((resolve) => {
        rec.onstop = () => {
          release();
          resolve({ blob: new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }), durationMs: performance.now() - t0 });
        };
        if (rec.state !== 'inactive') rec.stop(); else { release(); resolve({ blob: new Blob(chunks), durationMs: performance.now() - t0 }); }
      });
    },
    cancel() {
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
      release();
    },
  };
}
