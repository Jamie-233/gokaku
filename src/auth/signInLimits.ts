export type SignInAction = "send" | "verify";

export type SignInLimits = { perEmailAndAddress: number; perEmail: number; perAddress: number };

export const SIGN_IN_WINDOW_SECONDS = 30 * 60;

export const SIGN_IN_LIMITS: Record<SignInAction, SignInLimits> = {
  send: { perEmailAndAddress: 5, perEmail: 20, perAddress: 100 },
  verify: { perEmailAndAddress: 10, perEmail: 30, perAddress: 150 },
};
