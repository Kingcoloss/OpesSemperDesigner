export function Dialog({ close }: { close: () => void }) {
	return (
		<>
			{/* opessemper-ignore FLR-03: backdrop click is a shortcut; Esc and the Close button do the same */}
			<div className="backdrop" onClick={close} />
			<div className="tile" onClick={close} /> {/* opessemper-ignore FLR-03: tile duplicates the link below for pointer users */}
			{/* opessemper-ignore FLR-03 */}
			<div className="chip" onClick={close} />
			{/* opessemper-ignore FLR-99: not a rule */}
			<div className="tag" onClick={close} />
		</>
	);
}
