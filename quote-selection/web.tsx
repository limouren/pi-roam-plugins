import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";

import { quoteSelectionPlugin } from "./plugin.ts";
import { QuoteSelection } from "./quote-selection.tsx";

const messages = quoteSelectionPlugin.messages({
	en: { quote: "Quote" },
	"zh-Hant": { quote: "引用" },
	"zh-Hans": { quote: "引用" },
});

function SelectionControl({ where }: ComposerButtonProps) {
	const { t } = useMessages(messages);
	return where.conversation === undefined ? null : <QuoteSelection label={t("quote")} />;
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, { slot: "controls", part: quoteSelectionPlugin.id("quote"), component: SelectionControl });
});
