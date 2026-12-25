export function clamp(value: number, low = 0, high = 1): number {
  return Math.min(high, Math.max(low, value));
}

export function progress(time: number, from: number, to: number): number {
  return clamp((time - from) / (to - from));
}

export function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function easeOut(amount: number): number {
  return 1 - (1 - amount) ** 3;
}

export function easeIn(amount: number): number {
  return amount * amount;
}

export function overshoot(amount: number): number {
  return 1 + 2.7 * (amount - 1) ** 3 + 1.7 * (amount - 1) ** 2;
}

export function spring(amount: number): number {
  if (amount === 0 || amount === 1) return amount;
  return 2 ** (-10 * amount) * Math.sin((amount * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}
