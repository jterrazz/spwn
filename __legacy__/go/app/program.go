package app

import (
	"cmp"
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"time"

	"spwn.sh/core"
	"spwn.sh/core/engine/engine"
	engined "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/engine/system"
	files "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/board"
	boarded "spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/journal"
	"spwn.sh/primitives/library"
	shelved "spwn.sh/primitives/library/contract"
	"spwn.sh/store"
)

// value: the name the specimen program answers to, as the configuration says it.
const Program = configuration.Program

// value: the section of the configuration the command line of the program reads: the two variables that say who it
// runs for, set for one invocation by the shell block or by an agent's session, which its terminal adapter reads by
// name.
type CLI struct {
	Terminal string `json:"terminal" help:"a name for this terminal, under which spwn use keeps its machine; empty, the name is read from the terminal's own session"`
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
	// value: the home of the account the process runs as, below which the command line keeps the machine each
	// terminal uses; empty when the environment gives none.
	Home string
	// value: the folders this process searches for a program, as its PATH holds them, which the command line sends
	// the doctor as its own.
	Path string
	// value: the section of the command line, resolved.
	CLI CLI
	// value: the editor the owner's environment names, `vi` when it names none; his preferences file, which `preferences
	// edit` opens and Spwn never writes, empty with no home; and the variables of his environment the editor is handed.
	Editor, Preferences string
	Attended            []string
	// value: what makes the folder of the preferences file when it is missing, never the file, through the home's one owner.
	Prepare func(ctx context.Context) error
	// value: the refusals a face answers by asking the person at its terminal one input of the call.
	Questions []core.Question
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
	// value: what every part sets right on this Mac as the engine opens, and lets go as it ends.
	Open func(ctx context.Context) error
	End  func(ctx context.Context)
	// value: what the engine hands the core of every act that ended, which the core tells the owner of when it ran long.
	Ended func(name string, took time.Duration, err error)
	// value: the ssh agent the engine serves beside its socket, for the owner's own ssh to the machines of this Mac.
	Agent func(ctx context.Context, conn io.ReadWriter) error
}

// value: the editor `preferences edit` runs when the owner's environment names none.
const plainEditor = "vi"

// value: the program inside the app of Spwn, by its path there.
const Inside = "Contents/Resources/bin/" + Program

// invariant: the program is the core, the primitives it lists, and the extensions of `extensions.go`; nothing else is
// linked. The sections its faces read are resolved beside the core's, and the process it runs in and the log it reads
// are the ones its face hands, none for a program composed for its declarations alone, and so are the guest's own
// programs it keeps in its machines. It is installed in the app
// its face found, by the folder that holds it and its name there, and nowhere when none is found; it asks its
// releases on GitHub and reads the signatures of its apps with codesign, both through the one door. On a Mac, and
// only there, the vault keeps its values in the login keychain of the home and asks the owner through the sheet of
// the Mac, by `security` and `osascript` through the same door; elsewhere it keeps nothing and grants nothing.
func Compose(process core.Process, log core.Log, at, app string, guests []core.GuestProgram) (Composed, error) {
	install := engine.Installed{Version: configuration.Version, Releases: engine.ReleasesOf(system.Programs()), Signatures: system.Codesign(system.Programs())}
	if runtime.GOOS == "darwin" {
		install.Login, install.Presence = engine.LoginOf(system.Programs()), engine.SheetOf(system.Programs())
	}
	if at != "" {
		apps, err := system.Folder(at)
		if err != nil {
			return Composed{}, err
		}
		install.Apps, install.At, install.App, install.Program = apps, at, app, Inside
	}
	said, err := computerOf(computer)
	if err != nil {
		return Composed{}, err
	}
	proved, err := sshOf(ssh)
	if err != nil {
		return Composed{}, err
	}
	self, _ := os.Executable()
	if at != "" {
		self = filepath.Join(at, app, Inside)
	}
	return Over(core.World{Effects: store.Effects, Faces: faces, Process: process, Log: log, Install: install, Computer: said, Guests: guests, Self: self, ProvedSSH: proved}, Extensions...)
}

// value: what a proof that builds the program says of the `ssh` a login runs, by `-ldflags=-X spwn.sh/app.ssh=home`:
// the one the proof put at its place in the home; empty in every other build, where it is the system's.
var ssh string

// invariant: a build says the `ssh` of a login is the home's, or nothing; any other word refuses the program.
func sshOf(word string) (bool, error) {
	switch word {
	case "":
		return false, nil
	case "home":
		return true, nil
	default:
		return false, errors.New("the build says the ssh of a login is " + word + ", not home")
	}
}

// value: what a proof that builds the program says this computer is, by `-ldflags=-X spwn.sh/app.computer=no-mac`
// (or `mac`); empty in every other build, where the system the program was built for says it.
var computer string

// invariant: a build says a computer is a Mac, no Mac, or nothing; any other word refuses the program.
func computerOf(word string) (core.Computer, error) {
	switch word {
	case "":
		return core.Built, nil
	case "mac":
		return core.AMac, nil
	case "no-mac":
		return core.NoMac, nil
	default:
		return core.Built, errors.New("the build says this computer is " + word + ", neither mac nor no-mac")
	}
}

