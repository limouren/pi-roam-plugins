import assert from "node:assert/strict";
import { dirname } from "node:path";
import { test } from "node:test";

import {
	BACKGROUND_CONTEXT as context,
	epochOf,
	MyMarks,
	NO_TIME,
	PI_WORKSPACE,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, setRowFacts, Things } from "@earendil-works/pi-roam/v1/server";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner, person, testServer } from "@earendil-works/pi-roam/v1/testing";

import { AutoArchive } from "../plugin.ts";
import { sweep } from "../server.ts";

const day = 86_400_000;
const plugin = dirname(import.meta.dirname);

test("auto-archive on a temporary Pi", async (t) => {
	const server = await testServer({ plugins: [plugin] }, context);
	t.after(() => server.close(context));
	const principal = await owner(server, context);
	const root = server.host.root.bind(server.host);
	const { personal, pinned, shared, running, parent } = await root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const parent = (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace;
		const make = async (name: string, busy = 0) => {
			const { workspace } = await makeWorkspace(
				things,
				SessionWorkspace,
				{
					workspace: parent,
					name,
					input: {},
					by: { kind: "person", person: principal.person },
				},
				ctx,
			);
			await setRowFacts(
				things,
				SessionWorkspace,
				{ row: workspace, summary: { main: ROOT_MAIN, run: "idle", busy, answeredAt: NO_TIME } },
				ctx,
			);
			return workspace;
		};
		return {
			personal: await make("Personal"),
			pinned: await make("Pinned"),
			shared: await make("Shared"),
			running: await make("Running subagent", 1),
			parent,
		};
	}, context);
	await person(server, { name: "Ann", in: [shared] }, context);
	const archived = async () =>
		root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const rows = await things.archivedOf({ workspaces: [personal, pinned, shared, running] }, ctx);
			assert.equal(rows.length, 4);
			return rows.filter((row) => row.archived).map((row) => row.workspace);
		}, context);
	await root(
		async (ctx) => {
			const prefs = await ctx.get(AutoArchive, {});
			assert.equal(prefs.days.value, 3);
			const marks = await ctx.get(MyMarks, {});
			await marks.set({ workspace: pinned, row: pinned, mark: "pi.coding.pinned", value: true }, ctx);
			const now = Date.now();
			const check = (after: number) => sweep(ctx, () => prefs.days.value, now + day * after);
			await check(2);
			assert.deepEqual(await archived(), []);
			await root(async (serverCtx) => {
				const things = await serverCtx.get(Things, {});
				for (const row of [personal, shared, pinned, running]) {
					await setRowFacts(things, SessionWorkspace, { row, touchedAt: epochOf(now - 4 * day) }, serverCtx);
				}
			}, context);
			await prefs.setDays({ days: 0 }, ctx);
			assert.equal(await prefs.cleanUp({}, ctx), 0);
			await prefs.setDays({ days: 7 }, ctx);
			assert.equal(await prefs.cleanUp({}, ctx), 0);
			assert.deepEqual(await archived(), []);
			await prefs.setDays({ days: 3 }, ctx);
			assert.equal(await prefs.cleanUp({}, ctx), 1);
			assert.equal(await prefs.cleanUp({}, ctx), 0);
			assert.deepEqual(await archived(), [personal]);
			const place = await ctx.get(Workspace, { workspace: parent });
			await withTicks(place, "move")!.archiveWorkspace({ workspace: personal, archived: false }, ctx);
			await check(5);
			await check(7);
			assert.deepEqual(await archived(), []);
			await check(8);
			assert.deepEqual(await archived(), [personal]);
		},
		context,
		{ principal },
	);
	assert.deepEqual(server.errors, []);
});
