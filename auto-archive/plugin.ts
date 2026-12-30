import { evolve, int, method, obj, plugin, Server } from "@earendil-works/pi-roam/v1";

export const autoArchive = plugin("limouren.auto-archive");
export const DEFAULT_DAYS = 3;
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
