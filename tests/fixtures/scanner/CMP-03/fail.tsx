import { useChat } from "@ai-sdk/react";

export function Chat() {
	const { messages } = useChat();
	return (
		<section>
			{messages.map((m) => (
				<p key={m.id}>{m.content}</p>
			))}
		</section>
	);
}
