package plugin

import "spwn.sh/core/kernel/effect"

// value: the number of the exported surface of this API, which rises each time that surface changes. No document
// carries it: a manifest says its kind, and is read by the one description, `Document`.
const API = 3

// value: what the code of a plugin is written with, under the one import it has.
type (
	// value: what a setting of a plugin does that its manifest cannot say: the steps a value takes, and the steps
	// that take it back. It answers steps and runs none: the core shows them, and runs them once approved.
	Effect = effect.Effect
	// value: one thing to do on a machine, as a document: the words a person approves, and the command the core runs.
	Step = effect.Step
)
