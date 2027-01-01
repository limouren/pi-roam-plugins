import { defineFacet, type PersonId, PI_WORKSPACE, Translations } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChatBubbleIcon,
	pageHold,
	useAction,
	useHeld,
	useLinks,
	useMe,
	useMessages,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { useModalRouteView, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { useCallback, useEffect, useEffectEvent, useState } from "react";

import { Activity, type Completion, responseFor } from "./activity.ts";
import { holdLock, notify, permission, trackFocus } from "./browser.ts";
import { messages } from "./messages.ts";
import { Sessions } from "./own.ts";
import { type Options, Settings, useOptions } from "./settings.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	preferenceSection(self, {
		name: "notifications",
		title: messages.message("title"),
		icon: ChatBubbleIcon,
		component: Settings,
	});
	pageHold(self, NotificationHold);
});

function NotificationHold() {
	const me = useMe();
	return me?.kind === "person" ? <Browser key={me.person} person={me.person} /> : null;
}

function Browser({ person }: { person: PersonId }) {
	const { value, access } = useOptions(person);
	return value.enabled && access === "granted" ? <Tabs person={person} options={value} /> : null;
}

type Props = { person: PersonId; options: Options };
const focusKey = (person: PersonId, session: string) => `limouren.notifications:focus:${person}:${session}`;

function Tabs({ person, options }: Props) {
	const [leader, setLeader] = useState(false);
	const route = useRoute();
	const modal = useModalRouteView();
	const current =
		route.kind === "target" &&
		route.target.kind === "workspace" &&
		route.face.kind !== "settings" &&
		modal.kind === "none"
			? route.target.workspace
			: undefined;
	useEffect(() => (current ? trackFocus(focusKey(person, current)) : undefined), [current, person]);
	useEffect(() => {
		const join = () => holdLock(`limouren.notifications:watch:${person}`, () => setLeader(true));
		let leave = join();
		function hide() {
			leave();
			setLeader(false);
		}
		function show(event: PageTransitionEvent) {
			if (event.persisted) leave = join();
		}
		window.addEventListener("pagehide", hide);
		window.addEventListener("pageshow", show);
		return () => {
			window.removeEventListener("pagehide", hide);
			window.removeEventListener("pageshow", show);
			leave();
		};
	}, [person]);
	return leader ? <Monitor person={person} options={options} /> : null;
}

function Monitor({ person, options }: Props) {
	const list = useSelection(Sessions, { workspace: PI_WORKSPACE, screen: Sessions.name });
	const rows = list.kind === "ready" ? list.rows : undefined;
	const more = list.kind === "ready" && list.moreAfter ? list.more : undefined;
	const { run, pending, error } = useAction();
	useEffect(() => {
		if (more && !pending && !error) void run(more);
	}, [more, pending, error, run]);
	const [activity] = useState(() => new Activity());
	const [queue, setQueue] = useState<Completion[]>([]);
	useEffect(() => {
		if (!rows) return;
		const events = activity.update(rows).filter((event) => options[event.outcome]);
		// Activity compares each snapshot with the last, so the queue can't be derived during render.
		if (events.length) setQueue((previous) => [...previous, ...events]);
	}, [activity, rows, options]);
	const done = useCallback((event: Completion) => setQueue((all) => all.filter((item) => item !== event)), []);
	return queue.map((event) => (
		<Delivery
			key={`${event.session}:${event.outcome}:${event.answeredAt}`}
			event={event}
			person={person}
			options={options}
			done={done}
		/>
	));
}

function Delivery({ person, options, event, done }: Props & { event: Completion; done: (event: Completion) => void }) {
	const { session, conversation } = event;
	const feed = useHeld(AgentConversation, { session, conversation }, []);
	const ready = feed.kind === "ready" ? feed.held : undefined;
	const reader = ready?.can.read;
	const { overlap } = useAction(ready);
	const links = useLinks();
	const { t } = useMessages(messages);
	const send = useEffectEvent((response: string) => {
		if (!options[event.outcome] || permission() !== "granted") return;
		const body = (options.preview && response) || t(event.outcome);
		notify(event.name || "Pi Roam", body, `limouren.notifications:${person}:${session}`, options.sound, () =>
			links.open({ kind: "workspace", workspace: session }),
		);
	});
	useEffect(() => {
		if (feed.kind === "loading") return;
		if (!reader) {
			done(event);
			return;
		}
		let active = true;
		async function deliver() {
			const result = await overlap((ctx) => responseFor(person, event, (query) => reader!.entries(query, ctx)));
			if (!active || result.kind !== "done" || result.value === undefined) return;
			const response = result.value;
			// Any tab viewing this session holds a shared lock. Never wait for the viewer to leave.
			await navigator.locks.request(focusKey(person, session), { ifAvailable: true }, (lock) => {
				if (active && lock) send(response);
			});
		}
		void deliver().finally(() => {
			if (active) done(event);
		});
		return () => {
			active = false;
		};
	}, [feed.kind, reader, event, done, person, session, overlap]);
	return null;
}
