package extension

import (
	"context"
	"encoding/json"
	"io/fs"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/step"
)

// value: the number every manifest carries. 0 promises nothing; it rises each time the surface of the API changes.
const API = 23

// value: the name of the computer the program runs on, listed first among the machines it runs. No machine can take
// it: a machine's name has no capital and no space.
const ThisMac = "This Mac"

// value: everything one extension adds to the program, as one value: each field is a concept of the core, always in
// this order, and an absent field is an absent contribution.
type Extension struct {
	// invariant: lowercase, and the prefix of every call it binds.
	Name string
	// invariant: one sentence.
	Summary string
	// invariant: the space the extension adds a capability to, one of the three. A brick of the core that gives
	// through this value says none: its folder is its space.
	Space     Space
	Grants    []Grant
	Kinds     []Kind
	Calls     []Call
	Commands  []Command
	Keys      []Key
	Pages     []Page
	Checks    []Check
	Jobs      []Job
	Histories []History
	// value: how the program runs this extension: the section of the configuration it declares, named after it. It
	// is not a setting, which is a state of a machine, nor a key, which is what a machine should be.
	Configuration Section
	// value: what the extension will give, by name, while nothing of it is written. An extension that carries one is
	// an outline: a program lists it, the core keeps its names from every other, and holds nothing else of it.
	Outline *Outline
}

// value: one of the three spaces of the product, which the core holds as `core/machine`, `core/agent` and `core/os`.
type Space string

const (
	// value: the computers Spwn knows, and what each one is made of.
	MachineSpace Space = "machine"
	// value: the agents that work on a machine, with their projects, their skills and their teams.
	AgentSpace Space = "agent"
	// value: what composes primitives, machines and agents.
	OSSpace Space = "os"
)

// value: the names an outline will give, concept by concept, and what it waits for: each thing it will give that no
// concept of the API holds yet, in a few words.
type Outline struct {
	Kinds         []string
	Calls         []string
	Keys          []string
	Pages         []Outlined
	Checks        []string
	Configuration []string
	Awaits        []string
}

// value: a page an outline will give: its id, and the title, the icon and the place the tree lists it under, as a
// written page says them.
type Outlined struct {
	ID    string
	Title string
	Icon  Icon
	Order int
}

// value: what an extension reaches beyond the documents it is handed. What it does not declare is refused.
type Grant string

const (
	// value: run a command on the machine, through the handle; a key needs it, since its steps run there.
	RunOnMachine Grant = "run-on-machine"
	// value: read and write files of the host: in its adapters, and through the home of This Mac.
	HostFiles Grant = "host-files"
)

// value: the machine a handler is called for, and the only way an extension reaches one.
type Machine interface {
	Name() string
	// invariant: a command that ran and failed is an answer, with its exit status; an error is a command that could
	// not run.
	Run(ctx context.Context, command ...string) (Ran, error)
	// invariant: the entries of a kind this extension declares, the project's own before the ones it ships.
	Entries(ctx context.Context, kind string) ([]Entry, error)
	// invariant: the values of the section this extension declares, and of no other.
	Configuration() Values
	// invariant: a document is added last to a history this extension declares, for this machine alone; past what
	// the history keeps, the oldest is forgotten.
	Remember(ctx context.Context, history string, document json.RawMessage) error
	// invariant: the documents of a history this extension declares, for this machine, the oldest first.
	History(ctx context.Context, history string) ([]json.RawMessage, error)
	// invariant: whether this extension is on for this machine, read in one order: the line the file the machine
	// follows writes for it, then the switch its owner turned, then on.
	TurnedOn(ctx context.Context) (bool, error)
	// invariant: the process the engine runs as when it runs on this machine, which a program run here may watch so
	// that it ends with the engine however the engine ends; 0 on a machine the engine does not run on.
	Engine() int
	// invariant: the files of the machine's home, through the one door of the files of a computer, to an extension
	// that declares the grant `host-files`. Only This Mac's home is reached so; every other machine answers an error,
	// and its files are reached by its commands.
	Home(ctx context.Context) (Home, error)
}

