import {
	type Context,
	type Ctx,
	defineFacet,
	evolve,
	int,
	isChordError,
	MyMarks,
	NO_THING,
	obj,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	SelectionList,
	type SelectionRow,
	ShareList,
	sleep,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
	admitOwner,
	People,
	ServerRuntime,
	serveMarks,
	serveSelections,
	Things,
} from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";

import { ArchivedCount, AutoArchive, setDays, settings } from "./own.ts";
import { autoArchive } from "./plugin.ts";

const HOUR = 3_600_000;
const DEFAULT_DAYS = 3;
const Sessions = autoArchive.selection("sessions", { kinds: [SessionWorkspace], depth: "below", sort: [] });
const Policy = autoArchive.document("policy", {
	version: 1,
	schema: obj(settings),
	persist: true,
	checkpointWhen: () => true,
	initial: () => ({ days: DEFAULT_DAYS }),
});
const SchedulerV1 = autoArchive.local("scheduler", {
	version: 1,
	params: {},
	members: { ...settings, setDays },
});

const Scheduler = evolve(SchedulerV1, (e) => e.addMethod("cleanUp", obj({}), ArchivedCount));

// Marks survive archiving. Seeing this sentinel on a live row means it came back since the last pass.
const ARCHIVING = -1;
const RestoredAt = autoArchive.mark("restored-at", int({ min: ARCHIVING }), 0);

function eligible(row: SelectionRow, days: number, now: number): boolean {
	const restored = row.marks[RestoredAt.name] ?? 0;
	const run = row.summary?.run;
	return (
		days > 0 &&
		row.kind === SessionWorkspace.name &&
		row.touchedAt > 0 &&
		typeof restored === "number" &&
		Math.max(restored, row.touchedAt) <= now - days * 24 * HOUR &&
		row.marks["pi.coding.pinned"] !== true &&
		row.attention !== "working" &&
		row.attention !== "needs-you" &&
		row.summary?.busy === 0 &&
		(run === "idle" || run === "stopped" || run === "failed")
	);
}

type Pass = {
	ctx: Ctx<PiRoamPrincipal>;
	owner: Extract<PiRoamPrincipal, { kind: "person" }>;
	sessions: Reference<typeof SelectionList>;
	marks: Reference<typeof MyMarks>;
	days: () => number;
	now: number;
};

async function checkSession(row: SelectionRow, { ctx, owner, sessions, marks, days, now }: Pass) {
	const workspace = row.row as WorkspaceId;
	const mark = (value: number) => marks.set({ workspace, row: workspace, mark: RestoredAt.name, value }, ctx);
	if (row.marks[RestoredAt.name] === ARCHIVING) {
		await mark(now);
		return;
	}
	if (!eligible(row, days(), now)) return;

	// Pins are personal but archiving affects everyone. Skip any other party with access.
	const share = await ctx.get(ShareList, { workspace, thing: NO_THING });
	const access = await share.list.watch(ctx);
	access.start(async () => {});
	try {
		const personal = () =>
			share.list.value.rows.every(
				({ party }) =>
					(party.kind === "person" && party.person === owner.person) ||
					(party.kind === "agent" && party.session === workspace),
			);
		if (!personal()) return;
		const parent = await ctx.get(Workspace, { workspace: row.parent });
		const move = withTicks(parent, "move");
		if (!move) return;
		await mark(ARCHIVING);
		// Activity, pins and access can change while the pass is in progress.
		const live = sessions.list.value.rows.find((item) => item.row === workspace);
		if (live?.parent === row.parent && eligible(live, days(), now) && personal()) {
			await move.archiveWorkspace({ workspace, archived: true }, ctx);
			return true;
		}
	} finally {
		await access.stop();
		share.release();
	}
}

export async function sweep(ctx: Ctx<PiRoamPrincipal>, days: () => number, now: number): Promise<number> {
	const owner = ctx.principal;
	if (owner?.kind !== "person" || !days()) return 0;
	const sessions = await ctx.get(SelectionList, {
		workspace: PI_WORKSPACE,
		selection: Sessions.name,
		screen: autoArchive.id("sweep"),
	});
	const marks = await ctx.get(MyMarks, {});
	const watch = await sessions.list.watch(ctx);
	watch.start(async () => {});
	try {
		while (sessions.list.value.moreAfter) await sessions.more(ctx);
		const pass = { ctx, owner, sessions, marks, days, now };
		let archived = 0;
		for (const row of sessions.list.value.rows) {
			if (!days()) break;
			try {
				if (await checkSession(row, pass)) archived++;
			} catch (error) {
				// A concurrent archive or access change can revoke a hold mid-pass.
				if (!isChordError(error) || error.code !== "forbidden") throw error;
			}
		}
		return archived;
	} finally {
		await watch.stop();
	}
}

export default defineFacet((host) => {
	serveSelections(host, [Sessions]);
	serveMarks(host, [RestoredAt]);
	host.serve(Scheduler, (_params, self) => {
		const policy = self.document(Policy);
		const runtime = self.registry(ServerRuntime);
		const people = self.get(People, {});
		const things = self.get(Things, {});
		const days = () => (things.restoring.value ? 0 : policy.value.days);
		const run = async (ctx: Context) => {
			if (!days()) return 0;
			const owner = await people.owner({}, ctx);
			return runtime.value.host.root((root) => sweep(root, days, Date.now()), ctx, {
				principal: { kind: "person", ...owner },
			});
		};
		// A manual request and the hourly timer must not process the same restore marks twice.
		let active: Promise<number> | undefined;
		const cleanUp = (ctx: Context) => {
			active ??= run(ctx).finally(() => {
				active = undefined;
			});
			return active;
		};
		self.onLive(async (ctx) => {
			await sleep(5 * 60_000, ctx);
			for (;;) {
				try {
					await cleanUp(ctx);
				} catch (error) {
					if (ctx.abortSignal?.aborted) return;
					reportError("Auto-archive: session check failed", error, ctx);
				}
				await sleep(HOUR, ctx);
			}
		});
		return {
			cleanUp: (_args, ctx) => cleanUp(ctx),
			days: self.derive([policy], ([value]) => value.days),
			setDays: async ({ days }, ctx) => {
				await policy.change((draft) => {
					draft.days = days;
				}, ctx);
				return null;
			},
		};
	});
	host.serve(
		AutoArchive,
		(_params, _principal, _admitted, self) => {
			const scheduler = self.get(Scheduler, {});
			return {
				cleanUp: (args, ctx) => scheduler.cleanUp(args, ctx),
				days: scheduler.days,
				setDays: (args, ctx) => scheduler.setDays(args, ctx),
			};
		},
		{ admit: admitOwner },
	);
});
