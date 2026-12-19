export function SaveButton({ onSave }: { onSave: () => void }) {
	return (
		<button type="button" className="rounded px-4 py-3 focus:outline-none" onClick={onSave}>
			Save draft
		</button>
	);
}
