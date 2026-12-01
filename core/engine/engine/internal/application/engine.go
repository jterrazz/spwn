package application

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/host"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/configuration"
)

type Engine struct {
	// invariant: the extensions are answered as the program listed them; none is known here by name.
	Extensions []extension.Extension
	Sections   []configuration.Section
	Resolved   map[string]configuration.Values
	Fleet      gateway.Fleet
	Clock      gateway.Clock
	Jobs       []Job
	// value: the process that composed the engine, when it started, and the socket it answers on.
	PID    int
	Since  time.Time
	Socket string
	// value: the process the program runs in, which the calls of its life ask to end, and the log the engine wrote,
	// which `logs` reads.
	Process gateway.Process
	Log     gateway.Log
	// value: where the program is installed, which `upgrade` replaces.
	Install Install
}

func (e Engine) Status(context.Context, contract.NoInput) (contract.Status, error) {
	return contract.Status{Open: true, PID: e.PID, Since: e.Since.UTC().Format(time.RFC3339), Socket: e.Socket}, nil
}

// invariant: a face reads this engine only when it speaks the extension API the engine speaks; under another, the
// invariant: engine says in its own sentence which side is older, and that the older one is the one to update.
func (e Engine) Judge(_ context.Context, in contract.Speaks) (contract.Verdict, error) {
	speaks, err := strconv.Atoi(in.API)
	if err != nil || speaks < 0 {
		return contract.Verdict{}, contract.BadAPI.Of(in.API)
	}
	switch {
	case speaks == extension.API:
		return contract.Verdict{Compatible: true}, nil
	case speaks < extension.API:
		return contract.Verdict{Says: fmt.Sprintf("This app speaks extension API %d, older than the %d the engine speaks. Nothing is read until they match: update the app.", speaks, extension.API)}, nil
	default:
		return contract.Verdict{Says: fmt.Sprintf("The engine speaks extension API %d, older than the %d this app speaks. Nothing is read until they match: update Spwn.", extension.API, speaks)}, nil
	}
}

// invariant: one extension is shown as the listing shows it, found by the name it gives itself.
func (e Engine) Show(ctx context.Context, in contract.Named) (contract.Extension, error) {
	build, err := e.List(ctx, contract.NoInput{})
	if err != nil {
		return contract.Extension{}, err
	}
	for _, listed := range build.Extensions {
		if listed.Name == in.Extension {
			return listed, nil
		}
	}
	return contract.Extension{}, contract.NoExtension.Of(in.Extension)
}

func (e Engine) List(context.Context, contract.NoInput) (contract.Build, error) {
	build := contract.Build{API: extension.API, Extensions: make([]contract.Extension, len(e.Extensions))}
	for i, given := range e.Extensions {
		listed := contract.Extension{
			Name: given.Name, Summary: given.Summary, Status: host.Status(given),
			Grants: []string{}, Kinds: []string{}, Calls: []string{}, Keys: []string{}, Pages: []contract.Page{}, Checks: []string{},
			Jobs: []string{}, Histories: []string{},
		}
		for _, grant := range given.Grants {
			listed.Grants = append(listed.Grants, string(grant))
		}
		if o := given.Outline; o != nil {
			listed.Kinds, listed.Calls, listed.Keys = append(listed.Kinds, o.Kinds...), append(listed.Calls, o.Calls...), append(listed.Keys, o.Keys...)
			listed.Checks = append(listed.Checks, o.Checks...)
			for _, shown := range o.Pages {
				listed.Pages = append(listed.Pages, contract.Page{ID: shown.ID, Title: shown.Title, Icon: string(shown.Icon), Order: shown.Order})
			}
		}
		for _, kind := range given.Kinds {
			listed.Kinds = append(listed.Kinds, kind.Name)
		}
		for _, bound := range given.Calls {
			listed.Calls = append(listed.Calls, bound(nil).Meta().Name)
		}
		for _, key := range given.Keys {
			listed.Keys = append(listed.Keys, key.Name)
		}
		for _, shown := range given.Pages {
			listed.Pages = append(listed.Pages, contract.Page{ID: shown.ID, Title: shown.Title, Icon: string(shown.Icon), Order: shown.Order, Pattern: string(shown.Pattern), Call: shown.Answers, Code: shown.Code})
		}
		for _, check := range given.Checks {
			listed.Checks = append(listed.Checks, check.Name)
		}
		for _, job := range given.Jobs {
			listed.Jobs = append(listed.Jobs, job.Name)
		}
		for _, history := range given.Histories {
			listed.Histories = append(listed.Histories, history.Name)
		}
		build.Extensions[i] = listed
	}
	return build, nil
}

