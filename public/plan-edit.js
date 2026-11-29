const fields = document.querySelector("#day-fields");
const chat = document.querySelector("#plan-chat");
const message = chat.elements.message;
const status = document.querySelector("#chat-status");
let active;
let clarification;

function cancel() {
	active?.abort();
	status.textContent = "";
}

fields.addEventListener("input", () => {
	clarification = undefined;
	cancel();
});
message.addEventListener("input", cancel);
chat.addEventListener("submit", async (event) => {
	event.preventDefault();
	cancel();
	active = new AbortController();
	const { signal } = active;
	status.textContent = "Reading your message…";
	try {
		const response = await fetch("/api/plan-edit", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ message: message.value.trim(), clarification }),
			signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
		});
		const result = await response.json();
		if (signal.aborted) return;
		if (!response.ok) {
			status.textContent = result.error;
			return;
		}
		clarification = undefined;
		if (result.kind === "why") {
			const reasons = document.querySelectorAll("[data-topic]");
			status.textContent = Array.from(reasons)
				.filter(
					(node) =>
						result.topic === "all" || node.dataset.topic === result.topic,
				)
				.map((node) => node.dataset.why)
				.join(" ");
		} else if (result.kind === "clarify") {
			clarification = {
				previous: message.value.trim(),
				question: result.message,
			};
			status.textContent = result.message;
		} else {
			if (!fields.reportValidity()) {
				status.textContent = "Check the highlighted field first.";
				return;
			}
			const params = new URLSearchParams(new FormData(fields));
			for (const [key, value] of Object.entries(result.changes))
				params.set(key, String(value));
			location.assign("/planner?" + params.toString() + "#plan");
		}
	} catch {
		if (!signal.aborted)
			status.textContent =
				"The reply was unavailable. Try again or use the form.";
	}
});
