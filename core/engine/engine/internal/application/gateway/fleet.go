package gateway

import "context"

// value: the machines, as the engine needs them to hand one to a part of the program.
type Fleet interface {
	// invariant: an error says the machine is not there, or could not be reached; it is already one a person can
	// read.
	Find(ctx context.Context, machine string) error
	Names(ctx context.Context) ([]string, error)
	Run(ctx context.Context, machine string, command []string) (output string, exit int, err error)
}

// value: the machines this engine runs itself, as its quit needs them.
type Guests interface {
	// value: the names of the ones that run now.
	Running(ctx context.Context) ([]string, error)
	// invariant: it returns once the machine is stopped, its disk kept; an error is already one a person can read.
	Stop(ctx context.Context, machine string) error
}