// value: one job as the engine holds it: named after the part that gives it, and run for the machine of that name.
type Job struct {
	Name string
	Run  func(ctx context.Context, machine string, at time.Time) error
}

// invariant: one beat reads the clock once and tells every job the same time, in the order the parts were listed. A
// job that fails stops no other: the beat fails after all of them ran, in the words of the first that failed.
func (e Engine) Beat(ctx context.Context, in contract.OnMachine) (contract.Beat, error) {
	if err := e.Fleet.Find(ctx, in.Machine); err != nil {
		return contract.Beat{}, err
	}
	beat := contract.Beat{Machine: in.Machine, Jobs: []string{}}
	at := e.Clock.Now()
	var failed error
	for _, job := range e.Jobs {
		if err := job.Run(ctx, in.Machine, at); err != nil && failed == nil {
			failed = contract.JobFailed.Because(job.Name, err)
		}
		beat.Jobs = append(beat.Jobs, job.Name)
	}
	return beat, failed
}

// invariant: the configuration is answered as it was resolved when the program started, every section in the order
// its unit was listed; a secret says that it is set, never what it is.
func (e Engine) Configuration(context.Context, contract.NoInput) (contract.Configuration, error) {
	read := contract.Configuration{Sections: make([]contract.Section, len(e.Sections))}
	for i, section := range e.Sections {
		shown := section.Shown(e.Resolved[section.Name])
		keys := make([]contract.Key, len(section.Keys))
		for j, key := range section.Keys {
			keys[j] = contract.Key{Name: key.Name, Kind: key.Kind, Value: shown[key.Name], Variable: section.Variable(key.Name), Secret: key.Secret, Summary: key.Summary}
		}
		read.Sections[i] = contract.Section{Name: section.Name, Summary: section.Summary, Keys: keys}
	}
	return read, nil
}

// value: the machine a part of the program is handed: its name, a way to run a command on it, the entries of the
// project's store, the one section of the configuration that part declared, the histories it declared, whether it
// is on there, the process the engine runs as when it runs on that machine, and the files of its home, on This Mac
// alone.
type Handle struct {
	Machine  string
	Fleet    gateway.Fleet
	Of       extension.Extension
	Project  system.Files
	Values   configuration.Values
	Kept     gateway.Histories
	Switches Switches
	Process  int
	// value: the one home of the account the engine runs as, on the Mac the engine runs on alone; none on every other
	// machine. Every file of the home a handle reaches goes through it.
	Homed    func() (host.Held, error)
	Port     func(ctx context.Context, machine extension.Machine) (system.RootPort, error)
	Installs system.Installs
	// value: what the released Spwn still holds on the Mac the engine runs on, handed on that machine alone.
	Holds extension.Released
	// value: whether a command run here does what the released Spwn owns, on a machine it holds; nil refuses none.
	Refuses func(command []string) bool
}

func (h Handle) held() (host.Held, error) {
	if h.Machine != extension.ThisMac || h.Homed == nil {
		return nil, system.NoDoor.Of(h.Machine)
	}
	home, err := h.Homed()
	if err != nil {
		return nil, system.NoDoor.Because(h.Machine, err)
	}
	return home, nil
}

