import { SportSessionForm } from "../../../src/features/sports/session-form.tsx";
import { SPORT_FORMS } from "../../../src/features/sports/wording.ts";

export default function Screen() {
  return <SportSessionForm form={SPORT_FORMS.basketball} />;
}
