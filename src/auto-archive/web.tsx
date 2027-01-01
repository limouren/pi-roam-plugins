import { Button } from "@earendil-works/elanor-react";
import { checkValue, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	InputRow,
	PiSettings,
	useAction,
	useHeld,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";

import { messages } from "./messages.ts";
import { AutoArchive, Days } from "./own.ts";
import { autoArchive } from "./plugin.ts";

const READ = ["days"] as const;

function ArchiveSetting() {
	const { t } = useMessages(messages);
	const hold = useHeld(AutoArchive, {}, READ);
	const action = useAction();
	const cleanup = useAction();
	const [archived, setArchived] = useState<number>();
	const [draft, setDraft] = useState<string>();
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return null;
	const { data, plain } = hold.held;
	const value = draft ?? String(data.days);
	const days = Number(value);
	const valid = /^\d+$/.test(value) && checkValue(Days, days) === undefined;
	const changed = !valid || days !== data.days;
	const status = () => {
		if (changed) return t("saveFirst");
		if (!data.days) return t("disabled");
		return archived === undefined ? t("ready") : t("result", archived);
	};
	const cleanUp = async () => {
		setArchived(undefined);
		const result = await cleanup.run((ctx) => plain.cleanUp({}, ctx));
		if (result.kind === "done") setArchived(result.value);
	};
	const save = async () => {
		if (!valid || action.pending || cleanup.pending || days === data.days) return;
		const result = await action.run((ctx) => plain.setDays({ days }, ctx));
		if (result.kind === "done") setDraft((current) => (current === draft ? undefined : current));
	};
	return (
		<>
			<InputRow
				label={t("label")}
				description={t("description")}
				value={value}
				onChange={(next) => {
					setDraft(next);
					setArchived(undefined);
				}}
				onSubmit={() => void save()}
				end={
					<Button
						hierarchy="secondary"
						pending={action.pending}
						disabled={!valid || cleanup.pending || days === data.days}
						onClick={() => void save()}
					>
						{t("save")}
					</Button>
				}
			/>
			<ErrorLine text={valid ? action.error : t("invalid")} />
			<ValueRow
				label={t("cleanup")}
				description={<output>{status()}</output>}
				control={
					<Button
						hierarchy="secondary"
						pending={cleanup.pending}
						disabled={changed || action.pending || !data.days}
						onClick={() => void cleanUp()}
					>
						{t("run")}
					</Button>
				}
			/>
			<ErrorLine text={cleanup.error} />
		</>
	);
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(PiSettings, [
		{ slot: "this-pi", part: autoArchive.id("setting"), order: 20, component: ArchiveSetting },
	]);
});
