export function Toolbar({ onClose }: { onClose: () => void }) {
	return (
		<div>
			<button type="button" aria-label="Close" className="h-11 w-11" onClick={onClose}>
				x
			</button>
			<button type="button" aria-label="Pin" className="h-5 w-5 min-h-6 min-w-6" onClick={onClose}>
				p
			</button>
			<a href="/help" className="h-4">Help</a>
			<input type="checkbox" className="sr-only" aria-label="Select all" />
		</div>
	);
}
