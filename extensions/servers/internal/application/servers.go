package application

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/servers/contract"
	"spwn.sh/extensions/servers/internal/domain"
)

// value: the histories of a server: its check, its last word alone, kept when the server is disabled so the next
// enable finds it; the tries to bring it back; the marks of its uptime; and the last beat that read it.
const (
	Checks   = "check"
	Restarts = "restarts"
	Marks    = "uptime"
	Beats    = "beat"
)

// value: the key of a Machinefile that says the check of a server, as the check is written: it wins over the one an
// enable kept.
const Key = "server-check"

type kept struct {
	Check string `json:"check"`
}

type beat struct {
	At int64 `json:"at"`
}

// invariant: whether a machine is a server is its switch of this extension, read and turned through the handle, in
// the order the engine reads it: the file it follows, then the memory, then off.
type Servers struct{}

func New() Servers { return Servers{} }

func (Servers) List(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Servers, error) {
	on, err := machine.TurnedOn(ctx)
	if err != nil || !on {
		return contract.Servers{Servers: []contract.Server{}}, err
	}
	server, err := read(ctx, machine)
	if err == nil {
		server, err = told(ctx, machine, server)
	}
	if err != nil {
		return contract.Servers{}, err
	}
	return contract.Servers{Servers: []contract.Server{server}}, nil
}

// invariant: a check that is none is refused before anything changes. A machine whose file names the extension is
// refused when the file says off, and changes nothing; when the file says on, it is a server already, and only its
// check is kept. A check the file says as `server-check:` wins, so a check given is refused there. The check is
// kept once the switch is on, never before.
func (Servers) Enable(ctx context.Context, machine extension.Machine, in contract.EnableInput) (contract.Server, error) {
	if in.Check != "" {
		if _, ok := domain.Parse(in.Check); !ok {
			return contract.Server{}, contract.BadCheck.Of(in.Check)
		}
		if file, wanted, err := declared(ctx, machine); err != nil || file != "" {
			if err == nil {
				err = contract.Declared.Of(file + ": " + Key + ": " + wanted)
			}
			return contract.Server{}, err
		}
	}
	file, err := machine.Turn(ctx, true)
	if err != nil {
		return contract.Server{}, err
	}
	if file != "" {
		on, err := machine.TurnedOn(ctx)
		if err != nil {
			return contract.Server{}, err
		}
		if !on {
			return contract.Server{}, contract.Declared.Of(file + ": servers: off")
		}
	}
	if in.Check != "" {
		if err := extension.Remember(ctx, machine, Checks, kept{Check: in.Check}); err != nil {
			return contract.Server{}, err
		}
	}
	server, err := read(ctx, machine)
	if err != nil {
		return server, err
	}
	return told(ctx, machine, server)
}

// invariant: a disable turns the switch off and changes nothing else: the machine keeps running, it is only read, and
// its check and every history are kept. A machine that is no server, and one whose file says it is, are refused, and
// nothing changes.
func (Servers) Disable(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Server, error) {
	on, err := machine.TurnedOn(ctx)
	if err != nil {
		return contract.Server{}, err
	}
	if !on {
		return contract.Server{}, contract.NotAServer.Of(machine.Name())
	}
	file, err := machine.Turn(ctx, false)
	if err != nil {
		return contract.Server{}, err
	}
	if file != "" {
		return contract.Server{}, contract.Declared.Of(file + ": servers: on")
	}
	server, err := read(ctx, machine)
	if err == nil {
		server, err = told(ctx, machine, server)
	}
	server.Server = false
	return server, err
}

// invariant: the key `server-check` plans no step: a machine that follows the file is read by it, so a check that is
// none is refused at the plan, before anything runs.
func (Servers) Plan(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
	if _, ok := domain.Parse(wanted); !ok {
		return nil, contract.BadCheck.Of(wanted)
	}
	return nil, nil
}

// invariant: at each beat, a server is read; one that does not answer is started again, only once the wait after its
// last try is over, and a machine that runs is left as it is. A mark of its uptime is written when what it says
// changes, and the beat is kept. A machine that is no server is not read at all, and a check that does not answer is
// marked, never acted on.
func (Servers) Keep(ctx context.Context, machine extension.Machine, told time.Time) error {
	at := told.Unix()
	on, err := machine.TurnedOn(ctx)
	if err != nil || !on {
		return err
	}
	server, err := read(ctx, machine)
	if err != nil {
		return err
	}
	var failed error
	if !server.Up {
		failed = restart(ctx, machine, at)
	}
	marks, err := extension.HistoryOf[domain.Mark](ctx, machine, Marks)
	if err != nil {
		return err
	}
	mark := domain.Mark{At: at, Up: server.Up && server.Health != contract.Silent}
	if domain.Changes(marks, mark) {
		if err := extension.Remember(ctx, machine, Marks, mark); err != nil {
			return err
		}
	}
	if err := extension.Remember(ctx, machine, Beats, beat{At: at}); err != nil {
		return err
	}
	return failed
}

