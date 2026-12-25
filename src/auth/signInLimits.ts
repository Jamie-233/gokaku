export type SignInAction = "send" | "verify";

export const SIGN_IN_WINDOW_SECONDS = 30 * 60;

export const SIGN_IN_LIMITS: Record<SignInAction, { perEmail: number; perAddress: number }> = {
  send: { perEmail: 5, perAddress: 100 },
  verify: { perEmail: 10, perAddress: 150 },
};
