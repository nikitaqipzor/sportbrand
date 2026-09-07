import { View } from "react-native";

import { onboardingStyles as styles } from "./onboarding-styles.ts";
import { ONBOARDING_STEPS, type OnboardingStep } from "./steps.ts";

/**
 * Полоска шагов. Показывает, сколько осталось, — человек имеет право знать,
 * во что он ввязался, прежде чем отвечать на вопросы о своём теле.
 */
export function StepBar({ step }: { step: OnboardingStep }) {
  const index = ONBOARDING_STEPS.indexOf(step);
  return (
    <View testID={`onboarding-progress-${step}`} style={styles.progress} accessibilityRole="progressbar">
      {ONBOARDING_STEPS.map((name, position) => (
        <View key={name} style={[styles.dot, position <= index && styles.dotActive]} />
      ))}
    </View>
  );
}
