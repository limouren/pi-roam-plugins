import assert from "node:assert/strict";
import { test } from "node:test";

import { epochOf, type PersonId, type SessionId } from "@earendil-works/pi-roam/v1";
import { INPUT_ENTRY } from "@earendil-works/pi-roam/v1/harness";
import { ChatEntry, ROOT_MAIN, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";

import { Activity, type Completion, preview, responseFor } from "../activity.ts";

const me = "reader" as PersonId;
const session = "session" as SessionId;
const event: Completion = { session, name: "Example", conversation: ROOT_MAIN, answeredAt: 42, outcome: "answer" };
const input = (person: string) => ({ id: 1, kind: INPUT_ENTRY, data: { author: { kind: "person", person } } });
const answer = {
	id: 3,
	kind: "pi.assistant",
	model: [
		{
			role: "assistant",
			timestamp: 42,
			content: [
				{ type: "thinking", thinking: "private" },
				{ type: "text", text: "**All** [done](https://example.com)." },
			],
		},
	],
};

test("a committed answer waits for idle, never replays and ignores stopped runs", () => {
	const activity = new Activity();
	function update(run: SessionSummary["run"], time: number) {
		const summary: SessionSummary = { run, main: ROOT_MAIN, busy: run === "busy" ? 1 : 0, answeredAt: epochOf(time) };
		return activity.update([{ row: session, name: "Example", summary }]);
	}
	assert.deepEqual(update("idle", 14), []);
	assert.deepEqual(update("busy", 14), []);
	assert.deepEqual(update("busy", 42), []);
	assert.deepEqual(update("idle", 42), [event]);
	assert.deepEqual(update("idle", 42), []);
	update("busy", 42);
	assert.deepEqual(update("stopped", 44), []);
	update("busy", 44);
	assert.equal(update("failed", 44)[0]?.outcome, "failure");
	assert.deepEqual(update("failed", 44), []);
});

test("only the last human sender gets visible text from the matching final answer", async () => {
	const response = (...items: unknown[]) => responseFor(me, event, async () => ({ items, more: false }));
	assert.equal(await response(input(me), answer), "All done.");
	assert.equal(await response(input(me), input("other"), answer), undefined);
	assert.equal(await response(input(me), answer, { ...input("other"), kind: ChatEntry.kind }), undefined);
	assert.equal(await response(input(me), answer, input(me)), undefined);
	assert.equal(await response(input(me), { ...answer, model: [{ ...answer.model[0], timestamp: 41 }] }), undefined);
	assert.equal(await response(answer), undefined);
});

test("read earlier pages up to but not including the oldest entry already read", async () => {
	const result = await responseFor(me, event, async ({ maxEntry }) => {
		if (!maxEntry) return { items: [{ id: 2, kind: "tool" }, answer], more: true };
		assert.equal(maxEntry, 1);
		return { items: [input(me)], more: false };
	});
	assert.equal(result, "All done.");
});

test("failure previews do not leak a previous response", async () => {
	const failure: Completion = { ...event, outcome: "failure" };
	const read = async () => ({ items: [answer, input(me)], more: false });
	assert.equal(await responseFor(me, failure, read), "");
	assert.equal(await responseFor("other" as PersonId, failure, read), undefined);
	assert.equal(preview("🪴".repeat(170)), `${"🪴".repeat(159)}…`);
});
