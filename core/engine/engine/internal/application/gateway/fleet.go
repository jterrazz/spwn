package gateway

import "context"

// value: the machines, as the engine needs them to hand one to a part of the program.
type Fleet interface {
	// invariant: an error says the machine is not there, or could not be reached; it is already one a person can
	// read.
	Find(ctx context.Context, machine string) error
	Names(ctx context.Context) ([]string, error)
	Run(ctx context.Context, machine string, command []string) (output string, exit int, err error)
	// invariant: a machine that runs is stopped, its disk kept, and answers true once it is stopped; one that does not
	// run is left as it is and answers false.
	Stop(ctx context.Context, machine string) (stopped bool, err error)
	// invariant: a machine that does not run is started, its disk as it was, and answers true once it runs; one that
	// runs is left as it is and answers false.
	Start(ctx context.Context, machine string) (started bool, err error)
}
