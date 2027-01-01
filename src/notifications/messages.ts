import { notifications } from "./plugin.ts";

export const messages = notifications.messages({
	en: {
		title: "Notifications",
		enabled: "Desktop notifications",
		scope: "Notify me when I sent the last message and I’m not viewing the session. Keep a Pi Roam tab open in this browser.",
		denied: "Notifications are blocked. Allow notifications for this site in your browser settings.",
		unsupported: "Use a supported desktop browser over HTTPS or localhost.",
		answer: "Session complete",
		failure: "Session failed",
		preview: "Show response previews",
		privacy: "Up to 160 characters. Previews may appear on your lock screen.",
		sound: "Use system notification sound",
		test: "Send test notification",
		sample: "This is a test notification from Pi Roam.",
		waiting: "Waiting for the browser to confirm the test…",
		shown: "The browser reported showing the notification. No banner? Check notification history, Do Not Disturb and your system’s notification settings for this browser.",
		unconfirmed: "The browser didn’t confirm the test. Check notification history and try again.",
		blocked: "Permission changed. Turn on desktop notifications again.",
		error: "The browser couldn’t show the notification. Check site permissions and system settings.",
	},
});
