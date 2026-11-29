package machinefile

import (
	"cmp"
	"slices"
	"strconv"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

// value: what one package of a Machinefile is on the machine now, as drift
// says it: there as the Machinefile asks, not there, there behind its
// newest, no longer as station left it (a setting edited by hand, an app
// that no longer answers), there by another way than its method, installed
// by station for a Machinefile that lists it no longer, or not readable now.

type Condition string

const (
	Present    Condition = "present"
	Absent     Condition = "absent"
	Outdated   Condition = "outdated"
	Changed    Condition = "changed"
	NotManaged Condition = "not-managed"
	Extra      Condition = "extra"
	Unknown    Condition = "unknown"
)

func (Condition) Enum() []string {
	return []string{string(Present), string(Absent), string(Outdated), string(Changed), string(NotManaged), string(Extra), string(Unknown)}
}

// value: what apply does with a package: install it, set it, adopt it as
// it is (never reinstalled), keep it (already there), leave it as it is
// (the owner's change, a read that did not answer), leave it an extra (what
// station installed that the Machinefile lists no longer: a plan never
// removes it, and `apply --remove` alone takes it back, as its Removes
// says), or remove it (a run of `apply --remove`, an extra's block).

type Action string

const (
	Install    Action = "install"
	Set        Action = "set"
	Adopt      Action = "adopt"
	Keep       Action = "keep"
	Leave      Action = "leave"
	LeaveExtra Action = "extra"
	Remove     Action = "remove"
)

func (Action) Enum() []string {
	return []string{string(Install), string(Set), string(Adopt), string(Keep), string(Leave), string(LeaveExtra), string(Remove)}
}

// value: what a package reads on the machine, as its family read it: its
// condition, its state, the method that holds it, the version there, the
// words of its read, the manager its method lacks here, when that
// manager is not installed, whether station cannot uninstall it here,
// and for a manager, the owner's packages it holds (what no app of the
// catalog installs) and whether their list did not answer.

type Seen struct {
	Condition    Condition
	State        catalog.State
	Method       string
	Version      string
	Detail       string
	Lacks        string
	Irreversible bool
	Holds        []string
	HoldsUnread  bool
}

func (s Seen) holding() bool { return len(s.Holds) > 0 || s.HoldsUnread }

// value: one line of a plan: the step resolved, what it reads now, and
// what apply does with it.

type Line struct {
	Step   Step
	Seen   Seen
	Action Action
	// value: the version the manager offers that the range asked does not
	// take, in words ("25.1.0 is out"), as the machine's last night of this
	// Machinefile read it; empty where none waits or no night reads it. Only
	// a drift fills it.
	Waiting string
	// value: the files of the owner's its apply writes, each new or there
	// already; none for a line apply does not act on.
	Writes []FileWrite `json:",omitempty"`
	// value: its method runs a script and its package declares no file: what
	// the run writes is not known before it runs.
	Undeclared bool `json:",omitempty"`
}

// value: one install station made for a Machinefile, as its ledger keeps
// it: the package, the method that installed it, the Machinefile that listed
// it, and when.

type Installed struct {
	Package     string    `json:"package"`
	Method      string    `json:"method"`
	Machinefile string    `json:"machinefile"`
	At          time.Time `json:"at"`
}

// value: an install of the ledger the Machinefile lists no longer, as a
// line: its step is the package by the ledger's method, with what its removal asks of the owner and the extras it waits
// on, what it reads now, and its action, an extra's, whatever `apply
// --remove` would do with it (Removes, Fate).

type ExtraLine struct {
	Line
	Installed Installed
	// value: the apps there that still need it (what requires it, what it
	// provides, what it manages), when they keep it: none of them is taken
	// back.
	RequiredBy []string
}

// value: what the plan asks of the owner, grouped by need, with the packages
// that ask it.

type Asked struct {
	Need     catalog.Need
	Packages []string
}

// value: what one file of the chain gives under one accounts key
// (`signins`, `grants`): the programs it is the first to list there, in
// name order; or, Cleared, that the file cleared the key, the programs
// of the files before it dropped.

type AccountLine struct {
	Key      string
	Programs []string `json:",omitempty"`
	By       Origin
	Cleared  bool `json:",omitempty"`
}

// value: a Machinefile against the machine: what it asks of the owner,
// each line in the order apply runs it, what station installed that it
// lists no longer, in the order `apply --remove` takes it back, what is
// skipped, what has to happen once it is applied, each once, and whether
// a line run as root asks no password here, as the machine answered it.

type Plan struct {
	Name string
	// value: the phase the plan carries out: apply's, the default; image,
	// what the VM image bakes; boot, a VM's first start.
	Phase  catalog.Phase
	Lock   Lock
	Source *catalog.LockSource
	Needs  []Asked
	Lines  []Line
	Extra  []ExtraLine
	// value: the blocks of ~/.zshrc the lines' methods write, in the plan's
	// order, then those of a package the plan carries no longer.
	Blocks []Block
	// value: each copy of the machine's `spwn` skill a run of the plan
	// writes at its end, where its bytes differ; none where no run of its
	// phase writes one.
	Skill        []FileWrite `json:",omitempty"`
	Skipped      []Skip
	Restarts     []catalog.AfterApply
	Passwordless bool
	// value: the owner's lines of every phase the Machinefile says.
	Scripts []Script
	// value: the accounts its chain gives, one line per key and file;
	// absent when it gives none and clears none.
	Accounts []AccountLine `json:",omitempty"`
	// value: when this machine last applied the Machinefile; absent when
	// it never did.
	Applied *time.Time `json:",omitempty"`
	// value: the settings Machines' record still holds values of and the
	// catalogue no longer reaches here: no line can name one, so the plan
	// shows each with the sentence its settings row says.
	Left []Leftover `json:",omitempty"`
}

type Leftover struct {
	Package string
	Files   []string `json:",omitempty"`
	Detail  string
}

func (p Plan) WithWaiting(n Nights) Plan {
	// invariant: a night speaks of its own Machinefile only: a line carries
	// the version that waits when the machine's last night of this file left
	// one, as the plan reads its range now.
	if !n.Ran || n.Night.Machinefile != p.Name {
		return p
	}
	waits := map[string]string{}
	for _, w := range n.Night.Reread(p).Waiting {
		waits[w.App] = w.Newest + " is out"
	}
	p.Lines = slices.Clone(p.Lines)
	for i, l := range p.Lines {
		p.Lines[i].Waiting = waits[l.Step.Package]
	}
	return p
}

func (p Plan) PhaseScripts() []Script {
	// value: the owner's lines this plan's phase runs once its packages are
	// carried out, each file's a step in the chain's order: the image's as
	// it is built, the boot's at a first start; apply's phase runs none.
	switch p.Phase {
	case catalog.PhaseImage:
		return ScriptsOf(p.Scripts, RunImage)
	case catalog.PhaseBoot:
		return ScriptsOf(p.Scripts, RunBoot)
	case catalog.PhaseApply:
	}
	return nil
}

func InPhase(s Step, phase catalog.Phase) bool {
	// invariant: a step is of the phase its package says, apply's by default;
	// the image phase also runs every baked step, which a bare apply
	// carries too.
	if phase == catalog.PhaseImage && s.Baked {
		return true
	}
	return s.Phase == cmp.Or(phase, catalog.PhaseApply)
}

func Judge(r Resolved, cat catalog.Catalog, seen map[string]Seen, ledger []Installed, passwordless bool, phase catalog.Phase) Plan {
	// invariant: a package's action follows from what it reads: absent is
	// installed or set, present by its method kept, present by another of
	// its methods or another way adopted and never reinstalled, an app that no longer answers installed again, a
	// setting changed by hand or a read that did not answer left as it is
	// (the owner's to decide); a package of another phase is left to it. An
	// package skipped on this system is still listed, so never extra; only
	// apply's phase has extras, since another phase carries a part.
	phase = cmp.Or(phase, catalog.PhaseApply)
	p := Plan{Name: r.Name, Phase: phase, Lock: r.Lock, Source: r.Source, Skipped: r.Skipped, Passwordless: passwordless, Scripts: r.Scripts, Accounts: r.Accounts}
	listed := map[string]bool{}
	for _, s := range r.Skipped {
		listed[s.Package] = true
	}
	for _, s := range r.Steps {
		listed[s.Package] = true
		l := Line{Step: s, Seen: seen[s.Package]}
		if l.Seen.Condition == "" {
			l.Seen.Condition = Unknown
		}
		l.Action = actionOf(s, l.Seen)
		if !InPhase(s, phase) {
			l.Action = Leave
		}
		p.Lines = append(p.Lines, written(cat, r.System, l))
	}
	var extra []Installed
	for _, in := range ledger {
		if phase == catalog.PhaseApply && in.Machinefile == r.Name && !listed[in.Package] {
			extra = append(extra, in)
		}
	}
	p.Extra = extras(r.System, cat, seen, extra)
	p.Needs = p.Interactive(false)
	for _, l := range p.Lines {
		if !l.Acts() {
			continue
		}
		for _, r := range l.Step.Restarts {
			if !slices.Contains(p.Restarts, r) {
				p.Restarts = append(p.Restarts, r)
			}
		}
	}
	return p
}

// invariant: only what the ledger says station installed for this
// Machinefile is extra, and of it only what reads present or outdated by
// the method that installed it is removed, whoever put it back there: an
// extra already gone is removed from the ledger alone, one held by another
// method is the owner's and left, one station cannot uninstall here is
// left and never asks anything, a manager that holds packages of the
// owner's, or whose packages do not read, is left with them, and one
// whose manager is missing here is left for a later run to judge. The extras run in reverse dependency
// order: what another extra leans on (what it requires, its provider, its
// manager) is taken back after it.
func extras(sys catalog.System, cat catalog.Catalog, seen map[string]Seen, extra []Installed) []ExtraLine {
	out := make([]ExtraLine, 0, len(extra))
	for _, in := range extra {
		step := Step{Package: in.Package, Kind: catalog.KindApp, Method: in.Method, Phase: catalog.PhaseApply, Chapter: chapterOf(catalog.KindApp)}
		s := ExtraLine{Installed: in, Line: Line{Step: step, Seen: seen[in.Package], Action: LeaveExtra}}
		if s.Seen.Condition == "" {
			s.Seen.Condition = Unknown
		}
		if it, ok := cat.Package(in.Package); ok {
			s.Step.Needs = removalNeeds(it.Package, in.Method, sys)
			for _, l := range cat.Links(it.Package, in.Method, sys) {
				s.Step.Waits = append(s.Step.Waits, l.Packages...)
			}
		}
		out = append(out, s)
	}
	return reversed(required(sys, cat, seen, out))
}

// invariant: an extra another app there still needs (it leans on it by
// any link the resolution follows: it requires it, its method is provided
// by it, or its method's manager is it) is kept while that app is not
// taken back with it, whoever installed that app; an app whose read did
// not answer may be there, so it keeps what it needs too, and an extra
// station cannot uninstall here, or a manager that holds the owner's
// packages, stays, so it keeps what it needs as well. What needs an extra
// that stays there by station's method is said, those two included, so
// its record is kept.
func required(sys catalog.System, cat catalog.Catalog, seen map[string]Seen, extra []ExtraLine) []ExtraLine {
	taken := map[string]bool{}
	for _, s := range extra {
		taken[s.Step.Package] = s.Takes()
	}
	held := map[string]bool{}
	for kept := true; kept; {
		kept = false
		for _, s := range extra {
			if taken[s.Step.Package] && len(needing(sys, cat, seen, taken, s.Step.Package)) > 0 {
				taken[s.Step.Package], held[s.Step.Package], kept = false, true, true
			}
		}
	}
	for i := range extra {
		if s := &extra[i]; held[s.Step.Package] || s.Fate() == KeptIrreversible || s.Fate() == KeptHolding {
			s.RequiredBy = needing(sys, cat, seen, taken, s.Step.Package)
		}
	}
	return extra
}

// invariant: an app leans by its method as the inventory reads it, the
// one apps chose here, even for an app present another way; an app with
// no row of the inventory does not live on this machine, so holds
// nothing, and a setting's requirement holds no app.
func needing(sys catalog.System, cat catalog.Catalog, seen map[string]Seen, taken map[string]bool, pkg string) []string {
	var out []string
	for _, it := range cat.Packages {
		name := it.Package.Name
		if name == pkg || taken[name] || it.Package.Kind == catalog.KindSetting || !there(seen[name]) {
			continue
		}
		if slices.ContainsFunc(cat.Links(it.Package, seen[name].Method, sys), func(l catalog.Link) bool { return l.Names(pkg) }) {
			out = append(out, name)
		}
	}
	return out
}

func there(s Seen) bool {
	switch s.Condition {
	case Present, Outdated, NotManaged, Changed, Unknown:
		return true
	case Absent, Extra:
	}
	return false
}

// value: what removing a package by a method asks of the owner: the package's
// needs and the method's own (a cask's sudo); an extra already gone asks
// nothing, and Plan.Interactive judges that.
func removalNeeds(it catalog.Package, method string, sys catalog.System) []catalog.Need {
	needs := slices.Clone(it.Needs)
	for _, m := range it.Methods {
		if m.Method() == method && m.Matches(sys) {
			return append(needs, m.Needs...)
		}
	}
	return needs
}

// invariant: a stable order: the first extra (by name) that no remaining
// extra waits on runs next; a loop, which the catalog's own refusal of a
// cycle rules out, keeps the rest in name order.
func reversed(extra []ExtraLine) []ExtraLine {
	var out []ExtraLine
	left := slices.Clone(extra)
	for len(left) > 0 {
		next := slices.IndexFunc(left, func(s ExtraLine) bool {
			return !slices.ContainsFunc(left, func(o ExtraLine) bool { return slices.Contains(o.Step.Waits, s.Step.Package) })
		})
		if next < 0 {
			return append(out, left...)
		}
		out = append(out, left[next])
		left = slices.Delete(left, next, next+1)
	}
	return out
}

func (p Plan) asked(lines []Line) []Asked {
	var out []Asked
	for _, need := range catalog.NeedSudo.Enum() {
		if !p.Asks(catalog.Need(need)) {
			continue
		}
		var pkgs []string
		for _, l := range lines {
			if slices.Contains(l.Step.Needs, catalog.Need(need)) && !slices.Contains(pkgs, l.Step.Package) {
				pkgs = append(pkgs, l.Step.Package)
			}
		}
		if len(pkgs) > 0 {
			out = append(out, Asked{Need: catalog.Need(need), Packages: pkgs})
		}
	}
	return out
}

func actionOf(s Step, seen Seen) Action {
	switch seen.Condition {
	case Absent:
		if seen.State == catalog.StateAbsent || seen.State == "" {
			if s.Kind == catalog.KindSetting {
				return Set
			}
			return Install
		}
		return Leave
	case Changed:
		if s.Kind != catalog.KindSetting && seen.State == catalog.StateBroken {
			return Install
		}
		return Leave
	case NotManaged:
		return Adopt
	case Present, Outdated:
		if s.Kind != catalog.KindSetting && seen.Method != "" && seen.Method != s.Method {
			return Adopt
		}
		return Keep
	case Extra, Unknown:
	}
	return Leave
}

func (l Line) Method() string {
	// value: the method the line is carried by, as the plan and the run
	// show it: the one its step chose, or, for an app adopted from another
	// of its methods, the one that holds it.
	if l.Action == Adopt && (l.Seen.Condition == Present || l.Seen.Condition == Outdated) {
		return l.Seen.Method
	}
	return l.Step.Method
}

func (l Line) Adopted() bool {
	// value: whether the app is there outside its method, which the plan
	// states and apply leaves as it is: no work, and no difference.
	return l.Action == Adopt && l.Seen.Condition == NotManaged
}

func (l Line) Acts() bool {
	// value: whether apply changes the machine for the line: an install or a
	// setting set.
	return l.Action == Install || l.Action == Set
}

func (s ExtraLine) Removes() bool {
	// invariant: `apply --remove` takes back an extra that reads there by
	// the method that installed it, that station can uninstall here, that
	// holds none of the owner's packages and that no app there needs, and
	// lets go of the record of one already gone whose manager is here;
	// any other is left.
	if len(s.RequiredBy) > 0 {
		return false
	}
	switch s.Seen.Condition {
	case Present, Outdated:
		return s.Seen.Method == s.Installed.Method && !s.Seen.Irreversible && !s.Seen.holding()
	case Absent:
		return s.Seen.Lacks == ""
	case Changed, NotManaged, Extra, Unknown:
	}
	return false
}

func (s ExtraLine) Removal() Action {
	// value: what `apply --remove` does with the extra, as its run says it:
	// remove it, or leave it.
	if s.Removes() {
		return Remove
	}
	return Leave
}

func (s ExtraLine) Takes() bool {
	// value: whether `apply --remove` uninstalls the extra: it reads there
	// by the method that installed it; one already gone only leaves the
	// ledger.
	return s.Removes() && s.Seen.Condition != Absent
}

// value: what `apply --remove` does with an extra: takes it back, lets
// go of its record as already gone, or keeps it there, because an app
// there still needs it, station cannot uninstall it here, it is a manager
// that holds packages of the owner's (or whose packages do not read), its
// manager is missing here, it is there by another way than its method, or
// its read did not answer. A block of ~/.zshrc station wrote for an extra
// has a fate too: its app's, or kept and the owner's once it was edited by
// hand since station wrote it.

type Fate string

const (
	Taken              Fate = "taken"
	Gone               Fate = "gone"
	KeptRequired       Fate = "kept-required"
	KeptIrreversible   Fate = "kept-irreversible"
	KeptHolding        Fate = "kept-holding"
	KeptManagerMissing Fate = "kept-manager-missing"
	KeptAnotherWay     Fate = "kept-another-way"
	KeptUnread         Fate = "kept-unread"
	KeptEdited         Fate = "kept-edited"
)

func (s ExtraLine) Fate() Fate {
	// invariant: what needs an extra is said before why else it stays.
	switch {
	case len(s.RequiredBy) > 0:
		return KeptRequired
	case s.Takes():
		return Taken
	case s.Removes():
		return Gone
	case s.Seen.Lacks != "":
		return KeptManagerMissing
	}
	switch s.Seen.Condition {
	case Present, Outdated:
		switch {
		case s.Seen.Method != s.Installed.Method:
		case s.Seen.Irreversible:
			return KeptIrreversible
		case s.Seen.holding():
			return KeptHolding
		}
		return KeptAnotherWay
	case NotManaged:
		return KeptAnotherWay
	case Absent, Changed, Extra, Unknown:
	}
	return KeptUnread
}

// value: the words of an extra kept and let go of, the same in the plan
// and in the run: station cannot uninstall it here, or it is there by
// another way since; it is the owner's from then on.
const (
	CannotUninstall = "Machines cannot uninstall it: kept, and yours: remove it by hand if you want"
	AnotherWay      = "present another way since Machines installed it: kept, and yours"
)

const (
	// value: the words of a package an unattended apply left since its
	// run would ask the owner something (WaitsForYou).
	AsksInTerminal = "asks a question: finish it in a terminal"
)

func (s ExtraLine) Holding() string {
	// value: the words of a manager kept for what it holds, the same in the
	// plan and in the run.
	switch n := len(s.Seen.Holds); n {
	case 0:
		return "what it holds does not read"
	case 1:
		return "holds 1 package of yours"
	default:
		return "holds " + strconv.Itoa(n) + " packages of yours"
	}
}

func (s ExtraLine) Forgets() bool {
	// value: whether `apply --remove` changes anything for the extra: it
	// takes it back, or lets go of its record (already gone, or kept as the
	// owner's).
	return s.Fate().Forgets()
}

func (f Fate) Forgets() bool {
	// value: whether `apply --remove` takes back or lets go of what has
	// this fate, rather than keeping its record for the next run.
	switch f {
	case Taken, Gone, KeptIrreversible, KeptAnotherWay, KeptEdited:
		return true
	case KeptRequired, KeptHolding, KeptManagerMissing, KeptUnread:
	}
	return false
}

func (p Plan) Of(a Action) []Line {
	// value: the lines of an action, in the order apply runs them.
	var out []Line
	for _, l := range p.Lines {
		if l.Action == a {
			out = append(out, l)
		}
	}
	return out
}

func (p Plan) Calm() bool {
	// value: the plan holds nothing for apply to do: no install, no setting
	// set, no extra `apply --remove` would take back or let go of, no
	// block to write or let go of, none of the owner's lines to run.
	return len(p.PhaseScripts()) == 0 && !slices.ContainsFunc(p.Lines, Line.Acts) && !slices.ContainsFunc(p.Extra, ExtraLine.Forgets) && !p.WritesBlocks() && !slices.ContainsFunc(p.Blocks, Block.Forgets)
}

func (p Plan) Interactive(remove bool) []Asked {
	// value: the needs a run off a terminal cannot answer, each that asks
	// the owner something here (a password, a license, a sign-in, a
	// question): those of each install and setting set, and with --remove
	// those of each extra it uninstalls.
	var lines []Line
	for _, l := range p.Lines {
		if l.Acts() {
			lines = append(lines, l)
		}
	}
	for _, s := range p.Extra {
		if remove && s.Takes() {
			lines = append(lines, s.Line)
		}
	}
	return p.asked(lines)
}

func (p Plan) Asks(n catalog.Need) bool {
	// value: whether a need asks the owner something here: every need
	// does, but sudo where the machine answered that it asks no password.
	return n != catalog.NeedSudo || !p.Passwordless
}

// value: why a line of a run ended as it did, when its words are the
// surface's: the run was interrupted at it, or stopped before it (the
// rest of an interrupted run, a step whose requirement failed).

type Reason string

const (
	Interrupted Reason = "interrupted"
	NotRun      Reason = "not-run"
	// value: an upgrade keeps an app at the one version its Machinefile
	// asks, by a method that holds no range around it.
	Pinned Reason = "pinned"
	// value: an upgrade leaves an app that updates itself to its updater.
	SelfUpdating Reason = "updates-itself"
	// value: an unattended run (the engine's upgrade at night, a create's
	// apply) leaves a package whose run asks the owner something for the
	// owner's own run.
	WaitsForYou Reason = "waits-for-you"
	// value: an unattended upgrade leaves the hypervisor while machines of
	// this Mac run on it, for the owner's own update.
	WaitsForMachines Reason = "waits-for-machines"
)

// value: one line of a run: what it was, how it ended, the version and
// the method that hold it now, its words (a failure's, the log that keeps
// its program's own), and whether this run installed or updated it.

type Done struct {
	Line      Line
	State     catalog.State
	Method    string
	Version   string
	Detail    string
	Log       string
	Reason    Reason
	Installed bool
	Updated   bool
	// value: the newest version the app's manager offers, read by an
	// upgrade within its range ("" where unread).
	Newest string
	// value: the machines of this Mac that ran on the app when the night
	// left it (WaitsForMachines).
	Running int `json:",omitempty"`
}

func (s Step) Kept() bool {
	// value: whether an upgrade leaves the app where it is: one that updates
	// itself, or one version asked of a method that holds no range around
	// it (apt, a release).
	return s.UpdatesSelf || (s.Version.Exact() && s.Spec.Holds() < catalog.HoldAny)
}

func (s Step) Within() string {
	// value: the range an upgrade hands the update, for a method that holds
	// any range; empty for one that updates as its manager does.
	if s.Spec.Holds() != catalog.HoldAny {
		return ""
	}
	if s.Version.Any() {
		return "latest"
	}
	return s.Version.Spec()
}

// value: a newer version past the range a Machinefile asks, which waits
// for the owner's gesture: the app, the version offered, the range as the
// file writes it, the same range moved to hold it, and the file.

type Waiting struct {
	App    string `json:"app"`
	Newest string `json:"newest"`
	Range  string `json:"range"`
	Moved  string `json:"moved"`
	File   string `json:"file,omitempty"`
}

func (v Waiting) Words() string {
	// value: a version waiting, in the words the owner acts on: `25.1.0
	// available: change '24' to '25' in <file>`.
	words := v.Newest + " available: change '" + v.Range + "' to '" + v.Moved + "'"
	if v.File != "" {
		words += " in " + v.File
	}
	return words
}

func WaitingOf(done []Done) []Waiting {
	// invariant: a version waits when the manager offers one past the
	// range asked: a major past `24`, a minor past `24.11`; latest has none.
	var out []Waiting
	for _, d := range done {
		r := d.Line.Step.Version
		if d.Newest == "" || !r.Past(d.Newest) {
			continue
		}
		out = append(out, Waiting{App: d.Line.Step.Package, Newest: d.Newest, Range: r.String(), Moved: r.Moved(d.Newest), File: d.Line.Step.Origin.File})
	}
	return out
}

// value: a Machinefile applied: its plan, each line as it ended in the
// order it ran, each extra removed or left, the Machinefile bound when the
// run bound one, and whether it was interrupted (a package may have finished
// just before).

type Applied struct {
	Plan    Plan
	Done    []Done
	Removed []Done
	// value: each file's lines of the phase as they ended, in the order
	// they ran.
	Ran []Ran
	// value: what each block of ~/.zshrc the plan carries came to.
	Blocks      []BlockDone
	Bound       string
	Interrupted bool
	// value: why the machine's `spwn` skill was not written at the run's
	// end, in its error's words; empty, and absent on the wire, when it
	// was or none is kept. An engine that predates the skill never says
	// it, so a create asks its apply only of a guest that lists
	// SkillAbility.
	SkillFailed string `json:",omitempty"`
	// value: the `spwn` folder of each copy left unwritten because its
	// owner made it a link, no failure; absent on the wire when none was.
	SkillLeft []string `json:",omitempty"`
}

// value: the ability the hello of a binary that writes the `spwn` skill
// lists for machinefile.apply, asked by an apply whose caller reads
// SkillFailed (ApplyIn.SaysSkill).

const SkillAbility = "machinefile.apply.spwn-skill"

// value: one file's lines of a phase once their turn came: how they
// ended, ok, or broken with their exit and the last line they said, or
// broken unrun since the phase's bound was spent before their turn,
// Detail naming the file whose lines spent it; or absent, not run since a
// file's lines before them failed, Detail naming that file.

type Ran struct {
	Script Script
	State  catalog.State
	Detail string
}

func (p Plan) Upgrades() []Line {
	// invariant: an upgrade reaches every app the Machinefile lists that
	// reads there by one of its methods, the managers first and then the
	// rest, each in the plan's order, so a manager is fresh before what it
	// installs is updated; an app of another phase is its phase's, and a
	// copy no method holds is the owner's. It reaches too an app the lock
	// holds that is not there, whose method is there to install it: the
	// way out of a locked version that can no longer install.
	var managers, rest []Line
	for _, l := range p.Lines {
		if l.Step.Kind == catalog.KindSetting || l.Step.Phase != catalog.PhaseApply {
			continue
		}
		if !p.reaches(l) {
			continue
		}
		if l.Step.Kind == catalog.KindManager {
			managers = append(managers, l)
		} else {
			rest = append(rest, l)
		}
	}
	return append(managers, rest...)
}

func (p Plan) reaches(l Line) bool {
	if l.Seen.Method != "" && (l.Seen.Condition == Present || l.Seen.Condition == Outdated) {
		return true
	}
	if l.Seen.Condition != Absent || l.Action != Install || l.Step.Lock == "" {
		return false
	}
	return !slices.ContainsFunc(l.Step.Waits, func(w string) bool {
		return slices.ContainsFunc(p.Lines, func(o Line) bool { return o.Step.Package == w && o.Acts() })
	})
}

func (p Plan) UpgradeNeeds() []Asked {
	// value: what an upgrade asks of the owner: the needs of each app it
	// updates, a version the Machinefile pins being kept as it is. An app
	// updated asks only what its method asks; the package's needs are its
	// install's, asked when the upgrade installs an app that is not there.
	var lines []Line
	for _, l := range p.Upgrades() {
		if l.Step.Kept() && l.Seen.Condition != Absent {
			continue
		}
		if l.Seen.Condition != Absent {
			l.Step.Needs = l.Step.Spec.Needs
		}
		lines = append(lines, l)
	}
	return p.asked(lines)
}

// value: an upgrade run: its plan, each app as it ended in the order it
// ran, the lock before and after, whether it was interrupted, and why the
// shared source was not pulled, when it was not (the run went on from
// its clone as it stood), and whether the machine is bound to none.

type Upgraded struct {
	Plan        Plan
	Done        []Done
	Ran         []Ran
	Lock        LockDiff
	Waiting     []Waiting
	Interrupted bool
	Unpulled    string
	// value: the machine is bound to no Machinefile, so no night upgrades it.
	Unbound bool
	// value: as Applied's: why the `spwn` skill was not written; absent
	// on the wire when it was.
	SkillFailed string `json:",omitempty"`
	// value: as Applied's: each `spwn` folder left as a link.
	SkillLeft []string `json:",omitempty"`
}
