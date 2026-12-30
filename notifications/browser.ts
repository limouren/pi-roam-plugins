export function permission() {
	if (
		!window.isSecureContext ||
		typeof Notification !== "function" ||
		typeof BroadcastChannel !== "function" ||
		!navigator.locks
	)
		return "unsupported";
	return Notification.permission;
}

export function notify(title: string, body: string, tag: string, sound: boolean, open: () => void) {
	const notice = new Notification(title, { body, tag, silent: !sound });
	notice.onclick = () => {
		window.focus();
		open();
		notice.close();
	};
	return notice;
}

// A queued tab takes over automatically if the current owner closes or navigates away.
export function holdLock(name: string, acquired: () => void, mode: LockMode = "exclusive") {
	const controller = new AbortController();
	const { signal } = controller;
	void navigator.locks
		.request(name, { signal, mode }, () => {
			if (signal.aborted) return;
			acquired();
			return new Promise<void>((release) => signal.addEventListener("abort", () => release(), { once: true }));
		})
		.catch((error) => {
			if (error?.name !== "AbortError") throw error;
		});
	return () => controller.abort();
}

export function trackFocus(key: string) {
	let release: (() => void) | undefined;
	function clear() {
		release?.();
		release = undefined;
	}
	function sync() {
		if (document.visibilityState === "visible" && document.hasFocus()) {
			release ??= holdLock(key, () => {}, "shared");
		} else clear();
	}
	window.addEventListener("focus", sync);
	window.addEventListener("blur", clear);
	window.addEventListener("pagehide", clear);
	window.addEventListener("pageshow", sync);
	document.addEventListener("visibilitychange", sync);
	sync();
	return () => {
		window.removeEventListener("focus", sync);
		window.removeEventListener("blur", clear);
		window.removeEventListener("pagehide", clear);
		window.removeEventListener("pageshow", sync);
		document.removeEventListener("visibilitychange", sync);
		clear();
	};
}
