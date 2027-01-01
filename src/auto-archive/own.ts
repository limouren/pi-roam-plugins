import { evolve, int, method, obj, Server } from "@earendil-works/pi-roam/v1";

import { autoArchive } from "./plugin.ts";

export const Days = int({ min: 0, max: 365 });
export const settings = { days: Days };
export const setDays = method(obj(settings));

const AutoArchiveV1 = autoArchive.remote("settings", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: settings,
	methods: { setDays },
});

export const ArchivedCount = int({ min: 0 });
export const AutoArchive = evolve(AutoArchiveV1, (e) => e.addMethod("cleanUp", obj({}), ArchivedCount));
