package engine

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"
	"time"

	"spwn.sh/core/engine/device"
	devicecontract "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/internal/infrastructure/books"
	"spwn.sh/core/engine/engine/internal/infrastructure/process"
	"spwn.sh/core/engine/engine/internal/infrastructure/releases"
	"spwn.sh/core/engine/engine/internal/infrastructure/uses"
	"spwn.sh/core/engine/findings"
	needing "spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/engine/memory"
	"spwn.sh/core/engine/migrations"
	"spwn.sh/core/engine/navigation"
	"spwn.sh/core/engine/permissions"
	"spwn.sh/core/engine/system"
	systemfiles "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/vault"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/page"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/kernel/secret"
	"spwn.sh/core/plugin"
)

// value: where the program runs: its project folder, the current one when empty. Everything else about how it runs
// is its configuration.
type World struct {
	Project string
	// value: the effects of the plugins of the store, as the list of the store gives them; the core names none.
	Effects []plugin.Effect
	// value: the sections of the configuration the faces of the program declare, resolved beside the engine's and
	// listed by it; the core reads none of them.
	Faces []configuration.Section
	// value: the stores the primitives of the program keep in the memory, each declared by its primitive and opened
	// on the shelf the engine answers.
	Stores []record.Store
	// value: the plugins of the Library the program lists beside the engine: a plugin's file by its Library name, and
	// the names of every plugin; none for a program with no Library.
	Plugin  func(ctx context.Context, name string) (raw []byte, found bool, err error)
	Plugins func(ctx context.Context) ([]string, error)
	// value: a Machinefile of the Library the program lists, by its Library name; none for a program with no Library.
	Machinefile func(ctx context.Context, name string) (raw []byte, found bool, err error)
	// value: the process the engine runs in and when it was composed, which `engine.status` says.
	PID   int
	Since time.Time
	// value: the process the program runs in, as the calls of its own life ask it; none for a program that is never
	// held open, whose quit and restart end nothing. The log the engine wrote, as `logs` reads it; none for a program
	// that reads none.
	Process Process
	Log     Log
	// value: where the program is installed and the page of its releases, as its face found them; none for a program
	// composed for its declarations alone.
	Install Installed
	// value: whether this computer is a Mac, listed first among its machines as This Mac: as the program was built,
	// for the program itself, or as a proof says, whatever system the proof runs on. The configuration never says it.
	Computer Computer
	// value: the guest's own program the build ships, one per system and architecture of a guest; none for a build
	// of the sources, whose machines keep whatever program they hold.
	Guests []GuestProgram
	// value: the path of the program that runs, which the owner's ssh starts to carry a session to a machine; none for
	// a program that carries none.
	Self string
	// value: whether a proof says the `ssh` a login to a machine the released Spwn runs is the one it put at its place
	// in the home; false in every other build, where it is the system's. The configuration never says it.
	ProvedSSH bool
}

// value: the guest's own program of this build for guests of one system and one architecture, as Go names them
// (`darwin`, `linux`; `arm64`): its bytes, already held to the sum the build recorded beside them.
type GuestProgram struct {
	OS, Arch string
	Bytes    []byte
}

// value: what this computer is said to be: `Built`, the zero value, a Mac exactly where the program was built for
// macOS; `AMac` and `NoMac`, what a proof says, whatever system it runs on.
type Computer int

const (
	Built Computer = iota
	AMac
	NoMac
)

// value: what `upgrade` replaces and asks: the version the program was built as, `dev` for a build of the sources;
// the page of its releases; the folder that holds its app, by its door and its path, none when it runs from no app;
// the app's name there and the path of the program inside it. What `uninstall` takes away besides lies in the folder
// `.local` of the home: given by its door for a proof, or opened on the home the configuration names as the call runs.
type Installed struct {
	Version  string
	Releases Releases
	Apps     systemfiles.Files
	At       string
	App      string
	Program  string
	Local    systemfiles.Files
	// value: the signatures of the apps, read before a new app takes the place of the one that runs.
	Signatures systemfiles.Signatures
	// value: the vault's door to the keychain of this Mac, which keeps every secret and which `uninstall` empties of
	// the program's items through the vault alone; none is the door of a Mac that reaches no keychain.
	Keychain Keychain
	// value: the keychain in a file, which the engine opens on the login keychain of the home the configuration names
	// when no keychain is handed; none for a Mac that has no keychain.
	Login func(file string) Keychain
	// value: the sheet of this Mac that asks its owner before a machine is given the use of a secret; none for a Mac
	// that shows none, where nothing is granted.
	Presence Presence
}

type (
	Keychain = vault.Keychain
	Presence = vault.Presence
	Releases = gateway.Releases
	Release  = gateway.Release
)

// value: the page of Spwn's releases on GitHub, fetched through the door to the programs of this Mac.
func ReleasesOf(mac systemfiles.Runner) Releases {
	return releases.GitHub{Mac: mac}
}

