import { autoArchive } from "./plugin.ts";

export const messages = autoArchive.messages({
	en: {
		label: "Auto-archive sessions",
		description:
			"Days since the last message. Use 0 to turn off. Pinned, running and shared sessions stay in the sidebar.",
		invalid: "Enter a whole number from 0 to 365.",
		save: "Save",
		cleanup: "Archive inactive sessions",
		run: "Clean up now",
		ready: "Run the saved rule now without changing the schedule.",
		saveFirst: "Save the interval before running cleanup.",
		disabled: "Set an interval above 0 to enable cleanup.",
		result: (count: number) =>
			count === 0 ? "No sessions to archive." : count === 1 ? "Archived 1 session." : `Archived ${count} sessions.`,
	},
});