// value: the files of a home, each named by a clean path below it, never absolute and never climbing: what is outside
// the home is never reached, and no link is followed on the way.
type Home interface {
	// invariant: whether a folder is there; a link at it or on its way is an error, never a folder, and a file there is
	// none.
	Holds(ctx context.Context, folder string) (bool, error)
	// invariant: a folder is made with every folder on its way that is not there; one there is kept as it is.
	Make(ctx context.Context, folder string) error
	// invariant: the folder goes with everything under it, or nothing goes, and a failure midway leaves nothing at its
	// name; a link under it goes as a name and what it names is never reached, and a folder on another disk or a file
	// of another account under it refuses it before anything goes.
	Erase(ctx context.Context, folder string) error
	// invariant: no file is lost: each is copied, held to the sum of its source, and landed at to where nothing is, in
	// one rename; only then the source goes, a file changed since kept. Until it lands, an interruption included, the
	// source is whole. A link or a file of a second name under from refuses it before anything is copied.
	Move(ctx context.Context, from, to string) error
	// invariant: the bytes of a plain file below the home, read with no program run, and false when nothing has that
	// name; a link on its way, a file of a second name and a file past 64 KiB are errors.
	Read(ctx context.Context, file string) ([]byte, bool, error)
	// invariant: the clean path below the home of a whole path a tool's settings name, so an extension moves to where
	// a tool keeps its files and never names that place itself; the home itself, a path outside it, and one that is
	// not whole and clean are none, and one in a folder another program keeps in the home is an error. Make, Erase and
	// Move refuse that error too, so nothing of another program's folder changes.
	Within(ctx context.Context, path string) (string, bool, error)
}

type Ran struct {
	Output string `json:"output"`
	Exit   int    `json:"exit"`
}

type Entry struct {
	Name     string          `json:"name"`
	Document json.RawMessage `json:"document"`
}

// value: one declared act of the extension, for one machine. The core derives its command, its wire, its skill.
type Call func(Machine) Handler

// value: how the command line offers one call of the extension: what the call acts on, and the marks its options and
// its refusals are derived from. The words of the command are the name of the call; nothing else of it is written.
type Command struct {
	// invariant: the name of a call the extension gives, or of one it owes.
	Call string
	// value: what the call acts on.
	On Target
	// value: the call a bare noun is.
	Bare bool
	// value: a paired Mac may ask it; every other call is answered to this Mac alone.
	Far bool
	// value: it changes something, so its plan can be asked first.
	Plans bool
	// value: it asks yes or no before it runs.
	Confirms bool
	// value: it asks a name typed before it runs.
	Names bool
	// value: it answers for every machine at once, the ones of the paired Macs too.
	Fans bool
	// value: it answers again at each change, and changes nothing.
	Watches bool
	// value: it needs a person at a terminal.
	Terminal bool
	// value: it is declared and not written: the command is known by name, and no call answers it yet.
	Owed bool
	// value: what the call takes, in the order a person types it: the one source the options of the command and the
	// fields of the desktop app are derived from. A machine is never one of them: what the call acts on is `On`.
	Inputs []Input
	// value: the failures the call refuses with, each by its code: the ones a typed action shows as its own.
	// invariant: written for every call, and empty for one that refuses with nothing of its own.
	Refuses []string
	// value: what the call says before it runs.
	// invariant: said exactly when the call is marked `Confirms` or `Names`.
	Question Question
}

// value: what a call that asks says before it runs: its question, what the call does in one sentence, and what is lost
// once it ran. Every face reads it from here: a document of a page says only that its button asks.
type Question struct {
	// invariant: it ends with a question mark.
	Title  string
	Detail string
	Loses  string
}

// value: one thing a call takes: its name, where it is written on the command line, and what it holds. It holds a
// name the list of a noun answers (`Of`), a value of a kind (`Takes`) or one word among a few (`Among`); a switch
// holds nothing.
type Input struct {
	Name  string
	As    Place
	Of    string
	Takes Value
	Among []string
	// value: the call is refused without it.
	Required bool
	// value: it is given as many times as there are things to name.
	Many bool
	// value: a written call is declared with it and does not read it yet.
	Owed bool
	// value: it names what the call acts on, when that is no machine.
	Subject bool
	// value: what it holds when nothing is given, as it would be typed.
	Default string
	// value: the options of the same call it is never given with.
	Without []string
	// value: the document a JSON value is, by the name the extension describes it under.
	Shape string
	// value: what a text is held to, by the name of its grammar: a text says one, and no other value does.
	Grammar Grammar
}

// value: what a text is held to, of a closed list: an input that takes text says which, so a name is refused where
// it is typed and never where it is used.
type Grammar string

const (
	// value: 1 to 63 lowercase letters, digits and dashes, a dash never first: the name a thing is given.
	NameGrammar Grammar = "name"
	// value: a host, or a host and a port.
	AddressGrammar Grammar = "address"
	// value: the words of a command, run as they are given.
	CommandGrammar Grammar = "command"
	// value: what a person writes for a person or an agent to read.
	WordsGrammar Grammar = "words"
	// value: no grammar is written for it yet: it is read as it is given. The list of these only shrinks.
	FreeGrammar Grammar = "free"
)

// value: where an input is written on the command line, one of three.
type Place string

