import { bool, checkValue, obj, type PersonId, type Static } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	plugin,
	RowList,
	RowNote,
	SwitchRow,
	useMe,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";

import { notify, permission } from "./browser.ts";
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

const schema = obj({ enabled: bool(), answer: bool(), failure: bool(), preview: bool(), sound: bool() });
export type Options = Static<typeof schema>;
const options = plugin("limouren.notifications").pageSlot<Options>("options", {
	initial: { enabled: false, answer: true, failure: true, preview: true, sound: true },
	stored: { version: 1, schema },
});

export function useOptions(person: PersonId) {
	const [value, set] = usePageSlot(options, "browser");
	const [access, status] = useState(permission);
	useEffect(() => {
		if (permission() === "unsupported") return;
		const refresh = () => status(permission());
		window.addEventListener("focus", refresh);
		// Stored page slots persist across reloads but don't follow changes in other tabs.
		const channel = new BroadcastChannel(`limouren.notifications:${person}`);
		channel.onmessage = ({ data }) => {
			if (checkValue(schema, data) === undefined) {
				set(data);
				refresh();
			}
		};
		return () => {
			window.removeEventListener("focus", refresh);
			channel.close();
		};
	}, [person, set]);
	return { value, access, set, status };
}

export function Settings() {
	const me = useMe();
	return me?.kind === "person" ? <Controls person={me.person} /> : null;
}

function Controls({ person }: { person: PersonId }) {
	const { t } = useMessages(messages);
	const { value, access, set, status } = useOptions(person);
	const [asking, request] = useState(false);
	const [result, setResult] = useState<
		"waiting" | "shown" | "unconfirmed" | "blocked" | "error" | { detail: string }
	>();
	const lastTest = useRef<Notification | undefined>(undefined);
	useEffect(() => {
		if (result !== "waiting") return;
		const timer = window.setTimeout(() => setResult("unconfirmed"), 5000);
		return () => window.clearTimeout(timer);
	}, [result]);
	const enabled = value.enabled && access === "granted";
	const blocked = access === "denied" || access === "unsupported";
	function change(key: keyof Options, checked: boolean) {
		const next = { ...value, [key]: checked };
		set(next);
		const channel = new BroadcastChannel(`limouren.notifications:${person}`);
		channel.postMessage(next);
		channel.close();
	}
	async function toggle(on: boolean) {
		if (on && permission() !== "granted") {
			request(true);
			try {
				const result = await Notification.requestPermission();
				status(result);
				if (result !== "granted") return;
			} finally {
				request(false);
			}
		}
		change("enabled", on);
	}
	function test() {
		const current = permission();
		status(current);
		lastTest.current = undefined;
		if (current !== "granted") {
			setResult("blocked");
			return;
		}
		setResult("waiting");
		try {
			// A repeated tag can silently update an earlier test instead of showing a new banner.
			const sample = notify("Pi Roam", t("sample"), "", value.sound, () => {});
			lastTest.current = sample;
			sample.onshow = () => {
				if (lastTest.current === sample) setResult("shown");
			};
			sample.onerror = () => {
				if (lastTest.current === sample) setResult("error");
			};
		} catch (error) {
			if (!(error instanceof TypeError || error instanceof DOMException)) throw error;
			setResult({ detail: `${error.name}: ${error.message}` });
		}
	}
	return (
		<>
			<RowList>
				<SwitchRow
					label={t("enabled")}
					checked={enabled}
					disabled={blocked || asking}
					description={blocked ? t(access) : t("scope")}
					onChange={toggle}
				/>
				{(["answer", "failure", "preview", "sound"] as const).map((key) => (
					<SwitchRow
						key={key}
						label={t(key)}
						checked={value[key]}
						disabled={!enabled}
						description={key === "preview" ? t("privacy") : undefined}
						onChange={(on) => change(key, on)}
					/>
				))}
				<ActionRow label={t("test")} disabled={!enabled || result === "waiting"} onChoose={test} />
			</RowList>
			<div aria-live="polite">
				{result && <RowNote>{typeof result === "string" ? t(result) : `${t("error")} ${result.detail}`}</RowNote>}
			</div>
		</>
	);
}
