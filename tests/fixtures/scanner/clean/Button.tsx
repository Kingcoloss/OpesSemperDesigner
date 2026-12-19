export function Button({ onPress }: { onPress: () => void }) {
	return (
		<button type="button" className="min-h-11 px-4 focus-visible:ring-2" onClick={onPress}>
			Send invoice
		</button>
	);
}
