/**
 * Порядок шагов онбординга в одном месте: экраны не знают друг о друге.
 *
 * Список лежит отдельно от компонента полоски намеренно — так его видно и
 * тестам, которые не рендерят React.
 */
export const ONBOARDING_STEPS = ["welcome", "basics", "goal", "sports", "restrictions"] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
