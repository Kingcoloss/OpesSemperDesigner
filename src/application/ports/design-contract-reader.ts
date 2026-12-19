import type {
	ContractError,
	DesignContract,
} from "../../domain/design-contract/model.ts";

export type ContractRead =
	| { readonly ok: true; readonly contract: DesignContract }
	| { readonly ok: false; readonly errors: readonly ContractError[] };

/**
 * The one port for design-contract formats. The pinned DESIGN.md format is read by a single
 * adapter (src/adapters/design-contract/), so a spec change touches only that adapter (ADR-0003).
 */
export interface DesignContractReader {
	read(text: string): ContractRead;
}
