import { env, pipeline } from './transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = new URL('./', self.location.href).href;
env.useBrowserCache = true;

self.onmessage = async ({ data }) => {
  try {
    if (!(data instanceof Float32Array) || data.length < 16000 || data.length > 120 * 16000) throw new Error();
    const transcribe = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny.en', {
      revision: '794207fec2761281fe63a23a94b7e9f53a4efbc1', device: 'wasm', dtype: 'q8',
    });
    self.postMessage({ status: 'Transcribing speech on this device…' });
    const result = await transcribe(data, { chunk_length_s: 25, stride_length_s: 4, return_timestamps: true });
    self.postMessage({ chunks: result.chunks });
  } catch {
    self.postMessage({ error: true });
  }
};
