import {
	type PersonId,
	type SelectionRow,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import {
	ChatEntry,
	type EntriesPage,
	type EntriesQuery,
	type SessionSummary,
} from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";

type SessionRow = Pick<SelectionRow<WorkspaceId>, "row" | "name" | "summary">;
export type Completion = {
	session: SessionId;
	name: string;
	conversation: SessionSummary["main"];
	outcome: "answer" | "failure";
	answeredAt: number;
};

export class Activity {
	#previous = new Map<SessionId, SessionSummary>();

	update(rows: readonly SessionRow[]): Completion[] {
		const next = new Map<SessionId, SessionSummary>();
		const events: Completion[] = [];
		for (const row of rows) {
			const current = row.summary as SessionSummary | null;
			if (!current) continue;
			const session = sessionOf(row.row);
			const old = this.#previous.get(session);
			next.set(session, current);
			// A first snapshot (including a page of older rows) is a baseline, never a completion.
			if (!old || old.main !== current.main) continue;
			if (current.run === "busy") {
				// A final answer can commit before the main run settles.
				next.set(session, { ...current, answeredAt: old.answeredAt });
				continue;
			}
			const failure = current.run === "failed" && old.run !== "failed";
			const answer = current.run === "idle" && current.answeredAt > old.answeredAt;
			if (failure || answer) {
				events.push({
					session,
					name: row.name,
					conversation: current.main,
					outcome: failure ? "failure" : "answer",
					answeredAt: current.answeredAt,
				});
			}
		}
		this.#previous = next;
		return events;
	}
}

export function preview(text: string): string {
	const clean = text
		.slice(0, 4096)
		.replace(/^\s*(?:```|~~~).*$/gm, "")
		.replace(/^\s*(?:#{1,6}|>|[-*+] |\d+\. )\s*/gm, "")
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/(`+|\*\*?|__|~~)(.+?)\1/g, "$2")
		.replace(/\s+/g, " ")
		.trim();
	const characters = Array.from(clean);
	return characters.length > 160 ? `${characters.slice(0, 159).join("").trimEnd()}…` : clean;
}

// Read backwards only as far as the newest human. Never derive identity from model text.
export async function responseFor(
	person: PersonId,
	event: Completion,
	read: (query: EntriesQuery) => Promise<EntriesPage>,
): Promise<string | undefined> {
	let maxEntry: EntryRecord["id"] | undefined;
	let response: string | undefined = event.outcome === "failure" ? "" : undefined;
	for (;;) {
		const page = await read({ order: "descending", limit: 32, ...(maxEntry ? { maxEntry } : {}) });
		// Roam fetches newest first but returns each page in chronological order.
		const entries = (page.items as EntryRecord[]).toReversed();
		for (const entry of entries) {
			const author = ChatEntry.is(entry) ? entry.data.author : inputAuthor(entry);
			if (author?.kind === "person") return author.person === person ? response : undefined;
			if (entry.kind !== "pi.assistant" || event.outcome === "failure" || response !== undefined) continue;
			const message = entry.model?.[0];
			// A different conversation may have moved the session-wide answer time.
			if (message?.role !== "assistant" || message.timestamp !== event.answeredAt) return undefined;
			if (message.content.some((part) => part.type === "toolCall")) return undefined;
			response = preview(
				message.content
					.filter((part) => part.type === "text")
					.map((part) => part.text)
					.join(" "),
			);
		}
		const last = entries.at(-1);
		if (!page.more || !last || last.id <= 1) return undefined;
		// The API's upper bound is inclusive.
		maxEntry = (last.id - 1) as EntryRecord["id"];
	}
}
