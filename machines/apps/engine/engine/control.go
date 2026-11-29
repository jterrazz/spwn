package engine

import (
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

type Work struct {
	Answering bool
	VMs       []Stopped
	// value: the servers that run: a stop skips them, and the engine keeps
	// running for them (SPEC §5.11).
	Servers []string
}

func (w Work) Empty() bool { return len(w.VMs) == 0 }

type StopReport struct {
	VMs []Stopped
	// value: "ended" (the engine ended the Awake session), "reset" (the CLI
	// set a dead engine's clamshell back to normal), or "" (nothing held, or
	// no keep-awake here).
	Awake string
	// value: the engine stopped sharing the ports of the VMs it stopped.
	Sharing bool
	// value: "stopped" (booted out now), "already stopped", "kept" (a VM
	// would not stop, so the engine still supervises it), or "for servers"
	// (a server runs, which the engine keeps running).
	Engine string
	// value: the servers it skipped.
	Servers []string
	// value: the engine's job was taken from the job manager.
	Removed bool `json:",omitempty"`
}

const (
	AwakeEnded    = "ended"
	AwakeReleased = "released"
)

const (
	EngineHalted  = "stopped"
	EngineAlready = "already stopped"
	EngineKept    = "kept"
	EngineServers = "for servers"
)

type StartReport struct {
	Already bool
	Version string
	PID     int
	// value: what the start did to the engine's job before it ran.
	Installed Installed
	// value: its Mac's permissions as the engine read them at its start;
	// one it could not tell is left out.
	Permissions permissions.Reads
	// value: whether the engine that answers runs from Spwn.app (ADR-073,
	// mode A), as its hello's executable says.
	Bundled bool        `json:",omitempty"`
	Agent   model.Agent `json:",omitzero"`
}

type RestartReport struct {
	StartReport
	// value: the VMs the engine runs once it answers again.
	VMs int
}

type Installed struct {
	// value: what bringing the engine's job to this station changed: written
	// for the first time (or changed), restarted, and the version it ran
	// before ("" when it did not answer).
	Written, Restarted bool
	From               string
	// value: the menu bar the start restarted with the engine and could not
	// bring back on the bundle's binary; zero when it did, or left it alone.
	MenuBar MenuBarLeft `json:",omitzero"`
}

type MenuBarLeft struct {
	// value: what went wrong, and the owner's step that brings it back.
	Why, Fix string
}

type StartFailedError struct {
	// value: the last line the engine's log holds, or the job manager's
	// answer when the log holds none.
	Last  string
	Cause error
}

func (e *StartFailedError) Error() string { return "the engine did not start" }

func (e *StartFailedError) Unwrap() error { return e.Cause }
