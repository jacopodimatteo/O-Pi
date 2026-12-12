// Runs on the audio thread and hands the samples of the microphone to the recorder.
class RecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const samples = inputs[0]?.[0];
    if (samples) this.port.postMessage(samples.slice());
    return true;
  }
}

registerProcessor('recorder', RecorderProcessor);
