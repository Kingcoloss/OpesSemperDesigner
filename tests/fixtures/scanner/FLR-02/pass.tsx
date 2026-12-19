export function SaveButton({ onSave }: { onSave: () => void }) {
	return (
		<button
			type="button"
			className="rounded px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
			onClick={onSave}
		>
			Save draft
		</button>
	);
}
