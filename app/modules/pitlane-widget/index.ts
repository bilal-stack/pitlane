// Pitlane's home-screen widget (Android). Absent on the web and in tests, where it does nothing.
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ update(json: string): number }>('PitlaneWidget');

export const WIDGET_SUPPORTED = native != null;

/** Sends the widget its lines. Returns how many widgets are placed (0 where there are none). */
export function updateWidget(data: unknown): number {
  try { return native?.update(JSON.stringify(data)) ?? 0; } catch { return 0; }
}
