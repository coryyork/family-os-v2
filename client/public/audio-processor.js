// AudioWorkletProcessor for voice input processing
class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 0;
    this.buffer = new Float32Array(4096);
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (input && input.length > 0) {
      const inputChannel = input[0];
      
      // Convert Float32 to PCM16 and send to main thread
      if (inputChannel && inputChannel.length > 0) {
        // Convert Float32 to PCM16
        const pcm16 = new Int16Array(inputChannel.length);
        for (let i = 0; i < inputChannel.length; i++) {
          pcm16[i] = Math.max(-1, Math.min(1, inputChannel[i])) * 0x7FFF;
        }
        
        // Convert to base64 (manual implementation since btoa is not available in AudioWorklet)
        const uint8Array = new Uint8Array(pcm16.buffer);
        let base64 = '';
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        
        for (let i = 0; i < uint8Array.length; i += 3) {
          const byte1 = uint8Array[i] || 0;
          const byte2 = uint8Array[i + 1] || 0;
          const byte3 = uint8Array[i + 2] || 0;
          
          const bitmap = (byte1 << 16) | (byte2 << 8) | byte3;
          
          base64 += chars[(bitmap >> 18) & 63];
          base64 += chars[(bitmap >> 12) & 63];
          base64 += i + 1 < uint8Array.length ? chars[(bitmap >> 6) & 63] : '=';
          base64 += i + 2 < uint8Array.length ? chars[bitmap & 63] : '=';
        }
        
        // Send to main thread
        this.port.postMessage(base64);
      }
    }
    
    // Return true to keep the processor alive
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);