// invariant: the program composes with any list of extensions, the empty one included: the proofs hand it none, or
// the specimen, and the core does not change. It names no brick of a space: the core is composed by `core/core.go`.
// The primitives it lists stand beside the core, the Library over what ships and the project.
func Over(world core.World, extensions ...extension.Extension) (Composed, error) {
	world.Stores = append(slices.Clone(world.Stores), journal.Store)
	var read Shelved
	world.Plugin = func(ctx context.Context, name string) ([]byte, bool, error) { return read.Plugin(ctx, name) }
	world.Plugins = func(ctx context.Context) ([]string, error) { return read.Plugins(ctx) }
	world.Machinefile = func(ctx context.Context, name string) ([]byte, bool, error) { return read.Machinefile(ctx, name) }
	composed, err := core.Compose(world, extensions...)
	if err != nil {
		return Composed{}, err
	}
	kept := journal.Compose(composed.Shelf, composed.Now)
	read, err = Shelve(Shelf{Project: composed.Project, Data: composed.Data, Path: composed.Path, Home: composed.Home, Sources: composed.Sources})
	if err != nil {
		return Composed{}, err
	}
	calls := slices.Concat(board.Compose(boardFolder), kept.Calls, read.Calls, composed.Calls, core.Agents(composed, offered(read.Files), read.Yours))
	channels, err := engine.Channels(calls, journal.Closed...)
	if err != nil {
		return Composed{}, err
	}
	cli := configuration.Read[CLI](composed.Faces[faces[0].Name])
	linked := composed.Link(channel.Build{}, channels, calls)
	preferences := ""
	if composed.Home != "" {
		preferences = filepath.Join(composed.Home, configuration.Preferences())
	}
	return Composed{Calls: calls, Parts: composed.Parts, Bare: bared(extensions), Sections: composed.Sections, Socket: composed.Socket, State: composed.State, Data: composed.Data, Home: composed.Home, Path: composed.Path, CLI: cli, Editor: cmp.Or(composed.Editor, plainEditor), Preferences: preferences, Prepare: composed.Prepare, Attended: composed.Attended, Questions: core.Questions, Remember: composed.Remember, Recall: composed.Recall, Recalled: composed.Recalled, Unheld: composed.Unheld, Channels: channels, Keep: kept.Keep, Link: linked, Open: composed.Open, End: composed.End, Ended: composed.Ended, Agent: composed.Agent}, nil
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

// invariant: the process `internal guest` is the same program inside a machine, started by its Mac's engine over the
// one session it opened there: it reads one asked line on in, the line the engine's own socket reads, and answers one
// line on out, then ends. It is composed of the calls a guest answers alone, so it holds no key, opens no state and no
// socket, and writes nothing under its home; a call no guest answers is answered `call.unknown`.
func Guest(ctx context.Context, in io.Reader, out io.Writer) error {
	return command.Serve(ctx, struct {
		io.Reader
		io.Writer
	}{in, out}, guested)
}

// value: the calls a guest answers for the engine of its Mac; none yet, so every call asked is answered unknown.
var guested []call.Handler

// value: what the engine runs once when it starts: it gives back the rights of an administrator a child of a plan
// killed before its end may have left; nothing while no plan with an admin step can run on This Mac.
var ForgetRoot = forgetRoot(core.RootOnThisMac)

func forgetRoot(runs bool) func(ctx context.Context) error {
	if !runs {
		return nil
	}
	return system.ForgetRoot
}

// value: what the engine reads of each peer of its agent's socket: the user it runs as, as the kernel says it.
var Peer = system.Peer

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

// value: where the Library of the program stands: the folder of the project, the folder of the program's data, which
// holds the copies in `sources/`, the PATH and the home git runs with, and the record of the sources the engine keeps.
type Shelf struct {
	Project, Data, Path, Home string
	Sources                   engined.Sources
}

// value: the Library as the program composes it: its calls; its one read of an entry as a tree, which a brick that
// takes an entry that is a folder, an agent, is handed; and yours, the one folder it keeps the owner's own files in,
// where `library new` writes, which the agents, the skills and the teams are kept in too.
type Shelved struct {
	Calls []call.Handler
	Files func(ctx context.Context, name string) (map[string][]byte, error)
	Names func(ctx context.Context, kind string) ([]string, error)
	Yours string
}

// invariant: a plugin's file is the one file of its entry under `plugins/`: a name the Library does not hold, or holds
// as another kind, is no plugin, and every other failure of the read is said.
func (s Shelved) Plugin(ctx context.Context, name string) ([]byte, bool, error) {
	return s.one(ctx, name, "plugins/")
}

// invariant: a Machinefile of the Library is the one file of its entry under `machinefiles/`, read as a plugin's is.
func (s Shelved) Machinefile(ctx context.Context, name string) ([]byte, bool, error) {
	return s.one(ctx, name, "machinefiles/")
}

func (s Shelved) one(ctx context.Context, name, folder string) ([]byte, bool, error) {
	if s.Files == nil {
		return nil, false, nil
	}
	entry, err := s.Files(ctx, name)
	if is(err, shelved.NoFile) || is(err, shelved.BadName) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	for file, raw := range entry {
		if strings.HasPrefix(file, folder) && strings.Count(file, "/") == 1 && strings.HasSuffix(file, ".yaml") {
			return raw, true, nil
		}
	}
	return nil, false, nil
}

func (s Shelved) Plugins(ctx context.Context) ([]string, error) {
	if s.Names == nil {
		return nil, nil
	}
	return s.Names(ctx, "plugin")
}

// invariant: the Library is handed every folder through the one door: his project, a folder he names and each copy
// of a shared source, under the folder of the program's data; git as the door's typed program, which never climbs
// into the folder of the copies; and the record of the sources the engine keeps, since the Library keeps none.
func Shelve(at Shelf) (Shelved, error) {
	root := at.Project
	if root == "" {
		root = "."
	}
	project, err := system.Folder(root)
	if err != nil {
		return Shelved{}, err
	}
	copies := ""
	if at.Data != "" {
		copies = filepath.Join(at.Data, "sources")
	}
	given := library.Given{
		Shipped: store.Files,
		Root:    root,
		Project: held{files: project},
		Open:    open,
		Sources: kept{sources: at.Sources},
		Git:     system.Git(system.Programs(), at.Path, at.Home, copies),
		Copies:  shelved.Copies{At: copies, Open: open},
	}
	return Shelved{Calls: library.Compose(given), Files: library.Files(given), Names: library.Names(given), Yours: given.Root}, nil
}

// invariant: a name whose source holds no file of it, or that names no source this Mac follows, is an entry not found,
// which the brick that asked says in its own words; any other refusal of the Library is its failure.
func offered(files func(ctx context.Context, name string) (map[string][]byte, error)) func(ctx context.Context, name string) (map[string][]byte, bool, error) {
	return func(ctx context.Context, name string) (map[string][]byte, bool, error) {
		entry, err := files(ctx, name)
		if is(err, shelved.NoFile) || is(err, shelved.NoSource) {
			return nil, false, nil
		}
		return entry, err == nil, err
	}
}

func open(path string) (shelved.Folder, error) {
	opened, err := system.Folder(path)
	if is(err, files.NoFolder) {
		return nil, shelved.ErrNoFolder
	}
	if err != nil {
		return nil, err
	}
	return held{files: opened}, nil
}

// value: a folder as the Library reaches it, through the door: a file read whole below it, never through a link.
type held struct {
	files files.Files
}

func (h held) List(ctx context.Context, folder string) ([]string, error) {
	names, err := h.files.List(ctx, folder)
	if is(err, files.NoFolder) {
		return nil, shelved.ErrNoFolder
	}
	return names, err
}

func (h held) Read(ctx context.Context, name string, most int) ([]byte, error) {
	read, err := h.files.Read(ctx, name, most)
	if is(err, files.NoFile) {
		return nil, shelved.ErrNoFile
	}
	return read.Bytes, err
}

// invariant: a file is created against having seen nothing there, so a path that holds anything is refused by the
// door and left as it was.
func (h held) Create(ctx context.Context, name string, data []byte) error {
	if folder := filepath.Dir(name); folder != "." {
		if err := h.files.Make(ctx, folder); err != nil {
			return err
		}
	}
	err := h.files.Write(ctx, name, data, 0o644, files.Seen{There: false})
	if is(err, files.Changed) || is(err, files.Link) || is(err, files.NotAFile) || is(err, files.TwoNames) {
		return shelved.ErrExists
	}
	return err
}

// value: the sources the engine keeps, as the Library reads them.
type kept struct {
	sources engined.Sources
}

func (k kept) List(ctx context.Context) ([]shelved.Kept, error) {
	held, err := k.sources.List(ctx)
	listed := make([]shelved.Kept, len(held))
	for i, one := range held {
		listed[i] = shelved.Kept{Name: one.Name, Address: one.Address, Folder: one.Folder, Commit: one.Commit}
	}
	return listed, err
}

func (k kept) Get(ctx context.Context, name string) (shelved.Kept, bool, error) {
	one, found, err := k.sources.Get(ctx, name)
	return shelved.Kept{Name: one.Name, Address: one.Address, Folder: one.Folder, Commit: one.Commit}, found, err
}

func (k kept) Follow(ctx context.Context, source shelved.Kept) error {
	err := k.sources.Follow(ctx, engined.Source{Name: source.Name, Address: source.Address, Folder: source.Folder, Commit: source.Commit})
	if errors.Is(err, engined.ErrTaken) {
		return shelved.ErrTaken
	}
	return err
}

func (k kept) Forget(ctx context.Context, name string) error {
	return k.sources.Forget(ctx, name)
}

func is(err error, mode failure.Mode) bool {
	var failed *failure.Error
	return errors.As(err, &failed) && failed.Mode.Code == mode.Code
}