// invariant: a try is written when the machine was started or could not be, never when it ran already; a try that
// failed counts in the wait as one that started.
func restart(ctx context.Context, machine extension.Machine, at int64) error {
	restarts, err := extension.HistoryOf[domain.Restart](ctx, machine, Restarts)
	if err != nil || !domain.Due(restarts, at) {
		return err
	}
	started, failed := machine.Start(ctx)
	if !started && failed == nil {
		return nil
	}
	if err := extension.Remember(ctx, machine, Restarts, domain.Restart{At: at, Started: started}); err != nil {
		return err
	}
	return failed
}

// invariant: a server that loops, and one whose check does not answer, is a finding; one brought back from down
// within its waits is none, nor is one no beat read yet.
func (Servers) Kept(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	on, err := machine.TurnedOn(ctx)
	if err != nil || !on {
		return nil, err
	}
	last, read, err := lastBeat(ctx, machine)
	if err != nil || !read {
		return nil, err
	}
	restarts, err := extension.HistoryOf[domain.Restart](ctx, machine, Restarts)
	if err != nil {
		return nil, err
	}
	marks, err := extension.HistoryOf[domain.Mark](ctx, machine, Marks)
	if err != nil {
		return nil, err
	}
	var found []extension.Finding
	if domain.Looping(restarts, last) {
		found = append(found, extension.Finding{
			Says:   fmt.Sprintf("%s keeps stopping: Spwn tried to bring it back %d times in 10 min", machine.Name(), len(domain.Recent(restarts, last))),
			Repair: "read why with `spwn machines logs " + machine.Name() + "`; Spwn tries again once a minute",
		})
	}
	if len(marks) > 0 && !marks[len(marks)-1].Up && len(domain.Recent(restarts, last)) == 0 {
		found = append(found, extension.Finding{
			Says:   machine.Name() + " is down: it does not answer, or its check does not",
			Repair: "run `spwn servers list --on " + machine.Name() + "` to read which, then fix what serves the check, or give `servers enable` another `--check`",
		})
	}
	return found, nil
}

// invariant: a server answers when a command runs on it; its check is asked only then, from the machine itself, and
// a check that does not answer is said, never acted on.
func read(ctx context.Context, machine extension.Machine) (contract.Server, error) {
	check, err := checked(ctx, machine)
	if err != nil {
		return contract.Server{}, err
	}
	server := contract.Server{Machine: machine.Name(), Server: true, Check: check}
	ran, err := machine.Run(ctx, "true")
	server.Up = err == nil && ran.Exit == 0
	parsed, set := domain.Parse(check)
	switch {
	case !server.Up:
		server.Health = contract.Unreached
	case !set:
		server.Health = contract.Unset
	default:
		ran, err := machine.Run(ctx, parsed.Probe()...)
		server.Health = contract.Silent
		if err == nil && ran.Exit == 0 {
			server.Health = contract.Answers
		}
	}
	return server, nil
}

// invariant: what the histories of a server tell is read up to the last beat, never the time now: a server no beat
// read tells no restart and no uptime.
func told(ctx context.Context, machine extension.Machine, server contract.Server) (contract.Server, error) {
	last, read, err := lastBeat(ctx, machine)
	if err != nil || !read {
		return server, err
	}
	restarts, err := extension.HistoryOf[domain.Restart](ctx, machine, Restarts)
	if err != nil {
		return server, err
	}
	server.Restarts, server.Looping = len(domain.Recent(restarts, last)), domain.Looping(restarts, last)
	marks, err := extension.HistoryOf[domain.Mark](ctx, machine, Marks)
	if err != nil {
		return server, err
	}
	if uptime, recorded := domain.Told(marks, last); recorded {
		server.Since, server.Availability, server.Incidents = time.Unix(uptime.Since, 0).UTC().Format(time.RFC3339), uptime.Availability, uptime.Incidents
	}
	return server, nil
}

func lastBeat(ctx context.Context, machine extension.Machine) (int64, bool, error) {
	beats, err := extension.HistoryOf[beat](ctx, machine, Beats)
	if err != nil || len(beats) == 0 {
		return 0, false, err
	}
	return beats[len(beats)-1].At, true, nil
}

// invariant: the check the file the machine follows says as `server-check:` wins; else the last one an enable kept.
func checked(ctx context.Context, machine extension.Machine) (string, error) {
	file, wanted, err := declared(ctx, machine)
	if err != nil || file != "" {
		return wanted, err
	}
	checks, err := extension.HistoryOf[kept](ctx, machine, Checks)
	if err != nil || len(checks) == 0 {
		return "", err
	}
	return checks[len(checks)-1].Check, nil
}

func declared(ctx context.Context, machine extension.Machine) (string, string, error) {
	file, raw, err := machine.Wanted(ctx, Key)
	if err != nil || file == "" {
		return "", "", err
	}
	var wanted string
	if err := json.Unmarshal(raw, &wanted); err != nil {
		return "", "", err
	}
	return file, wanted, nil
}
