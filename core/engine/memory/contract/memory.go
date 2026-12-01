package contract

import (
	"context"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

type DumpInput struct {
	Store string `json:"store" call:"flag" help:"one store of the memory, by its name"`
}

type ResetInput struct{}

// value: one document of the memory as it is printed: its store, its key, and its text, written as it was judged.
type Row struct {
	Store    string `json:"store"`
	Key      string `json:"key"`
	Document string `json:"document"`
}

// value: the memory as text: every row of every store, by the name of its store, then by its key.
type Dump struct {
	Rows []Row `json:"rows"`
}

// value: what a reset emptied, by name: every store the program fills again by itself, and no other.
type Reset struct {
	Emptied []string `json:"emptied"`
}

var (
	NoStore = failure.Mode{
		Code:   "memory.no-store",
		Type:   failure.NotFound,
		When:   "the memory keeps no store of that name",
		Repair: "print the whole memory to read the name of each store",
	}
	Closed = failure.Mode{
		Code:   "memory.closed",
		Type:   failure.Failed,
		When:   "the memory is not open: only the engine opens it, once it holds its folder",
		Repair: "open Spwn, then ask again",
	}
	Foreign = failure.Mode{
		Code:   "memory.foreign",
		Type:   failure.Refused,
		When:   "what stands at the place of the memory is not a file of its own",
		Repair: "move aside what stands at that place, then open Spwn again: the engine makes its memory there",
	}
	Newer = failure.Mode{
		Code:   "memory.newer",
		Type:   failure.Refused,
		When:   "the memory was written by a newer build of the program, so this one neither reads it nor writes over it",
		Repair: "open the newer build again, or quit it and keep the memory as it is",
	}
	Unopened = failure.Mode{
		Code:   "memory.unopened",
		Type:   failure.Failed,
		When:   "the memory could not be opened, so the engine does not start",
		Repair: "read the cause above, then open Spwn again",
	}
	StepFailed = failure.Mode{
		Code:   "memory.step-failed",
		Type:   failure.Failed,
		When:   "a step that brings the memory to the shape of this build failed: the memory is as it was before the first step, and its copy is kept beside it",
		Repair: "report it with the step named above: the memory and its copy are kept as they were",
	}
)

var Print = call.Declaration[DumpInput, Dump]{
	Name:    "memory.dump",
	Summary: "Print what the program remembers, as sorted text: every document of every store.",
	Example: "memory dump --store machine.machines",
	Errors:  []failure.Mode{NoStore, Closed},
}

var Empty = call.Declaration[ResetInput, Reset]{
	Name:    "memory.reset",
	Summary: "Empty what the program can fill again by itself, and nothing only the owner can redo.",
	Example: "reset --confirm reset",
	Errors:  []failure.Mode{Closed},
	Confirm: func(ResetInput) confirmation.Action {
		return confirmation.Action{Consequence: "what the program remembers and fills again by itself"}
	},
	Word: "reset",
}

// value: one numbered step that brings the documents of the memory from one shape to the next, forward only. It
// changes rows through what it is handed, inside the one step the whole chain runs in, and says what it does.
// invariant: a step names each kept store whose shape it leaves, with the print of that shape, so a kept store whose
// description moved with no step is refused.
type Step struct {
	Number int
	Says   string
	Shapes map[string]string
	Change func(ctx context.Context, rows Rows) error
}

// value: the rows of the memory as a step changes them, inside the step the chain runs in.
type Rows interface {
	List(ctx context.Context, store string) ([]record.Row, error)
	Put(ctx context.Context, store, key string, document []byte) error
	Delete(ctx context.Context, store, key string) error
}
