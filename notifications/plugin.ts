import { anyOf, attention, plugin, touchedWithin } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";

export const notifications = plugin("limouren.notifications");

// Keep long runs in view through failure, even if their last input is no longer recent.
export const Sessions = notifications.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working", "failed"), touchedWithin(15 * 60_000)),
	sort: [{ by: "touchedAt", dir: "desc" }],
});