// value: the keychain in a file, the login keychain the engine opens, reached by `security` through the door to the
// programs of this Mac.
func LoginOf(mac systemfiles.Runner) func(file string) Keychain {
	return func(file string) Keychain { return vault.KeychainFile(mac, file) }
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, through the door to its
// programs.
func SheetOf(mac systemfiles.Runner) Presence {
	return vault.Sheet(mac)
}

// value: the section of the configuration the engine reads of its own upgrade: whether it may ask the page of its
// releases at all.
type Upgrades struct {
	Ask bool `json:"ask" default:"true" help:"whether Spwn may ask the page of its releases for a newer version of itself; false keeps it from ever asking"`
}

var upgrades = configuration.Declare[Upgrades]("upgrade", "How Spwn learns of a newer version of itself.")

// value: the engine, composed: its calls, the calls a brick above may ask, every part that gives through the API,
// the ones of the spaces first, every section of the configuration, the socket it answers on, the folder of the program's state and the folder of its data, which holds the folder of the machines, each
// empty when the home gives the program no place.
type Core struct {
	Calls    []call.Handler
	Peers    *call.Router
	Parts    []extension.Extension
	Sections []configuration.Section
	Socket   string
	State    string
	Data     string
	// value: the folder of the project the engine runs in, which a primitive beside the engine and the bricks that
	// keep its files are handed.
	Project string
	// value: the folders the process searches for a program, as the configuration's adapter read its PATH: what a
	// face that asks the doctor sends as its own.
	Path string
	// value: the home of the account the process runs as, which a program the engine runs for a primitive is handed
	// as its own, so git signs in with the owner's keys and reads nothing else of his.
	Home string
	// value: the editor the owner's environment names, as the configuration's adapter read its EDITOR, empty when it
	// names none; and the variables of his environment a program run at his terminal is handed, each that is set, as
	// `NAME=value`.
	Editor   string
	Attended []string
	// value: what makes the folder of the preferences file, through the home's one owner, when it is missing, and
	// never the file; it fails when the home is no whole path.
	Prepare func(ctx context.Context) error
	// value: the values of each section the faces of the program declare, resolved with the rest: each face reads
	// its own.
	Faces map[string]configuration.Values
	// value: the opening of the memory, in the folder the engine holds by a descriptor, which the engine alone does.
	Remember func(ctx context.Context, folder int) (closed func() error, err error)
	// value: the calls that answer with no engine, on the memory read in the folder a reader holds by a descriptor.
	Recall func(ctx context.Context, folder int) (calls []call.Handler, closed func() error, err error)
	// value: the names of the calls `Recall` answers.
	Recalled []string
	// value: the names of the calls of `Calls` that answer with no engine as they are, holding no lock: the doctor and
	// the log, which read the folder of the program's state through the process and the log they are handed, and
	// write nothing.
	Unheld []string
	// value: the shelf of the memory, which refuses every read and write until the engine opened it, and the clock the
	// engine reads, for the primitives a program opens on them.
	Shelf record.Shelf
	Now   func() time.Time
	// value: the shared sources this Mac follows, kept by the engine in its memory for the Library a program lists.
	Sources contract.Sources
	// value: the calls a far device reaches, each put behind the book of `device`, which the link hands every call
	// it is asked from afar.
	Door func(handlers []call.Handler) []call.Handler
	// value: the delivery of a secret of the vault to a machine of this Mac it is granted to, which the part that starts
	// a machine asks; refused when the link asks it.
	Deliver func(ctx context.Context, machine, name string) (secret.Value, error)
	// value: the link of this Mac, composed once the program knows every call it answers and their channels: its door
	// answers those calls behind the book, and what each Mac it dials needs is listed beside this Mac's.
	Link func(build channel.Build, channels []channel.Description, program []call.Handler) link.Link
	// value: what every part sets right on this Mac as the engine opens, once its memory is open and before it takes
	// a call, and what every part lets go as it ends, which the engine waits for before it exits.
	Open func(ctx context.Context) error
	End  func(ctx context.Context)
	// value: what the process that holds the engine hands it of every act that ended: the name of its call, how long
	// it ran, and what it ended on; the engine judges which one to tell the owner of, through `engine.notices`.
	Ended func(name string, took time.Duration, err error)
	// value: the ssh agent the owner's own ssh signs a login to a machine of this Mac through, over one connection the
	// engine took on its socket: this Mac's device key alone, for a session bound to a host key pinned for a machine
	// of this Mac, and nothing else.
	Agent func(ctx context.Context, conn io.ReadWriter) error
	// value: whether the released Spwn still holds the machine of that name, which a brick above puts its calls that
	// act behind (`host.Beside`).
	Holds func(ctx context.Context, machine string) bool
}

// value: the notice the engine tells of an act that ended, and whether it tells one: what `engine.notices` sends.
func Told(name string, took time.Duration, err error) (contract.Notice, bool) {
	return application.Told(name, took, err)
}

// value: the variables of the owner's environment an editor run at his terminal needs: where programs are, his home,
// what his terminal is, his language, and where a program writes what it keeps for a moment.
var atTheTerminal = []string{"PATH", "HOME", "USER", "LOGNAME", "SHELL", "TERM", "COLORTERM", "LANG", "LC_ALL", "LC_CTYPE", "TMPDIR"}

// invariant: a channel of security is a guard: when the identity of a device, what a part was granted, the
// permissions or the vault differ between two engines, the whole link is refused, never the channel alone. The hello
// itself is the link's own guard.
var Guards = []string{"device", "grants", "permissions", "vault"}

// value: the channels of every call a program answers, each with its mark, as its hello announces them; the closed
// lists of the page are the core's, the others are handed by the program for the primitives it lists, and a named
// text or an interface no list declares refuses the program. A call not marked far is answered at this Mac alone, and is of no channel.
func Channels(calls []call.Handler, closed ...schema.Closed) ([]channel.Description, error) {
	metas := make([]call.Meta, 0, len(calls))
	for _, handler := range calls {
		if meta := handler.Meta(); meta.Far {
			metas = append(metas, meta)
		}
	}
	return channel.Of(metas, Guards, slices.Concat(page.Closed, closed))
}

// value: where the configuration and the time are read from, and the process the program runs in, as whoever
// composes the engine hands them.
type (
	Configuration = gateway.Configuration
	Clock         = gateway.Clock
	Process       = gateway.Process
	Trial         = gateway.Trial
	Log           = gateway.Log
)

// value: a process that is no engine and has nothing to read: what a program composed for its declarations alone
// runs in.
type unheld struct{}

func (unheld) End(bool)                              {}
func (unheld) Try(Trial)                             {}
func (unheld) Held() bool                            { return false }
func (unheld) Answers() bool                         { return false }
func (unheld) Foreign() string                       { return "" }
func (unheld) Stale() string                         { return "" }
func (unheld) First(string, []string) (string, bool) { return "", false }

// value: a log with no line, read by a program composed for its declarations alone.
type unwritten struct{}

func (unwritten) Read(_ context.Context, _ bool, each func([]contract.Line)) error {
	each(nil)
	return nil
}

func (unwritten) File() string { return "" }

// value: a page a part gives, as the space that shows the pages of a machine is told it: `Code` is empty for a page
// whose body is blocks, and the icon and the order are the ones the tree lists it under.
type Page struct {
	ID, Title, Icon, Pattern, Call, Code string
	Order                                int
}

// value: the machines, as a space gives them to the engine: the calls that answer for them, the names of the ones
// that are there, whether one is there, a command run on one, and one stopped when it runs. An error it answers is
// already one a person can read.
type Fleet struct {
	Calls []call.Handler
	Names func(ctx context.Context) ([]string, error)
	Find  func(ctx context.Context, machine string) error
	Run   func(ctx context.Context, machine string, command []string) (output string, exit int, err error)
	Stop  func(ctx context.Context, machine string) (stopped bool, err error)
	// value: whether the engine of this Mac made the machine, as its own memory keeps it; nil says none was.
	Made func(ctx context.Context, machine string) (bool, error)
	// value: the page of the place of one machine, the one its entry opens, with the gestures of its life; nil when the
	// space gives none.
	Place func(ctx context.Context, machine string) (page.Document, error)
	// value: whether a host key, its line `ssh-ed25519` then its key, is pinned for a machine of this Mac, which the
	// agent of the owner's ssh asks before it signs; nil says none is. The owner's ssh files written again as the
	// engine opens, and its block taken back from his configuration as Spwn is uninstalled; nil writes nothing.
	Pinned func(ctx context.Context, hostKey string) bool
	Spell  func(ctx context.Context) error
	Unled  func(ctx context.Context) error
	// value: whether the released Spwn still holds the machine of that name, which every part is then told; nil says
	// it holds none.
	Released func(machine string) bool
	// value: whether a command run on a machine the released Spwn holds does what it owns, refused there whatever part
	// asks it; nil refuses none.
	Refuses func(command []string) bool
}

// value: what every part gave, collected once, for the bricks of a space that own each concept.
type Given struct {
	// value: the files of the project, read and written through the door below its folder alone, which the engine
	// opened once as it composed: the folder it opened, known by its identity, whatever is at its path later.
	Files   systemfiles.Files
	Effects []plugin.Effect
	Keys    []extension.Key
	Checks  []extension.Check
	// value: the pages that say a line of a machine, each with its line read through the handle of who gave it.
	Briefs []extension.Page
	// value: what needs the owner on one machine, as this Mac read it, ranked: the needs brick's, for the overview.
	Needs func(ctx context.Context, machine string) []needing.Need
	// value: the handle of a part on a machine, scoped by what the part declared, as the engine opens it.
	Open func(part extension.Extension) host.Open
	// value: the shelf of the memory, which refuses every read and write until the engine opened it, for the stores a
	// space declares; and the plugins and the Machinefiles of the Library, as the program hands them.
	Shelf       record.Shelf
	Plugin      func(ctx context.Context, name string) (raw []byte, found bool, err error)
	Plugins     func(ctx context.Context) ([]string, error)
	Machinefile func(ctx context.Context, name string) (raw []byte, found bool, err error)
	// value: whether the engine of this Mac made the machine of that name, read from the fleet once a space gave it.
	Made func(ctx context.Context, machine string) (bool, error)
	// value: the home of the owner and the folder of the program's data under it, for the calls of a space alone,
	// empty when the home gives none.
	Home, Data string
}

// value: what the machines of a space are composed on: the owner's environment as the engine was given it, read by
// name, what every part shows on a machine, the values of the sections the spaces declare, by section, the shelf of
// the memory, which refuses every read and write until the engine opened it, the clock, the folder of the
// program's data, empty when the home gives none, the home, opened once by the engine and handed by it alone, and
// what this computer is, as the world of the engine says, and this Mac's device key, the one key that identifies
// this Mac.
type Reach struct {
	Computer Computer
	Variable func(name string) (string, bool)
	Pages    []Page
	Values   map[string]configuration.Values
	Shelf    record.Shelf
	Now      func() time.Time
	Data     string
	Home     func(ctx context.Context) (Home, error)
	// value: this Mac's device key, through the device brick's port: its public line, and its signature of a
	// message, the SHA-256 of it in ASN.1, beside the line it signed with; `device.no-key` on a Mac that holds none.
	Own  func(ctx context.Context) (string, error)
	Sign func(ctx context.Context, message []byte) (string, []byte, error)
	// value: the guest's own program the build ships, as the world handed it.
	Guests []GuestProgram
	// value: the carry of every store of the engine whose keys or documents name a machine, which a machine renamed
	// runs with its own record in one step: the histories of every part, the switches, the needs cleared, and the
	// grants of the vault.
	Carries []record.Carry
	// value: the folder of the project as the process was composed in it, which a path on this Mac that is not
	// absolute is read from; empty when none was handed.
	Project string
	// value: what follows a machine renamed outside the memory: the machine each terminal chose with `use`.
	Renamed func(ctx context.Context, from, to string)
	// value: the folder of the program's state, which the engine's socket lies in, empty when the home gives none, and
	// the path of the program that runs, as the world handed it.
	State, Self string
	// value: whether this Mac's book holds a paired Mac under the name, and the owner told of something, in the words a
	// notification of the Mac shows: its title and one line, to every watch of `engine.notices`.
	Paired func(ctx context.Context, name string) (bool, error)
	Tell   func(title, body string)
	// value: whether a proof said the `ssh` a login runs is its own, as the world handed it.
	ProvedSSH bool
}

// value: the home of This Mac as the engine opened it, the one time it is opened: its whole path, the door of its
// files, and the home the system's list of users gives the account the engine runs as, which HOME may name
// apart; empty when the directory names none.
type Home struct {
	Path    string
	Files   systemfiles.Files
	Account string
}

// value: what the file a machine follows declares under one key, read by the space that owns the file.
type Declared = application.Declared

// value: what stands on the engine, as the one file that names the bricks of the spaces hands it: the parts they
// give through the API, built from what every part gave, the machines, handed the owner's environment as the engine
// was given it, read by name, what every part shows on a machine, what the file a machine follows declares, and the
// calls of a space that answer on no machine, over the files of the project.
// invariant: the engine names no brick of a space. With nothing handed, it composes whole: no part of a space, no
// machine, no machine that follows a file, and no call of a space. Machines a space refuses to compose refuse the
// engine, in the space's own words.
type Spaces struct {
	Parts    func(Given) []extension.Extension
	Fleet    func(Reach) (Fleet, error)
	Declared func(Given) Declared
	Calls    func(Given) []call.Handler
	// value: the stores the bricks of the spaces keep in the memory, and the sections of the configuration they read,
	// each declared by its brick.
	Stores   []record.Store
	Sections []configuration.Section
	// value: the door to the programs of the Mac the engine runs on, which the engine's own bricks run through; with
	// none, they run nothing.
	Mac systemfiles.Runner
	// value: the one port of root of a machine, which the admin steps a part declares run through, given what tells
	// whether Spwn made a machine; with none, every plan of admin steps is refused before anything runs.
	Root func(made func(ctx context.Context, machine string) (bool, error)) func(ctx context.Context, machine extension.Machine) (systemfiles.RootPort, error)
	// value: the name This Mac has, read from the shelf of the memory, which a call that erases on This Mac is
	// confirmed by; with none, This Mac is named This Mac.
	Here func(shelf record.Shelf) host.Here
	// value: the pages that list what a brick of a space keeps, each read once for its whole space.
	Lists []List
	// value: the openings of the labels of the jobs the released Spwn owns, which every part is handed on each machine
	// the fleet says the released Spwn holds, and acts on none of.
	Released []string
}

// value: a page that lists what a brick of a space keeps, read once for its whole space and never for a machine: its
// id, its title, the mark of its entry, its place in its group, the space and the group of its tree that list it, the
// pattern it is laid out in, the call that answers it, asked as any brick asks another, and the presenter that folds
// that answer into its document. A list whose brick does not answer it yet says no call: its entry is listed and
// nothing reads it.
type List struct {
	ID, Title, Mark, Group string
	Order                  int
	Space                  extension.Space
	Pattern                extension.Pattern
	Answer                 func(ctx context.Context, peers *call.Router) (any, error)
	Blocks                 func(answer json.RawMessage) (extension.Document, error)
}

// invariant: a list is read as a page of a part is: its call is asked, its answer is written as the wire writes it,
// and its presenter is handed those bytes alone; a document that is not sound, that its pattern does not hold, or
// whose button makes a call, since a list declares no act, is refused here and reaches no face.
func (l List) whole(peers *call.Router) func(ctx context.Context) (extension.Document, error) {
	if l.Answer == nil {
		return nil
	}
	return func(ctx context.Context) (extension.Document, error) {
		answer, err := l.Answer(ctx, peers)
		if err != nil {
			return extension.Document{}, err
		}
		written, err := json.Marshal(answer)
		if err != nil {
			return extension.Document{}, err
		}
		document, err := l.Blocks(written)
		if err != nil {
			return extension.Document{}, fmt.Errorf("the presenter of the page %s: %w", l.ID, err)
		}
		if err := document.Sound(); err != nil {
			return extension.Document{}, fmt.Errorf("the page %s: %w", l.ID, err)
		}
		if err := document.Fits(l.Pattern); err != nil {
			return extension.Document{}, fmt.Errorf("the page %s: %w", l.ID, err)
		}
		if err := host.Offers(l.ID, nil, document); err != nil {
			return extension.Document{}, err
		}
		return document, nil
	}
}

// invariant: the one place the configuration of the program is read from the process: its file and its environment.
// An empty project is the folder the process runs in as it is composed, read once and held whole, so a process that
// moves later keeps its project.
func Compose(world World, spaces Spaces, extensions ...extension.Extension) (Core, error) {
	world.PID, world.Since = os.Getpid(), process.Clock{}.Now()
	if world.Project == "" {
		current, err := os.Getwd()
		if err != nil {
			return Core{}, err
		}
		world.Project = current
	}
	folder, err := system.Folder(world.Project)
	if err != nil {
		return Core{}, err
	}
	return over(process.Configuration{Files: folder}, process.Clock{}, world, folder, spaces, extensions...)
}

// invariant: the engine holds whatever parts it is handed, none by name: the ones of the spaces and the extensions
// alike. Each concept is collected once and handed to the space, whose bricks give through the same API and are
// refused by the same rules. The configuration is resolved once, here: each part is handed its own section and no
// other. A program that cannot be composed, or whose configuration is wrong, is refused here, before any call runs.
// The time is read from the one clock it is handed, and told to every job.
func Over(source Configuration, clock Clock, world World, spaces Spaces, extensions ...extension.Extension) (Core, error) {
	project := world.Project
	if project == "" {
		project = "."
	}
	folder, err := system.Folder(project)
	if err != nil {
		return Core{}, err
	}
	return over(source, clock, world, folder, spaces, extensions...)
}

// invariant: the keychain handed is the vault's; with none, the login keychain of the home the configuration names,
// and only of a home that is a whole path, so no keychain is reached under a home that names none or names it in part.
func keychainOf(given Installed, source Configuration) Keychain {
	if given.Keychain != nil || given.Login == nil {
		return given.Keychain
	}
	file := configuration.LoginKeychain(source.Variable)
	if file == "" {
		return nil
	}
	return given.Login(file)
}

// invariant: every file of the project is read and written through the one door opened on its folder.
func over(source Configuration, clock Clock, world World, folder systemfiles.Files, spaces Spaces, extensions ...extension.Extension) (Core, error) {
	extensions = host.Hold(extensions...)
	fleet := &reached{}
	resolved := map[string]configuration.Values{}
	kept := books.Histories{}
	switches := &application.Switches{Fleet: fleet}
	for _, given := range extensions {
		switches.Names = append(switches.Names, given.Name)
		if given.Opt {
			switches.Opted = append(switches.Opted, given.Name)
		}
	}
	door := sync.OnceValues(func() (systemfiles.Files, error) {
		home, set := source.Variable("HOME")
		if !set || !filepath.IsAbs(home) || filepath.Clean(home) != home {
			return nil, errors.New("the home is no whole path")
		}
		return system.Folder(home)
	})
	theHome := sync.OnceValues(func() (Home, error) {
		files, err := door()
		if err != nil {
			return Home{}, err
		}
		home, _ := source.Variable("HOME")
		return Home{Path: home, Files: files, Account: system.Account()}, nil
	})
	homed := func() (host.Held, error) {
		home, err := theHome()
		if err != nil {
			return nil, err
		}
		return host.Home(home.Path, home.Files), nil
	}
	reachHome := func(context.Context) (Home, error) { return theHome() }
	var home string
	var port func(ctx context.Context, machine extension.Machine) (systemfiles.RootPort, error)
	if spaces.Root != nil {
		port = spaces.Root(fleet.Made)
	}
	open := func(part extension.Extension) host.Open {
		return func(ctx context.Context, name string) (extension.Machine, error) {
			if err := fleet.Find(ctx, name); err != nil {
				return nil, err
			}
			handle := application.Handle{Machine: name, Fleet: fleet, Of: part, Project: folder, Values: resolved[part.Name], Kept: kept, Switches: *switches, Port: port}
			if name == extension.ThisMac {
				handle.Process, handle.Homed = world.PID, homed
				handle.Installs = system.Installs()
			}
			if fleet.given.Released != nil && fleet.given.Released(name) {
				handle.Holds = extension.Released{Labels: slices.Clone(spaces.Released), Tailnet: true}
				handle.Refuses = fleet.given.Refuses
			}
			return host.Scoped(part, handle), nil
		}
	}
	var (
		keys    []extension.Key
		checks  []extension.Check
		scanned []findings.Check
		briefs  []extension.Page
		jobs    []application.Job
	)
	held := map[string]bool{}
	effects := make([]plugin.Effect, 0, len(world.Effects))
	for _, given := range world.Effects {
		if err := given.Sound(); err != nil {
			return Core{}, host.Refused.Of("the effect " + given.Name + ": " + err.Error())
		}
		if held[given.Name] {
			return Core{}, host.Refused.Of("the effect " + given.Name + ": it is listed twice")
		}
		if err := asUser(given.Undo); err != nil {
			return Core{}, host.Refused.Of("the effect " + given.Name + ": " + err.Error())
		}
		held[given.Name] = true
		if given.Set == nil {
			effects = append(effects, given)
			continue
		}
		set := given.Set
		given.Set = func(value string) ([]plugin.Step, error) {
			steps, err := set(value)
			for i := 0; err == nil && i < len(steps); i++ {
				if said := plugin.Said(steps[i]); said != nil {
					err = host.Refused.Of("the effect " + given.Name + ", step " + strconv.Itoa(i+1) + ": " + said.Error())
				}
			}
			if err == nil {
				err = asUser(steps)
			}
			if err != nil {
				return nil, err
			}
			return steps, nil
		}
		effects = append(effects, given)
	}
	keys = append(keys, switches.Key())
	for _, given := range extensions {
		for _, key := range given.Keys {
			if key.Prepare != nil {
				return Core{}, host.Refused.Of("the key " + key.Name + " of " + given.Name + " carries out its own steps, which only a brick of the core does")
			}
			owned := func(plan func(own extension.Machine) ([]extension.Step, error), ctx context.Context, m extension.Machine) ([]extension.Step, error) {
				own, err := open(given)(ctx, m.Name())
				if err != nil {
					return nil, err
				}
				steps, err := plan(own)
				if err == nil {
					err = asUser(steps)
				}
				if err != nil {
					return nil, err
				}
				return steps, nil
			}
			held := extension.Key{Name: key.Name, Phase: key.Phase, Waits: key.Waits, Accepts: key.Accepts, Items: key.Items, Plan: func(ctx context.Context, m extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
				return owned(func(own extension.Machine) ([]extension.Step, error) { return key.Plan(ctx, own, wanted) }, ctx, m)
			}}
			if key.Update != nil {
				held.Update = func(ctx context.Context, m extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
					return owned(func(own extension.Machine) ([]extension.Step, error) { return key.Update(ctx, own, wanted) }, ctx, m)
				}
			}
			if key.Remove != nil {
				held.Remove = func(ctx context.Context, m extension.Machine, items []string) ([]extension.Removal, error) {
					own, err := open(given)(ctx, m.Name())
					if err != nil {
						return nil, err
					}
					removals, err := key.Remove(ctx, own, items)
					if err != nil {
						return nil, err
					}
					for _, removal := range removals {
						if err := asUser(removal.Steps); err != nil {
							return nil, err
						}
					}
					return removals, nil
				}
			}
			keys = append(keys, held)
		}
		for _, check := range given.Checks {
			checks = append(checks, extension.Check{Name: check.Name, Read: func(ctx context.Context, m extension.Machine) ([]extension.Finding, error) {
				own, err := open(given)(ctx, m.Name())
				if err != nil {
					return nil, err
				}
				return check.Read(ctx, own)
			}})
			scanned = append(scanned, findings.Check{Name: check.Name, Read: func(ctx context.Context, name string) ([]findings.Found, error) {
				own, err := open(given)(ctx, name)
				if err != nil {
					return nil, err
				}
				found, err := check.Read(ctx, own)
				if err != nil {
					return nil, err
				}
				read := make([]findings.Found, len(found))
				for i, one := range found {
					read[i] = findings.Found{Says: one.Says, Repair: one.Repair}
				}
				return read, nil
			}})
		}
		for _, shown := range given.Pages {
			if shown.Brief == nil {
				continue
			}
			briefs = append(briefs, extension.Page{ID: shown.ID, Title: shown.Title, Brief: func(ctx context.Context, m extension.Machine) (string, error) {
				own, err := open(given)(ctx, m.Name())
				if err != nil {
					return "", err
				}
				return shown.Brief(ctx, own)
			}})
		}
		for _, job := range given.Jobs {
			jobs = append(jobs, application.Job{Name: given.Name + "." + job.Name, Run: func(ctx context.Context, name string, at time.Time) error {
				own, err := open(given)(ctx, name)
				if err != nil {
					return err
				}
				return job.Run(ctx, own, at)
			}})
		}
	}
	peers := &call.Router{}
	linked := &link.Link{}
	shelf := &opened{}
	needs := findings.Compose(findings.Given{Checks: scanned, Machines: fleet.Names, Peers: peers, Reporters: func() []findings.Reporter { return Reporting(*linked) }, Shelf: func() record.Shelf { return shelf.Shelf }})
	handed := Given{Files: folder, Effects: effects, Keys: keys, Checks: checks, Briefs: briefs, Needs: needs.Of, Open: open, Shelf: shelf, Plugin: world.Plugin, Plugins: world.Plugins, Machinefile: world.Machinefile, Made: fleet.Made}
	var above []extension.Extension
	if spaces.Parts != nil {
		above = spaces.Parts(handed)
	}
	var spaced []application.Job
	for _, given := range above {
		for _, job := range given.Jobs {
			spaced = append(spaced, application.Job{Name: given.Name + "." + job.Name, Run: func(ctx context.Context, name string, at time.Time) error {
				own, err := open(given)(ctx, name)
				if err != nil {
					return err
				}
				return job.Run(ctx, own, at)
			}})
		}
	}
	jobs = append(spaced, jobs...)
	if spaces.Declared != nil {
		switches.Declared = spaces.Declared(handed)
	}
	parts := slices.Concat(host.Hold(above...), extensions)
	if err := host.Validate(parts...); err != nil {
		return Core{}, err
	}
	stores := slices.Concat(stores, world.Stores, spaces.Stores)
	var shelved []record.Store
	for _, part := range parts {
		for _, history := range part.Histories {
			name := part.Name + "." + history.Name
			if slices.ContainsFunc(stores, func(store record.Store) bool { return store.Name == name }) {
				return Core{}, host.Refused.Of("the history " + history.Name + " of " + part.Name + ": the memory already keeps a store " + name)
			}
			shelved = append(shelved, books.Store(name, history.Description))
			stores = append(stores, shelved[len(shelved)-1])
		}
	}
	if err := migrations.Check(stores); err != nil {
		return Core{}, err
	}
	remembered := memory.Compose(memory.Given{Stores: stores, Chain: migrations.Chain()})
	shelf.Shelf = remembered.Shelf
	switches.Book = application.OpenSwitches(remembered.Shelf)
	maps.Copy(kept, books.Open(shelved, remembered.Shelf))
	var families []string
	devices := device.Compose(device.Given{Shelf: remembered.Shelf, Clock: clock, Families: func() []string { return families }})
	secrets := vault.Compose(vault.Given{Shelf: remembered.Shelf, Clock: clock, Machines: fleet.Names, Keychain: keychainOf(world.Install, source), Presence: world.Install.Presence})
	var pages []Page
	for _, part := range parts {
		for _, shown := range part.Pages {
			pages = append(pages, Page{ID: shown.ID, Title: shown.Title, Icon: string(shown.Icon), Order: shown.Order, Pattern: string(shown.Pattern), Call: shown.Answers, Code: shown.Code})
		}
	}
	var sections []configuration.Section
	for _, part := range parts {
		if len(part.Configuration.Keys) > 0 {
			sections = append(sections, host.Section(part))
		}
	}
	sections = append(sections, upgrades)
	sections = append(sections, spaces.Sections...)
	sections = append(sections, world.Faces...)
	file, err := source.File()
	if err != nil {
		return Core{}, configuration.Refused.Because("the file", err)
	}
	read, err := configuration.Resolve(sections, configuration.Source{File: file, Variable: source.Variable})
	if err != nil {
		return Core{}, err
	}
	maps.Copy(resolved, read)
	state, data, socket := configuration.State(source.Variable), configuration.Data(source.Variable), ""
	var told *application.Notices
	if spaces.Fleet != nil {
		valued := map[string]configuration.Values{}
		for _, section := range spaces.Sections {
			valued[section.Name] = resolved[section.Name]
		}
		histories := make([]string, len(shelved))
		for i, store := range shelved {
			histories[i] = store.Name
		}
		carries := Carried(histories)
		chosen := uses.Folder{State: state, Home: func() (string, systemfiles.Files, error) {
			home, err := theHome()
			return home.Path, home.Files, err
		}}
		followed := func(ctx context.Context, from, to string) { _ = chosen.Follow(ctx, from, to) }
		pairedMac := func(ctx context.Context, name string) (bool, error) {
			_, err := devices.Named(ctx, name)
			if err != nil && failure.From(err).Mode.Code == devicecontract.Unknown.Code {
				return false, nil
			}
			return err == nil, err
		}
		tell := func(title, body string) {
			if told != nil {
				told.Tell(contract.Notice{Kind: contract.MacAnswers, Title: title, Body: body})
			}
		}
		fleet.given, err = spaces.Fleet(Reach{Computer: world.Computer, Variable: source.Variable, Pages: pages, Values: valued, Shelf: remembered.Shelf, Now: clock.Now, Data: data, Home: reachHome, Own: devices.Own, Sign: devices.Sign, Guests: world.Guests, Carries: carries, Project: world.Project, Renamed: followed, State: state, Self: world.Self, Paired: pairedMac, Tell: tell, ProvedSSH: world.ProvedSSH})
		if err != nil {
			return Core{}, err
		}
	}
	if state != "" {
		socket = filepath.Join(state, configuration.Socket)
	}
	process := world.Process
	if process == nil {
		process = unheld{}
	}
	log := world.Log
	if log == nil {
		log = unwritten{}
	}
	path, _ := source.Variable("PATH")
	home, _ = source.Variable("HOME")
	editor, _ := source.Variable("EDITOR")
	var attended []string
	for _, name := range atTheTerminal {
		if value, set := source.Variable(name); set {
			attended = append(attended, name+"="+value)
		}
	}
	given := world.Install
	install := application.Install{
		Version: given.Version, Releases: given.Releases, Ask: configuration.Read[Upgrades](resolved[upgrades.Name]).Ask,
		Apps: given.Apps, At: given.At, App: given.App, Program: given.Program, Mac: spaces.Mac, Signatures: given.Signatures, Forget: secrets.Forget, Unled: fleet.given.Unled, Asking: make(chan struct{}, 1),
	}
	if filepath.IsAbs(home) {
		install.His = filepath.Join(home, ".ssh", "config")
	}
	if state != "" {
		install.Home = filepath.Dir(filepath.Dir(state))
		install.Local = func() (systemfiles.Files, error) { return system.Folder(install.Home) }
	}
	if given.Local != nil {
		install.Local = func() (systemfiles.Files, error) { return given.Local, nil }
	}
	engine := application.Engine{
		Extensions: extensions, Sections: sections, Resolved: resolved, Fleet: fleet, Clock: clock, Jobs: jobs,
		PID: world.PID, Since: world.Since, Socket: socket, Process: process, Log: log, Install: install,
	}
	notices := &application.Notices{Every: application.Every, Needs: func(ctx context.Context) ([]needing.Need, error) {
		listed, err := call.Ask(ctx, peers, needing.List, needing.ListInput{})
		return listed.Needs, err
	}}
	told = notices
	calls := slices.Concat(fleet.given.Calls, []call.Handler{
		call.Bind(contract.StatusOf, engine.Status),
		call.Bind(contract.JudgeOf, engine.Judge),
		call.Bind(contract.Extensions, engine.List),
		call.Bind(contract.ExtensionOf, engine.Show),
		call.Bind(contract.ConfigurationOf, engine.Configuration),
		call.Bind(contract.BeatOf, engine.Beat),
		call.BindPlan(contract.QuitOf, engine.Quit, engine.QuitPlan),
		call.BindPlan(contract.RestartOf, engine.Restart, engine.RestartPlan),
		call.Bind(contract.DoctorOf, engine.Doctor),
		call.BindFollow(contract.LogsOf, engine.Logs),
		call.BindPlan(contract.UpgradeOf, engine.Upgrade, engine.UpgradePlan),
		call.BindPlan(contract.UninstallOf, engine.Uninstall, engine.UninstallPlan),
		call.Bind(contract.On, switches.Turn(true)),
		call.Bind(contract.Off, switches.Turn(false)),
		call.BindWatch(contract.NoticesOf, notices.Watch),
		call.Bind(contract.PreferencesOf, preferences(home, door).Show),
	})
	handed.Home, handed.Data = home, data
	if spaces.Calls != nil {
		calls = append(calls, host.Beside(fleet.Holds, spaces.Calls(handed)...)...)
	}
	calls = append(calls, permissions.Compose(spaces.Mac)...)
	var here host.Here
	if spaces.Here != nil {
		here = spaces.Here(shelf)
	}
	var shown []navigation.Page
	for _, part := range parts {
		calls = append(calls, host.Calls(part, open(part), here)...)
		on := switched(*switches, part)
		for _, given := range part.Pages {
			shown = append(shown, navigation.Page{ID: given.ID, Title: given.Title, Icon: string(given.Icon), Order: given.Order, Space: string(part.Space), Read: host.Reads(part, given, open(part)), Every: host.Every(part, given, open(part)), On: on})
		}
		if part.Outline != nil {
			for _, given := range part.Outline.Pages {
				shown = append(shown, navigation.Page{ID: given.ID, Title: given.Title, Icon: string(given.Icon), Order: given.Order, Space: string(part.Space), Outline: true})
			}
		}
	}
	for _, list := range spaces.Lists {
		shown = append(shown, navigation.Page{ID: list.ID, Title: list.Title, Icon: list.Mark, Order: list.Order, Space: string(list.Space), Group: list.Group, Whole: list.whole(peers)})
	}
	calls = append(calls, needs.Calls...)
	calls = append(calls, navigation.Compose(navigation.Given{Pages: shown, Machines: fleet.Names, Needs: needs.Count, Place: fleet.given.Place})...)
	calls = append(calls, remembered.Calls...)
	calls = append(calls, devices.Calls...)
	calls = append(calls, secrets.Calls...)
	if wrong := host.Unanswered(parts, calls); wrong != "" {
		return Core{}, host.Refused.Of(wrong)
	}
	for _, handler := range calls {
		if family := handler.Meta().Brick(); handler.Meta().Far && !slices.Contains(families, family) {
			families = append(families, family)
		}
	}
	peers.List(calls...)
	faced := map[string]configuration.Values{}
	for _, face := range world.Faces {
		faced[face.Name] = resolved[face.Name]
	}
	unheld := []string{contract.DoctorOf.Name, contract.LogsOf.Name, contract.UninstallOf.Name}
	project := world.Project
	if project == "" {
		project = "."
	}
	join := func(build channel.Build, channels []channel.Description, program []call.Handler) link.Link {
		*linked = link.Compose(link.Given{Build: build, Channels: channels, Calls: devices.Door(program), Recognize: devices.Recognize, Named: devices.Named, Own: devices.Own, Sign: devices.Sign, Proves: devices.Proves, Tried: needs.Tried})
		return *linked
	}
	opens := func(ctx context.Context) error {
		var failed error
		if fleet.given.Spell != nil {
			if err := fleet.given.Spell(ctx); err != nil {
				failed = host.Refused.Because("the owner's ssh files, as the engine opens", err)
			}
		}
		for _, part := range parts {
			if part.Opens == nil {
				continue
			}
			mac, err := open(part)(ctx, extension.ThisMac)
			if err != nil {
				continue
			}
			if err := part.Opens(ctx, mac); err != nil && failed == nil {
				failed = host.Refused.Because(part.Name+": as the engine opens", err)
			}
		}
		return failed
	}
	agented := func(ctx context.Context, conn io.ReadWriter) error {
		pinned := fleet.given.Pinned
		if pinned == nil {
			pinned = func(context.Context, string) bool { return false }
		}
		return link.Compose(link.Given{Own: devices.Own, Sign: devices.Sign}).Agent(ctx, conn, pinned)
	}
	ends := func(ctx context.Context) {
		for _, part := range parts {
			if part.Ends != nil {
				part.Ends(ctx)
			}
		}
	}
	return Core{Calls: calls, Peers: peers, Parts: parts, Sections: sections, Socket: socket, State: state, Data: data, Project: project, Path: path, Home: home, Editor: editor, Attended: attended, Prepare: prepared(homed), Faces: faced, Remember: remembered.Open, Recall: remembered.Recall, Recalled: remembered.Recalled, Unheld: unheld, Shelf: remembered.Shelf, Sources: application.OpenSources(remembered.Shelf), Now: clock.Now, Door: devices.Door, Deliver: secrets.Deliver, Link: join, Open: opens, End: ends, Ended: notices.Ended, Agent: agented, Holds: fleet.Holds}, nil
}

// invariant: what another Mac needs is read through its link, from each Mac this one dialed whose channel of needs
// is on, at each reading, and attributed to the name this Mac's book gave it: a Mac whose link closed, or whose
// channel of needs went off, reports nothing from that reading on.
func Reporting(linked link.Link) []findings.Reporter {
	if linked.Peers == nil {
		return nil
	}
	var reporters []findings.Reporter
	for _, peer := range linked.Peers() {
		if !peer.Verdict().On("needs") {
			continue
		}
		reporters = append(reporters, findings.Reporter{Mac: peer.Device.Name, Read: func(ctx context.Context) ([]needing.Need, error) {
			var listed needing.Needs
			if err := linked.Ask(ctx, peer, needing.List.Name, needing.ListInput{}, &listed); err != nil {
				return nil, err
			}
			return listed.Needs, nil
		}})
	}
	return reporters
}

// value: the shelf of the memory as the bricks of the spaces are handed it, before the memory is composed: the
// engine composes the memory from what every part declares, so the shelf is put in it right after.
type opened struct {
	record.Shelf
}

// value: the stores of the memory the engine declares itself, each by the brick that keeps it; the primitives and the
// histories of the parts add theirs.
var stores = []record.Store{application.Store, device.Store, application.Followed, vault.Store, findings.Store, findings.ClearedStore}

// invariant: of the stores the engine declares, those whose keys or documents name a machine are carried by a rename,
// each by the carry of the brick that keeps it: the switches, the clears and the vault's grants, then each history by
// its key. The devices, the sources followed and what each device tried name no machine.
func Carried(histories []string) []record.Carry {
	carries := []record.Carry{application.CarriedSwitches, findings.Carried, vault.Carried}
	for _, history := range histories {
		carries = append(carries, record.Keyed(history))
	}
	return carries
}

// invariant: the folder of the preferences file is made by the home's one owner, closed to others, with every folder
// on its way that is not there, and a folder there already is kept as it is; the file is never made.
func prepared(homed func() (host.Held, error)) func(ctx context.Context) error {
	return func(ctx context.Context) error {
		held, err := homed()
		if err != nil {
			return err
		}
		return held.Private(ctx, filepath.Dir(configuration.Preferences()))
	}
}

// invariant: the preferences file is read through the one door on the home the engine holds, by its name at each
// read, so a file written after the engine opened is read as it is now; with no home there is no file to read.
func preferences(home string, door func() (systemfiles.Files, error)) application.Preferences {
	file := configuration.Preferences()
	if home == "" {
		return application.Preferences{File: "~/" + file}
	}
	return application.Preferences{File: "~/" + file, Names: process.Preferences{Path: file, Home: door}.Names}
}

// invariant: every step an extension or an effect plans runs as the user. A step is an admin step only where the
// manifest of its plugin says `needs: sudo`, and neither an extension nor an effect is handed one, so a step that
// claims root is refused; so is a step that reaches root by itself, which only an admin step may do, through the one
// port of root. Either refuses its whole plan before anything runs.
func asUser(steps []extension.Step) error {
	for _, step := range steps {
		switch run := step.Run(); {
		case step.Root():
			return systemfiles.NotAdmin.Of(step.Does())
		case len(run) > 0 && system.Escalates(run[0]):
			return systemfiles.Escalates.Of(step.Does())
		}
	}
	return nil
}

// invariant: a page is listed on a machine where its part is on; a part of the core or of a space is always on, and a
// switch that cannot be read lists the page, since the tree never fails on what could not be read.
func switched(switches application.Switches, part extension.Extension) func(ctx context.Context, machine string) bool {
	if !slices.Contains(switches.Names, part.Name) {
		return nil
	}
	return func(ctx context.Context, machine string) bool {
		on, err := switches.TurnedOn(ctx, machine, part.Name)
		return on || err != nil
	}
}

// value: the machines as a part of the program meets them: the ones a space gave, or none.
type reached struct {
	given Fleet
}

func (r *reached) Find(ctx context.Context, name string) error {
	if r.given.Find == nil {
		return host.NoMachine.Of(name)
	}
	return r.given.Find(ctx, name)
}

func (r *reached) Names(ctx context.Context) ([]string, error) {
	if r.given.Names == nil {
		return nil, nil
	}
	return r.given.Names(ctx)
}

func (r *reached) Run(ctx context.Context, name string, command []string) (string, int, error) {
	if r.given.Run == nil {
		return "", 0, host.NoMachine.Of(name)
	}
	return r.given.Run(ctx, name, command)
}

func (r *reached) Made(ctx context.Context, name string) (bool, error) {
	if r.given.Made == nil {
		return false, nil
	}
	return r.given.Made(ctx, name)
}

// value: whether the released Spwn still holds the machine of that name, as the space that gave the machines says:
// This Mac, or a machine the fleet finds; a name it does not find is left to the call, which says so in its words.
func (r *reached) Holds(ctx context.Context, name string) bool {
	return r.given.Released != nil && r.given.Released(name) && (name == extension.ThisMac || r.Find(ctx, name) == nil)
}

func (r *reached) Stop(ctx context.Context, name string) (bool, error) {
	if r.given.Stop == nil {
		return false, host.NoMachine.Of(name)
	}
	return r.given.Stop(ctx, name)
}