func (h Handle) Read(ctx context.Context, folder, name string) ([]byte, error) {
	home, err := h.held()
	if err != nil {
		return nil, err
	}
	return home.File(ctx, folder+"/"+name)
}

func (h Handle) Remove(ctx context.Context, folder, name string) error {
	home, err := h.held()
	if err != nil {
		return err
	}
	return home.Remove(ctx, folder+"/"+name)
}

func (h Handle) Installed(ctx context.Context, path string) (bool, error) {
	if h.Installs == nil {
		return false, system.NoDoor.Of(h.Machine)
	}
	_, there, err := h.Installs.Installed(ctx, path)
	return there, err
}

func (h Handle) Engine() int { return h.Process }

func (h Handle) Guest() bool { return h.Machine != extension.ThisMac }

func (h Handle) Released() extension.Released { return h.Holds }

func (h Handle) Home(context.Context) (extension.Home, error) {
	if h.Machine != extension.ThisMac || h.Homed == nil {
		return nil, host.Homeless.Of(h.Machine)
	}
	home, err := h.Homed()
	if err != nil {
		return nil, host.Homeless.Because(h.Machine, err)
	}
	return home, nil
}

// invariant: the plan the part declares under that name reaches the one port of root of this machine, run by the
// engine; a plan it does not declare, or a machine with no port, is refused in the port's own words, and nothing runs.
func (h Handle) Root(ctx context.Context, name string) (extension.Rooted, error) {
	plan, declared := host.Plan(h.Of, name)
	if h.Port == nil || !declared {
		return nil, system.RootRefused.Of(h.Machine)
	}
	port, err := h.Port(ctx, h)
	if err != nil {
		return nil, err
	}
	return host.Root(ctx, port, plan)
}

func (h Handle) TurnedOn(ctx context.Context) (bool, error) {
	return h.Switches.TurnedOn(ctx, h.Machine, h.Of.Name)
}

func (h Handle) Turn(ctx context.Context, on bool) (string, error) {
	return h.Switches.Own(ctx, h.Machine, h.Of.Name, on)
}

// value: the name a history is kept under: the part, then the history.
func (h Handle) kept(history string) string {
	return h.Of.Name + "." + history
}

func (h Handle) Remember(ctx context.Context, history string, document json.RawMessage) error {
	keeps, err := host.Keeps(h.Of, history)
	if err != nil {
		return err
	}
	return h.Kept.Append(ctx, h.kept(history), h.Machine, document, keeps)
}

func (h Handle) History(ctx context.Context, history string) ([]json.RawMessage, error) {
	if _, err := host.Keeps(h.Of, history); err != nil {
		return nil, err
	}
	kept, err := h.Kept.Read(ctx, h.kept(history), h.Machine)
	if err != nil {
		return nil, err
	}
	documents := make([]json.RawMessage, len(kept))
	for i, document := range kept {
		documents[i] = document
	}
	return documents, nil
}

func (h Handle) Configuration() extension.Values { return h.Values }

func (h Handle) Name() string { return h.Machine }

// invariant: a command the released Spwn owns the effect of is refused on a machine it holds before it runs, whatever
// part asks it, in the one sentence of a call refused there.
func (h Handle) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	if h.Refuses != nil && h.Refuses(command) {
		return extension.Ran{}, host.Released.Of(strings.Join(command, " "))
	}
	output, exit, err := h.Fleet.Run(ctx, h.Machine, command)
	if err != nil {
		return extension.Ran{}, err
	}
	return extension.Ran{Output: output, Exit: exit}, nil
}

func (h Handle) Entries(ctx context.Context, kind string) ([]extension.Entry, error) {
	for _, declared := range h.Of.Kinds {
		if declared.Name == kind {
			return host.Entries(ctx, declared, h.Project)
		}
	}
	return nil, nil
}
