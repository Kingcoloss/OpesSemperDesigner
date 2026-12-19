export function Row({ open, onKey }: { open: () => void; onKey: (e: unknown) => void }) {
	return (
		<>
			<button type="button" onClick={open}>Invoice 2041</button>
			<div role="button" tabIndex={0} onClick={open} onKeyDown={onKey}>Invoice 2042</div>
		</>
	);
}
