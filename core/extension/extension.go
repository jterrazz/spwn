package extension

import (
	"context"
	"encoding/json"
	"io/fs"
	"slices"
	"strings"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/step"
)

// value: the number every manifest carries. 0 promises nothing; it rises each time the surface of the API changes.
const API = 31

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
	Space Space
	// value: the extension is off for a machine until its owner turns it on there: the default of its switch. One
	// not marked is on wherever nothing turned it off.
	Opt    bool
	Grants []Grant
	// value: the plans of admin steps the extension needs root for, each by its name, under the grant `run-as-root`,
	// as the manifest of a plugin says `needs: sudo`: what it declares is the whole of what may ever run as root for it.
	Admin []AdminPlan
	// value: the folders of the home of the machine's user the extension reads and removes plain files of, each a
	// clean path below the home, under the grant `home-files`: through the one door of files, and in no other folder.
	Home      []string
	Kinds     []Kind
	Calls     []Call
	Commands  []Command
	Keys      []Key
	Pages     []Page
	Checks    []Check
	Jobs      []Job
	Histories []History
	// value: what the extension sets right on the Mac the engine runs on as the engine opens, before it takes a call:
	// what an engine killed with no word left set.
	Opens func(ctx context.Context, machine Machine) error
	// value: what the extension lets go as the engine ends: the engine runs it, and waits for it, before it exits.
	Ends func(ctx context.Context)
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
	// value: ask the engine, through the handle, to run as root a plan the extension declares in `Admin`: the engine
	// runs it through the one port of root, which asks the owner once for every step of the plan.
	RunAsRoot Grant = "run-as-root"
	// value: read and remove plain files of the folders of the home the extension names in `Home`, and say whether a
	// program is installed at a path, through the handle and the one door of files of the machine.
	HomeFiles Grant = "home-files"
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
	// follows writes for it, then the switch its owner turned, then its default: on, or off for an extension marked
	// `Opt`.
	TurnedOn(ctx context.Context) (bool, error)
	// invariant: the switch of this extension for this machine is turned, one record of the engine's memory, and
	// nothing the extension holds is reached. When the file the machine follows names the extension under
	// `extensions:`, the file wins: nothing is written, and the file's name is answered, for the extension to refuse
	// in its own words.
	Turn(ctx context.Context, on bool) (file string, err error)
	// invariant: the process the engine runs as when it runs on this machine, which a program run here may watch so
	// that it ends with the engine however the engine ends; 0 on a machine the engine does not run on.
	Engine() int
	// invariant: whether the machine is a virtual machine a Mac runs, which sleeps and wakes with that Mac: every
	// machine of the fleet but `This Mac`, the computer the engine runs on.
	Guest() bool
	// invariant: what the released Spwn still holds on this machine, handed by the adapter that reads its machines:
	// on This Mac and on every machine the released Spwn runs, until Spwn Next replaces it there; nothing on a machine
	// Spwn Next made. A part acts on none of it.
	Released() Released
	// invariant: the files of the machine's home, through the one door of the files of a computer, to an extension
	// that declares the grant `host-files`. Only This Mac's home is reached so; every other machine answers an error,
	// and its files are reached by its commands.
	Home(ctx context.Context) (Home, error)
	// invariant: the plan of that name the extension declares in `Admin`, its steps and the steps that take them back
	// all named before any runs: the engine asks the one port of root once for them all. A refusal is an error, and
	// nothing ran as root.
	Root(ctx context.Context, plan string) (Rooted, error)
	// invariant: the plain file name, right under a folder of the home this extension names in `Home`, read through
	// the one door of files: no link is followed on its way, a file of a second name is refused, and a file not there
	// is an error. A machine whose files the engine holds no door to refuses.
	Read(ctx context.Context, folder, name string) ([]byte, error)
	// invariant: the plain file name, right under a folder of the home this extension names in `Home`, removed through
	// the one door of files, as it was read just before: no link is followed on its way, nothing but a plain file of
	// one name is removed, and a file not there is an error, never a removal.
	Remove(ctx context.Context, folder, name string) error
	// invariant: whether a program is at an absolute path of the machine, its links followed, read through the one
	// door and never run. A machine whose files the engine holds no door to refuses.
	Installed(ctx context.Context, path string) (bool, error)
}

// value: what the released Spwn still holds on a machine before Spwn Next replaces it there. A machine it does not
// hold says nothing of it.
type Released struct {
	// value: the openings of the labels of the jobs it owns there, its engine's among them.
	Labels []string
	// value: whether the table of Tailscale the machine serves from is the released Spwn's to write: This Mac's, which
	// it shares with Spwn Next, and the one of each machine it runs. No part writes it.
	Tailnet bool
}

