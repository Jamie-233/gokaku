import { BITE_SECONDS, CHOMP_AT, type MunchTimeline } from "./timeline.ts";

export const SAMPLE_RATE = 44_100;

const HEADER_BYTES = 44;

type Mixer = {
  tone(at: number, hertz: number, seconds: number, gain: number, slide?: number): void;
  crunch(at: number, seconds: number, gain: number, brightness: number): void;
};

function mixer(samples: Float32Array): Mixer {
  let seed = 7;
  const noise = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return (seed / 2_147_483_647) * 2 - 1;
  };
  const add = (at: number, seconds: number, wave: (elapsed: number) => number) => {
    const start = Math.round(at * SAMPLE_RATE);
    const length = Math.min(Math.round(seconds * SAMPLE_RATE), samples.length - start);
    for (let index = 0; index < length; index += 1) samples[start + index] += wave(index / SAMPLE_RATE);
  };
  return {
    tone(at, hertz, seconds, gain, slide = 0) {
      let phase = 0;
      add(at, seconds, (elapsed) => {
        phase += ((hertz + slide * elapsed) * 2 * Math.PI) / SAMPLE_RATE;
        return Math.sin(phase) * gain * Math.exp((-5 * elapsed) / seconds) * Math.min(1, elapsed * 300);
      });
    },
    crunch(at, seconds, gain, brightness) {
      let level = 0;
      add(at, seconds, (elapsed) => {
        level += (noise() - level) * brightness;
        return level * gain * Math.exp((-6 * elapsed) / seconds);
      });
    },
  };
}

function waveFile(samples: Float32Array): Buffer {
  const file = Buffer.alloc(HEADER_BYTES + samples.length * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(SAMPLE_RATE, 24);
  file.writeUInt32LE(SAMPLE_RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, index) => {
    file.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample * 0.8)) * 32_000), HEADER_BYTES + index * 2);
  });
  return file;
}

export function munchSound(timeline: MunchTimeline, bites: number): Buffer {
  const samples = new Float32Array(Math.round(timeline.total * SAMPLE_RATE));
  const { tone, crunch } = mixer(samples);
  for (let second = timeline.count; second < timeline.eat - 0.5; second += 1) tone(second, 880, 0.12, 0.22);
  for (let bite = 0; bite < bites; bite += 1) {
    const start = timeline.eat + bite * BITE_SECONDS;
    tone(start + 0.16, 260 + bite * 40, 0.26, 0.28, 1500);
    crunch(start + CHOMP_AT, 0.09, 0.9, 0.5);
    crunch(start + CHOMP_AT + 0.11, 0.07, 0.6, 0.4);
    tone(start + CHOMP_AT, 190 - bite * 25, 0.14, 0.5, -500);
    tone(start + 0.76, 120 - bite * 14, 0.18, 0.6, -140);
  }
  tone(timeline.refuse + 0.34, 300, 0.12, 0.28);
  tone(timeline.refuse + 0.52, 240, 0.18, 0.28);
  crunch(timeline.stamp + 0.12, 0.12, 1, 0.25);
  tone(timeline.stamp + 0.12, 110, 0.3, 0.7, -120);
  [784, 988, 1175, 1568].forEach((hertz, index) => tone(timeline.stamp + 0.3 + index * 0.09, hertz, 0.5, 0.2));
  [523, 659, 784].forEach((hertz, index) => tone(timeline.end + index * 0.1, hertz, 0.4, 0.2));
  return waveFile(samples);
}
