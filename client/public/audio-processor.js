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
        
        // Convert to base64
        const uint8Array = new Uint8Array(pcm16.buffer);
        const base64 = btoa(String.fromCharCode(...uint8Array));
        
        // Send to main thread
        this.port.postMessage(base64);
      }
    }
    
    // Return true to keep the processor alive
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);