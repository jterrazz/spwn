package extension

import "spwn.sh/core/kernel/page"

// value: the scope that holds every machine there is.
const Everywhere = page.Everywhere

// value: why a machine of a scope has no answer: the code of the refusal and its sentence, or the words of what broke.
type Missed struct {
	Code string `json:"code,omitempty"`
	Why  string `json:"why"`
}

// value: one machine of a scope, as a read over many machines answers it: the machine, and what its read answered, or
// why it answered nothing.
// invariant: exactly one of `Answer` and `Missed` is said.
type Row[Out any] struct {
	Target string  `json:"target"`
	Answer *Out    `json:"answer,omitempty"`
	Missed *Missed `json:"missed,omitempty"`
}

// value: a read written for one machine, answered for each machine of a scope: `all`, or the name of one machine, then
// one row per machine in the order the machines are listed. A machine that could not be read is a row that says why,
// never a failed read.
type Scoped[Out any] struct {
	Scope string     `json:"scope"`
	Rows  []Row[Out] `json:"rows"`
}
