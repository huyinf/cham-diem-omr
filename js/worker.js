/* Web Worker: chay toan bo OpenCV.js o day de UI khong bi treo.
 * Khong can OffscreenCanvas: main thread gui RGBA tu <canvas> sang day. */
importScripts('../vendor/opencv.js');
importScripts('./omr/layout.js');
importScripts('./omr/detect.js');

let cvPromise = null;
function getCv() {
  if (!cvPromise) {
    cvPromise = (typeof cv !== 'undefined')
      ? Promise.resolve(cv)
      : Promise.reject(new Error('OpenCV.js khong tai duoc.'));
  }
  return cvPromise;
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  try {
    if (msg.type === 'ping') {
      const C = await getCv();
      self.postMessage({ type: 'pong', version: C.version || '' });
      return;
    }
    if (msg.type !== 'scan') return;
    const C = await getCv();
    const result = OMR.detect.readSheet(C, msg.rgba, msg.width, msg.height, {
      codeDigits: msg.codeDigits,
      counts: msg.counts,
      expectedCode: msg.expectedCode,
      debug: !!msg.debug
    });
    self.postMessage({ type: 'result', id: msg.id, ok: true, result });
  } catch (err) {
    self.postMessage({
      type: 'result', id: msg.id, ok: false,
      result: { ok: false, reason: String(err && err.message || err), review: [String(err && err.message || err)] }
    });
  }
};
