import { Button, Composer } from "@earendil-works/elanor-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import styles from "./quote-selection.module.css";

const messageSelector = "[data-transcript-answer], [data-transcript-user]";
const editing = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

function selectedExcerpt(pane: Element) {
	const selection = window.getSelection();
	if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return;
	const range = selection.getRangeAt(0);
	const node = range.commonAncestorContainer;
	const element = node instanceof Element ? node : node.parentElement;
	const message = element?.closest(messageSelector);
	if (!message || message.closest("[data-attach-drop]") !== pane || element?.closest(editing)) return;
	const scroller = message.closest("[data-transcript-scroller]");
	if (!scroller) return;
	const text = selection
		.toString()
		.replace(/\r\n?/g, "\n")
		.replace(/^\n+|\n+$/g, "");
	if (!text.trim()) return;
	return { range, scroller, text };
}

function blockquote(text: string) {
	const lines = text.split("\n").map((line) => (line ? `> ${line}` : ">"));
	return `${lines.join("\n")}\n\n`;
}

function buttonPosition(pane: Element) {
	const excerpt = selectedExcerpt(pane);
	if (!excerpt) return;
	const bounds = excerpt.scroller.getBoundingClientRect();
	for (const line of excerpt.range.getClientRects()) {
		if (!line.width || line.bottom <= bounds.top || line.top >= bounds.bottom) continue;
		const below = line.top < 48;
		return {
			left: `clamp(60px, ${line.left + line.width / 2}px, 100% - 60px)`,
			top: below ? line.bottom + 7 : line.top - 7,
			transform: below ? "translateX(-50%)" : "translate(-50%, -100%)",
		};
	}
}

export function QuoteSelection({ label }: { label: string }) {
	const actions = Composer.useActions();
	const anchor = useRef<HTMLSpanElement>(null);
	const [position, setPosition] = useState<ReturnType<typeof buttonPosition>>();

	const quote = useCallback(
		(text: string) => {
			window.getSelection()?.removeAllRanges();
			actions.insert(blockquote(text), { startLine: true });
			actions.focus({ at: "caret" });
			setPosition(undefined);
		},
		[actions],
	);

	useEffect(() => {
		// Each conversation has its own drop zone, even when several panes share a session.
		const pane = anchor.current?.closest("[data-attach-drop]");
		if (!pane) return;
		let frame = 0;
		const schedule = () => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				setPosition(buttonPosition(pane));
			});
		};
		const keydown = (event: KeyboardEvent) => {
			if (event.defaultPrevented || event.isComposing || event.repeat) return;
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
			if (event.key !== "Escape" && event.key.toLowerCase() !== "r") return;
			if (event.target instanceof Element && event.target.closest(editing)) return;
			const excerpt = selectedExcerpt(pane);
			if (!excerpt) return;
			event.preventDefault();
			if (event.key === "Escape") window.getSelection()?.removeAllRanges();
			else quote(excerpt.text);
		};
		const events = new AbortController();
		const { signal } = events;
		document.addEventListener("selectionchange", schedule, { signal });
		document.addEventListener("keydown", keydown, { signal });
		pane.addEventListener("scroll", schedule, { capture: true, signal });
		window.addEventListener("resize", schedule, { signal });
		return () => {
			events.abort();
			cancelAnimationFrame(frame);
		};
	}, [quote]);

	function click() {
		const pane = anchor.current?.closest("[data-attach-drop]");
		const excerpt = pane && selectedExcerpt(pane);
		if (excerpt) quote(excerpt.text);
	}

	return (
		<>
			<span ref={anchor} hidden />
			{position &&
				createPortal(
					<div className={styles.floating} style={position}>
						<Button
							type="button"
							density="compact"
							hierarchy="primary"
							aria-keyshortcuts="R"
							onMouseDown={(event) => event.preventDefault()}
							onClick={click}
						>
							{label}{" "}
							<kbd className={styles.key} aria-hidden="true">
								R
							</kbd>
						</Button>
					</div>,
					document.body,
				)}
		</>
	);
}
