package app

import (
	"context"
	"errors"
	"io"
	"slices"

	"spwn.sh/core"
	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/engine/system"
	files "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/board"
	boarded "spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/journal"
	"spwn.sh/store"
)

// value: the name the specimen program answers to, as the configuration says it.
const Program = configuration.Program

// value: the section of the configuration the command line of the program reads: the two variables that say who it
// runs for, set for one invocation by the shell block or by an agent's session, which its terminal adapter reads by
// name.
type CLI struct {
	Terminal string `json:"terminal" help:"this terminal's id, under which spwn use keeps its machine"`
	Session  string `json:"session" help:"the session of an agent a command is run for; while it is set, every stream is read as a pipe"`
	Desktop  string `json:"desktop" default:"/usr/bin/open" help:"the program open asks to start the desktop app, handed the words of macOS's open"`
	App      string `json:"app" default:"Spwn Next" help:"the name macOS knows the desktop app by"`
}

var faces = []configuration.Section{configuration.Declare[CLI]("cli", "How the command line knows who it runs for.")}

// value: the program, composed: every call it answers, and every part that gives through the API, the core's own
// first, which is what a host is generated from.
type Composed struct {
	Calls []call.Handler
	Parts []extension.Extension
	// value: the call of the command declared `bare` by an extension, under the noun of the extension: what `spwn <noun>`
	// reaches.
	Bare map[string]string
	// value: every section of the configuration a unit of the program declares, which its reference page is written
	// from.
	Sections []configuration.Section
	// value: the socket its engine answers on, where the command line asks it, the folder of the program's state,
	// which the engine knows its own folder by, and the folder of its data, which the engine makes the folder of its
	// machines in.
	Socket, State, Data string
	// value: the folders this process searches for a program, as its PATH holds them, which the command line sends
	// the doctor as its own.
	Path string
	// value: the section of the command line, resolved.
	CLI CLI
	// value: the opening of the memory, which the engine alone does, in the folder it holds by a descriptor.
	Remember func(ctx context.Context, folder int) (closed func() error, err error)
	// value: the calls that answer with no engine, on the memory read in the folder a reader holds by a descriptor.
	Recall func(ctx context.Context, folder int) (calls []call.Handler, closed func() error, err error)
	// value: the names of the calls `Recall` answers, which the command line routes to before it recalls anything.
	Recalled []string
	// value: the names of the calls that answer with no engine as this process composed them, holding no lock.
	Unheld []string
	// value: the channels of its calls, each with its mark, as its hello announces them.
	Channels []channel.Description
	// value: what the engine hands the journal for every act that ended: the name of the call and what it ended on.
	Keep func(ctx context.Context, name string, err error) error
	// value: the link of this Mac, on every call the program answers and their channels.
	Link link.Link
}

// invariant: the program is the core, the primitives it lists, and the extensions of `extensions.go`; nothing else is
// linked. The sections its faces read are resolved beside the core's, and the process it runs in and the log it reads
// are the ones its face hands, none for a program composed for its declarations alone.
func Compose(process core.Process, log core.Log) (Composed, error) {
	return Over(core.World{Effects: store.Effects, Faces: faces, Process: process, Log: log}, Extensions...)
}

// invariant: the program composes with any list of extensions, the empty one included: the proofs hand it none, or
// the specimen, and the core does not change. It names no brick of a space: the core is composed by `core/core.go`.
func Over(world core.World, extensions ...extension.Extension) (Composed, error) {
	world.Stores = append(slices.Clone(world.Stores), journal.Store)
	composed, err := core.Compose(world, extensions...)
	if err != nil {
		return Composed{}, err
	}
	kept := journal.Compose(composed.Shelf, composed.Now)
	calls := slices.Concat(board.Compose(boardFolder), kept.Calls, composed.Calls, core.Agents(composed))
	channels, err := engine.Channels(calls, journal.Closed...)
	if err != nil {
		return Composed{}, err
	}
	cli := configuration.Read[CLI](composed.Faces[faces[0].Name])
	linked := composed.Link(channel.Build{}, channels, calls)
	return Composed{Calls: calls, Parts: composed.Parts, Bare: bared(extensions), Sections: composed.Sections, Socket: composed.Socket, State: composed.State, Data: composed.Data, Path: composed.Path, CLI: cli, Remember: composed.Remember, Recall: composed.Recall, Recalled: composed.Recalled, Unheld: composed.Unheld, Channels: channels, Keep: kept.Keep, Link: linked}, nil
}

// value: the call each extension names as its bare noun, by the name of the extension.
func bared(extensions []extension.Extension) map[string]string {
	bare := map[string]string{}
	for _, e := range extensions {
		for _, c := range e.Commands {
			if c.Bare {
				bare[e.Name] = c.Call
			}
		}
	}
	return bare
}

// value: the process `internal root-plan`: the child of one plan's root on this host, reading the engine on in and
// answering on out, which gives the rights back however it ends.
func RootPlan(in io.Reader, out io.Writer) error {
	return system.RootPlan(in, out)
}

// value: what the engine runs once when it starts: it gives back the rights of an administrator a child of a plan
// killed before its end may have left.
func ForgetRoot(ctx context.Context) error {
	return system.ForgetRoot(ctx)
}

// value: the folder of a project as the board reaches it, opened through the one door to the files of this computer
// for one call: held by what it is, never through a link and never to a file of a second name.
func boardFolder(project string) (boarded.Folder, bool, error) {
	opened, err := system.Folder(project)
	switch {
	case is(err, files.NoFolder):
		return nil, false, nil
	case err != nil:
		return nil, false, err
	}
	return doored{files: opened}, true, nil
}

type doored struct {
	files files.Files
}

func (d doored) Read(ctx context.Context, name string, most int) (boarded.Held, error) {
	read, err := d.files.Read(ctx, name, most)
	switch {
	case is(err, files.NoFile):
		return boarded.Held{}, nil
	case err != nil:
		return boarded.Held{}, err
	}
	return boarded.Held{Bytes: read.Bytes, There: read.Seen.There, Sum: read.Seen.Sum}, nil
}

func (d doored) Write(ctx context.Context, name string, data []byte, mode uint32, held boarded.Held) error {
	return d.files.Write(ctx, name, data, files.Permissions(mode), files.Seen{There: held.There, Sum: held.Sum})
}

func (d doored) Make(ctx context.Context, folder string) error {
	return d.files.Make(ctx, folder)
}

func is(err error, mode failure.Mode) bool {
	var failed *failure.Error
	return errors.As(err, &failed) && failed.Mode.Code == mode.Code
}