const (
	// value: a word after the verb, in its place.
	AsArgument Place = "argument"
	// value: `--name`, then what it holds.
	AsOption Place = "option"
	// value: `--name` alone: it is there or it is not.
	AsSwitch Place = "switch"
)

// value: the kind of value an input takes, when it is no name and no word of a few.
type Value string

const (
	TakesText     Value = "text"
	TakesNumber   Value = "number"
	TakesSize     Value = "size"
	TakesDuration Value = "duration"
	TakesTime     Value = "time"
	TakesPath     Value = "path"
	TakesURL      Value = "url"
	TakesJSON     Value = "json"
	// value: a value asked for and never shown, given as an option alone.
	TakesSecret Value = "secret"
)

// value: what a call acts on, one of four.
type Target string

const (
	// value: one machine, the one the handler is called for.
	OnMachine Target = "machine"
	// value: this Mac itself, and never one it is paired with.
	OnDevice Target = "device"
	// value: one agent.
	OnAgent Target = "agent"
	// value: one project.
	OnProject Target = "project"
)

// value: a top-level key of a Machinefile. Plan answers what would bring the machine to the wanted document, as
// steps the core orders, shows, and runs once approved: a plan itself changes nothing.
type Key struct {
	Name string
	Plan func(ctx context.Context, machine Machine, wanted json.RawMessage) ([]Step, error)
}

// value: a page of the program, for one machine: the call that answers what it shows, the pattern it is laid out
// in, and who draws its body, one of two. By default it is blocks: a presenter folds the answer into a document, and
// the program draws it. The escape is code: the body is the file `display/<Code>.ts` of the extension, written
// against `@spwn/extension`. The frame around a body, its head, its commands and its sheets are the program's either
// way.
type Page struct {
	// invariant: lowercase, and unique in the program.
	ID    string
	Title string
	// value: what a face draws beside the page in its tree, one of the icons of the closed list the program draws: the
	// program names no extension, so it draws the icon it is given.
	Icon Icon
	// value: the place of the page in the tree of its space, from 1.
	// invariant: no other page of that space says it.
	Order int
	// value: the layout of the page, one of the six the program draws.
	Pattern Pattern
	// invariant: the name of a call of this extension that changes nothing.
	Answers string
	// value: the presenter: what the call answered, in; the document of the page, out. It is pure: it asks nothing,
	// reads no clock, and says nothing the answer did not give.
	// invariant: nil exactly when `Code` is said.
	Blocks func(answer json.RawMessage) (Document, error)
	// value: the name of the file of `display/` that draws the body.
	Code string
	// value: the one line the page says of a machine where it is not open: in the overview and in the menu bar,
	// under its title. A page that says none has no line there.
	Brief func(ctx context.Context, machine Machine) (string, error)
}

// value: a read that answers what is wrong on a machine, each finding with its repair. It changes nothing.
type Check struct {
	Name string
	Read func(ctx context.Context, machine Machine) ([]Finding, error)
}

type Finding struct {
	Says   string `json:"says"`
	Repair string `json:"repair"`
}

// value: what the core does again for a machine, at every beat of its clock. An extension never reads the time: it
// is told it, and answers for what is due.
type Job struct {
	Name string
	Run  func(ctx context.Context, machine Machine, at time.Time) error
}

// value: a history the core keeps for the extension, one per machine: the documents it was told to remember, in
// their order, and never more than it keeps. Its description says in one line what it keeps.
type History struct {
	Name        string
	Description string
	Keeps       int
}

// value: a kind of store entry the extension owns: its name, the entries it ships under `store/<kind>/`, and what
// makes a document one of them.
type Kind struct {
	Name    string
	Shipped fs.FS
	Accepts func(document json.RawMessage) error
}

// value: the calling vocabulary of the core, under the one import an extension has.
type (
	Declaration[In, Out any] = call.Declaration[In, Out]
	Handler                  = call.Handler
	Mode                     = failure.Mode
	Action                   = confirmation.Action
	Section                  = configuration.Section
	Values                   = configuration.Values
	// value: one thing to do on a machine, as a document: the words a person approves, the command the core runs, and
	// the files it may change or why it cannot say them.
	Step = step.Step
)

// value: a step that changes the files named, each a path from the home of the user it runs as, or from the root when
// it opens with `/`; none named is a step that changes no file.
func Writes(does string, run []string, files ...string) Step {
	return step.Writes(does, run, files...)
}

// value: a step whose writes cannot be said, with the reason why, which a plan asks about on its own.
func WritesUnknown(does string, run []string, why string) Step {
	return step.WritesUnknown(does, run, why)
}

const (
	Refused  = failure.Refused
	NotFound = failure.NotFound
	Failed   = failure.Failed
)
