import { anyOf, attention, touchedWithin } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";

import { notifications } from "./plugin.ts";

// Keep long runs in view through failure, even if their last input is no longer recent.
export const Sessions = notifications.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working", "failed"), touchedWithin(15 * 60_000)),
	sort: [{ by: "touchedAt", dir: "desc" }],
});
