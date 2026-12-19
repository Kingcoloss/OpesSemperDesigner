export function CloseButton({ onClose }: { onClose: () => void }) {
	return (
		<button type="button" aria-label="Close" className="h-5 w-5" onClick={onClose}>
			x
		</button>
	);
}
