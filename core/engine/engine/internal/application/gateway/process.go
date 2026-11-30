package gateway

import "context"

// value: the process the program runs in, as the calls of its own life ask it: the engine held open by Spwn Next, or
// the command line that answers a call by itself.
type Process interface {
	// invariant: asked once a call answered: the engine ends after every call it took has answered, then starts again
	// in the same process when `again`. A process that is no engine held open ignores it.
	End(again bool)
	// invariant: asked once a call answered, for a new build put in the program's place: the engine ends after every
	// call it took has answered, and the new build starts as its engine on trial. Kept runs once that engine answered
	// its first hello; Back runs when none came in its time, and the build Back put in place opens again. A process
	// that is no engine held open ignores it.
	Try(trial Trial)
	// value: whether this process is the engine, held open by Spwn Next.
	Held() bool
	// value: whether an engine answers on the socket at the engine's place.
	Answers() bool
	// value: what stands at the place of the program's state that is not its own folder, read without writing
	// anything; empty when it is, or when it is not made yet.
	Foreign() string
	// value: the socket left at the engine's place when no engine answers on it; empty when there is none.
	Stale() string
	// value: the program of that name the system finds first in the folders it searches, and whether it is this
	// program's own file, links followed; empty when none is found. Nothing is run to read it.
	First(name string, search []string) (path string, own bool)
}

// value: a new build on trial in the program's place, the build before kept beside it: its version, what keeps it
// and keeps the build before as the one way back, in the place of the one kept until then, and what puts the build
// before back in its place and discards the new one.
type Trial struct {
	Version string
	Kept    func(ctx context.Context) error
	Back    func(ctx context.Context) error
}
