import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthProvider, useAuth } from "../src/features/auth/auth-context.tsx";
import { useOnboarding } from "../src/features/profile/use-profile.ts";
import { ErrorBoundary } from "../src/platform/diagnostics/error-boundary.tsx";

/**
 * Гейт авторизации. Пока сессия поднимается из Keystore — заставка;
 * неавторизованный пользователь уходит на вход из любой ветки, авторизованный
 * — внутрь приложения. Сюда же приводит завершение сессии после неудачного
 * обновления токена (QA-001).
 */
function AuthGate() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    const inAuthGroup = segments[0] === "(auth)";
    if (status === "signed-out" && !inAuthGroup) router.replace("/sign-in");
    if (status === "signed-in" && inAuthGroup) router.replace("/");
  }, [status, segments, router]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      {status === "loading" ? (
        <View testID="auth-splash" style={styles.splash}>
          <ActivityIndicator color="#151918" />
          <Text style={styles.splashText}>Восстанавливаем сессию…</Text>
        </View>
      ) : null}
    </>
  );
}

/**
 * Первый вход ведёт в онбординг — ровно один раз за запуск.
 *
 * Однократность здесь принципиальна. Человек вправе сказать «заполню позже», и
 * повторный автоматический увод обратно превратил бы приложение в ловушку.
 * Флага «онбординг пропущен» на устройстве нет намеренно: состояние считает
 * сервер, а «пропустил» — это решение сеанса, а не свойство аккаунта.
 *
 * Сбой чтения оставляет state пустым, и никакого перехода не происходит:
 * упавший запрос не имеет права запереть человека в анкете.
 */
function OnboardingGate() {
  const { status } = useAuth();
  const { state } = useOnboarding();
  const segments = useSegments();
  const router = useRouter();
  const routed = useRef(false);

  useEffect(() => {
    if (routed.current) return;
    if (status !== "signed-in" || !state || state.complete) return;
    if (segments[0] === "(onboarding)" || segments[0] === "(auth)") return;
    routed.current = true;
    router.replace("/welcome");
  }, [status, state, segments, router]);

  return null;
}

export default function RootLayout() {
  return (
    // Граница снаружи провайдера: падение самого провайдера тоже обязано быть
    // поймано, иначе приложение просто исчезнет с экрана.
    <ErrorBoundary scope="root">
      <AuthProvider>
        <StatusBar style="auto" />
        <AuthGate />
        <OnboardingGate />
      </AuthProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  splash: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#FCFBF8"
  },
  splashText: { fontSize: 13, fontWeight: "700", color: "#59615D" }
});
