export type OnboardingRouteInput = {
  status: AuthStatus;
  userId: string | null;
  complete: boolean;
  inOnboarding: boolean;
  routedUserId: string | null;
};

type AuthStatus = "loading" | "signed-out" | "signed-in";

/** Один и тот же аккаунт не зацикливается, новый аккаунт получает свой гейт. */
export function shouldRouteToOnboarding(input: OnboardingRouteInput): boolean {
  return (
    input.status === "signed-in" &&
    Boolean(input.userId) &&
    !input.complete &&
    !input.inOnboarding &&
    input.userId !== input.routedUserId
  );
}
