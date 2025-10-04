// AudioWorklet processor for voice input processing
// This is the modern replacement for ScriptProcessorNode (deprecated)
// Better performance and iOS compatibility

class VoiceProcessorWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunksSent = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    
    if (input && input.length > 0) {
      const inputChannel = input[0]; // Mono input
      
      if (inputChannel && inputChannel.length > 0) {
        // Convert Float32 to PCM16
        const pcm16 = new Int16Array(inputChannel.length);
        for (let i = 0; i < inputChannel.length; i++) {
          const s = Math.max(-1, Math.min(1, inputChannel[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }
        
        // Calculate RMS for voice activity detection
        let sumSquares = 0;
        for (let i = 0; i < inputChannel.length; i++) {
          sumSquares += inputChannel[i] * inputChannel[i];
        }
        const rms = Math.sqrt(sumSquares / inputChannel.length);
        
        // Send audio data and RMS to main thread
        this.port.postMessage({
          type: 'audio',
          data: pcm16,
          rms: rms,
          chunkNumber: this.chunksSent++
        });
      }
    }
    
    // Return true to keep processor alive
    return true;
  }
}

registerProcessor('voice-processor-worklet', VoiceProcessorWorklet);
