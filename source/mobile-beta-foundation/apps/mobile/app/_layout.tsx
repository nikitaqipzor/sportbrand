import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "../src/features/auth/auth-context.tsx";
import { shouldRouteToOnboarding } from "../src/features/auth/onboarding-gate.ts";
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
      <SafeAreaView style={styles.routeSafeArea} edges={["top", "bottom"]}>
        <Stack screenOptions={{ headerShown: false }} />
      </SafeAreaView>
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
  const { status, session } = useAuth();
  const { state } = useOnboarding();
  const segments = useSegments();
  const router = useRouter();
  const routedUserId = useRef<string | null>(null);

  useEffect(() => {
    const userId = session?.user.id ?? null;
    if (
      !state ||
      !shouldRouteToOnboarding({
        status,
        userId,
        complete: state.complete,
        inOnboarding: segments[0] === "(onboarding)" || segments[0] === "(auth)",
        routedUserId: routedUserId.current
      })
    ) {
      return;
    }
    routedUserId.current = userId;
    router.replace("/welcome");
  }, [status, session?.user.id, state, segments, router]);

  return null;
}

export default function RootLayout() {
  return (
    // Граница снаружи провайдера: падение самого провайдера тоже обязано быть
    // поймано, иначе приложение просто исчезнет с экрана.
    <ErrorBoundary scope="root">
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="auto" />
          <AuthGate />
          <OnboardingGate />
        </AuthProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  routeSafeArea: { flex: 1, backgroundColor: "#FCFBF8" },
  splash: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#FCFBF8"
  },
  splashText: { fontSize: 13, fontWeight: "700", color: "#59615D" }
});
