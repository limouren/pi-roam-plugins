import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import {
	BACKGROUND_CONTEXT as context,
	PI_WORKSPACE,
	SelectionList,
	type SelectionRow,
	sessionOf,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ModelId } from "@earendil-works/pi-roam/v1/providers";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner, TEST_MODEL_PROVIDER, testModelProvider, testServer, within } from "@earendil-works/pi-roam/v1/testing";

import { Activity, responseFor } from "../activity.ts";
import { Sessions } from "../own.ts";

const plugin = dirname(import.meta.dirname);

test("a Pi session notifies the sender using the main conversation’s final text", { timeout: 20000 }, async (t) => {
	const root = await mkdtemp(join(tmpdir(), "notifications-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	for (const file of ["plugin.json", "plugin.ts", "own.ts", "server.ts"])
		await copyFile(join(plugin, file), join(root, file));
	const server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, context);
	try {
		const principal = await owner(server, context);
		const workspace = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const provider = await testModelProvider(
			server,
			{ workspace, by: principal, script: ["It **works**."] },
			context,
		);
		const session = await server.host.root(async (ctx) => {
			const made = await makeWorkspace(
				await ctx.get(Things, {}),
				SessionWorkspace,
				{
					workspace,
					name: "Test",
					input: { model: { provider, model: "faux-1" as ModelId, thinking: "off" } },
					by: { kind: "person", person: principal.person },
				},
				ctx,
			);
			return sessionOf(made.workspace);
		}, context);
		await server.host.root(
			async (ctx) => {
				const list = await ctx.get(SelectionList, {
					workspace: PI_WORKSPACE,
					selection: Sessions.name,
					screen: Sessions.name,
				});
				const watch = await list.list.watch(context);
				const activity = new Activity();
				const rows = () => list.list.value.rows as SelectionRow<WorkspaceId>[];
				const events = () => activity.update(rows());
				events();
				const completed = Promise.withResolvers<ReturnType<typeof events>[number]>();
				watch.start(async () => {
					const [event] = events();
					if (event) completed.resolve(event);
				});
				try {
					const feed = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
					await feed.submit!({ parts: ["Check"], whenBusy: "steer", requestId: "check" }, ctx);
					await until(
						list.list,
						(v) => v.rows.some((r) => !!r.summary?.answeredAt),
						within("published answer", ctx),
					);
					const event = await completed.promise;
					assert.equal(
						await responseFor(principal.person, event, (query) => feed.entries!(query, ctx)),
						"It works.",
					);
				} finally {
					await watch.stop();
				}
			},
			context,
			{ principal },
		);
	} finally {
		await server.close(context);
	}
});