// invariant: a job is the released Spwn's when its label opens with one of the openings it owns, whatever the case of
// either, so a label typed in capitals names the same job.
func (r Released) Owns(label string) bool {
	return slices.ContainsFunc(r.Labels, func(opening string) bool {
		return strings.HasPrefix(strings.ToLower(label), strings.ToLower(opening))
	})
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

// value: a plan of admin steps an extension declares, as the manifest of a plugin says `needs: sudo`: the steps that
// set what it needs, and the steps that take them back. The extension never holds nor runs one of them: it names the
// plan through its handle, and the engine alone runs its steps, through the one port of root. Each step claims root
// and runs a program by its bare name, never one that reaches root by itself.
type AdminPlan struct {
	// invariant: lowercase words joined by `-`, once in the extension.
	Name string
	// invariant: one step at least, run in order once the plan is authorized.
	Does []Step
	// value: the steps that take back what `Does` set, run as the plan ends once its steps ran; none takes nothing back.
	Undo []Step
}

// value: a plan the engine was authorized to run as root, which it holds for the extension until its end.
type Rooted interface {
	// invariant: the engine runs the plan's steps as root, in order, once: a step that could not run, or answered a
	// status other than 0, stops the plan and is an error.
	Run(ctx context.Context) error
	// invariant: once the steps were run, whatever they answered, the engine runs the steps that take them back, then
	// gives the authorization back; once ended, nothing runs as root by it, and ending it again does nothing.
	End(ctx context.Context) error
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
	// invariant: the name of a call the extension gives, or of one it owes, always `<extension>.<verb>`: an extension
	// commands its own noun alone, and the core refuses any other when it is composed.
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
	// value: it asks a name typed before it runs: the one its declaration names, or the machine's, typed as `--on`
	// gives it, for a call whose declaration names none.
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
	// value: the part of a machine's life the key is planned in; empty is PhaseApply.
	Phase Phase
	// value: the keys whose steps this key's steps wait on, by name: the core plans them first, and a step of one of
	// them that fails stops this key's steps too. A key the file does not hold is waited on for nothing.
	Waits []string
	Plan  func(ctx context.Context, machine Machine, wanted json.RawMessage) ([]Step, error)
	// value: what takes back, once asked, the items Spwn installed under the key that the wanted document no longer
	// lists. The core hands it only the items of the document the Machinefile's record keeps for the key, the one whose
	// steps last all ran, less those the wanted document lists, and runs only the removals it answers for those items:
	// what another program installed is never in the record, so it is never taken back. Nil for a key that takes nothing
	// back.
	Remove func(ctx context.Context, machine Machine, items []string) ([]Removal, error)
	// value: the items a document of the key lists, by name: what bounds a removal. Set with Remove.
	Items func(document json.RawMessage) ([]string, error)
	// value: whether a document is one the key reads, said with no machine in mind; nil reads every document.
	Accepts func(wanted json.RawMessage) error
	// value: the steps that move each item the wanted document lists as far as the document allows, the newest its
	// range takes and nothing past it, as `machinefile update` asks; the core shows, confirms and runs them as it runs
	// a plan's, and never writes the file. Nil for a key with nothing that moves.
	Update func(ctx context.Context, machine Machine, wanted json.RawMessage) ([]Step, error)
	// value: a key whose owner carries out its own steps, through the path its own calls take: a record written
	// before a manager runs, a block written through the door of a home. The core asks it, in place of Plan and Remove,
	// for one plan: the wanted document, nil when the file no longer holds the key, and the items to take back, the ones
	// the record lists and the wanted document no longer does. Only a brick of the core gives one: the engine refuses an
	// extension's key that does. Nil for a key whose steps the core runs one by one.
	Prepare func(ctx context.Context, machine Machine, wanted json.RawMessage, gone []string) (Prepared, error)
}

// value: the steps that take back one item a key installed, named as its documents list it.
type Removal struct {
	Item  string
	Steps []Step
}

// value: one plan of a key that carries out its own steps: the steps the core shows, digests and asks the rights
// for, the removals of the items it was handed, and the act that carries them out once that plan was approved.
type Prepared struct {
	Steps   []Step
	Removes []Removal
	// invariant: it carries out the steps it was prepared with and no other, in their order, the removals after, and
	// runs an admin step only through root, which the core hands it holding the one authorization of the whole plan. It
	// answers each step that ran, in order; an error stops it, and what ran before is answered with it.
	Carry func(ctx context.Context, root AsRoot) ([]Carried, error)
}

// value: the one way a key that carries out its own steps runs an admin step: through the authorization the core holds
// for the plan, which names that step; a step it did not name, or that is no admin step, is refused.
type AsRoot func(ctx context.Context, admin Step) (Ran, error)

// value: one step a key carried out: the words it was shown with, and what it answered.
type Carried struct {
	Does   string
	Output string
}

// value: the part of a machine's life a key of its Machinefile is planned in, one of three.
type Phase string

const (
	// value: what an image bakes, before any machine is born from it.
	PhaseImage Phase = "image"
	// value: what a machine's first start does.
	PhaseBoot Phase = "boot"
	// value: the rest, on a machine that runs.
	PhaseApply Phase = "apply"
)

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
	// value: the calls the buttons of the page make, by name: the acts a face lets through for the program.
	// invariant: an extension's page declares calls of this extension alone; a part of the core's may declare a call the
	// program answers of another brick of the core, never an extension's. A document of the page whose button makes a call it did not
	// declare is refused before it reaches a face.
	Acts []string
	// value: the presenter: what the call answered, in; the document of the page, out. It is pure: it asks nothing,
	// reads no clock, and says nothing the answer did not give.
	// invariant: nil exactly when `Code` is said.
	Blocks func(answer json.RawMessage) (Document, error)
	// value: the presenter of the page read over every machine at once: the `Scoped` of what the call answered on each
	// machine of the scope, in; the document of the page, out, pure as `Blocks` is. The program fans the read out, and
	// the page is listed in its space once, beside the machines. Nil for a page read one machine at a time.
	// invariant: said only beside `Blocks`.
	Every func(scoped json.RawMessage) (Document, error)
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
