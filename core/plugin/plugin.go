package plugin

import "spwn.sh/core/kernel/effect"

// value: the number every manifest carries. It rises each time a contribution point or the surface of this API
// changes, and a manifest written for another number is refused.
const API = 1

// value: what the code of a plugin is written with, under the one import it has.
type (
	// value: what a setting of a plugin does that its manifest cannot say: the steps a value takes, and the steps
	// that take it back. It answers steps and runs none: the core shows them, and runs them once approved.
	Effect = effect.Effect
	// value: one thing to do on a machine, as a document: the words a person approves, and the command the core runs.
	Step = effect.Step
)
