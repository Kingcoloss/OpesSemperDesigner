import { useChat } from "@ai-sdk/react";

export function Chat() {
	const { messages } = useChat();
	return (
		<section aria-live="polite">
			{messages.map((m) => (
				<p key={m.id}>{m.content}</p>
			))}
		</section>
	);
}
