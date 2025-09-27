// AudioWorklet processor for iOS Safari compatibility
// Replaces deprecated ScriptProcessorNode with modern AudioWorklet API

class AudioProcessorWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096;
    this.buffer = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
    
    console.log('🎵 [WORKLET] AudioProcessor initialized with buffer size:', this.bufferSize);
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    
    // iOS Safari compatibility: handle case where input might be empty
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const inputChannel = input[0]; // First channel (mono)
    const outputChannel = output[0]; // First channel (mono)
    
    // Copy input to output (pass-through with muting handled externally)
    if (outputChannel) {
      outputChannel.set(inputChannel);
    }
    
    // Buffer audio data until we have enough for processing
    for (let i = 0; i < inputChannel.length; i++) {
      this.buffer[this.bufferIndex] = inputChannel[i];
      this.bufferIndex++;
      
      // When buffer is full, send it to main thread for processing
      if (this.bufferIndex >= this.bufferSize) {
        // Create a copy to send to main thread
        const audioData = new Float32Array(this.buffer);
        
        // Send audio data to main thread via message
        this.port.postMessage({
          type: 'audioData',
          data: audioData,
          timestamp: currentTime
        });
        
        // Reset buffer
        this.bufferIndex = 0;
        this.buffer.fill(0);
      }
    }
    
    // Keep the processor alive
    return true;
  }
}

// Register the processor
registerProcessor('audio-processor-worklet', AudioProcessorWorklet);