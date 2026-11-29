package settings

import (
	"slices"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
)

type Group string

const (
	SetByStation Group = "set"
	// value: the opt-in group of Set by station for a Mac that hosts
	// servers: applied by name only, folded until one of it is applied.
	AlwaysOnMac Group = "always-on-mac"
	// value: read from macOS, never applied.
	Checked Group = "checked"
)

type State string

const (
	StateApplied           State = "applied"
	StateChangedSince      State = "changed-since"
	StateNotApplied        State = "not-applied"
	StateOffThisMac        State = "off-here"
	StateNotForThisMachine State = "not-for-this-machine"
	// value: the row is still being read.
	StateReading State = "reading"
	// value: a read-only row: its verdict is the row's Checked, never a state of applying.
	StateChecked State = "checked"
)

func (State) Enum() []string {
	return []string{string(StateApplied), string(StateChangedSince), string(StateNotApplied), string(StateOffThisMac), string(StateNotForThisMachine), string(StateReading), string(StateChecked)}
}

func (s State) Word() string {
	// value: a setting's state as a client says it, a lowercase fragment;
	// changed since reads before how long ago.
	switch s {
	case StateChangedSince:
		return "changed since"
	case StateNotApplied:
		return "not applied"
	case StateOffThisMac:
		return "off here"
	case StateNotForThisMachine:
		return "not for this machine"
	case StateApplied, StateReading, StateChecked:
	}
	return string(s)
}

type Observation struct {
	// value: what the setting reads now on this machine, as the overview
	// reads it: in place, missing, partly there, unknown.
	State  catalog.State
	Detail string
	// value: a fingerprint of what is there now of station's effect, read
	// from the machine, never from what station would write; empty for a
	// setting whose effect has no content to compare (a login, a
	// procedure's yes or no).
	Digest string
	// value: where it lives: "~/.config/starship.toml".
	Where string
	// value: the unified diff of what station would write against what is
	// there, for a setting that writes files; empty when they are the same.
	Diff string
	// value: a setting that writes no file: its values now, and what station
	// would set.
	Before, After []KeyValue
	// value: an effect station cannot read back once done (the Dock reset).
	Blind bool
	// value: a drift with nothing of the owner's in it: a mode or an owner
	// of what holds station's effect, the effect itself still exactly
	// station's, or station's own earlier effect a write that did not land
	// left, or a fragment in a file of the owner's, whose Undo takes back
	// only what is still station's: off takes it away.
	Loose bool
	// value: a value of the owner's the setting sets otherwise, kept as
	// his: what remains true, in the owner's words; empty when none is.
	Kept string
	// value: the files a write of the setting would replace whole: there,
	// and not what Machines writes.
	Replaces []string `json:"-"`
}

func Theirs(now Observation, applied *Applied) []string {
	// invariant: a file a write would replace is Machines' to replace only
	// when what is there is what Machines recorded it last wrote; any
	// other is the owner's, which no write he did not name replaces.
	if applied != nil && applied.Digest == now.Digest {
		return nil
	}
	return now.Replaces
}

func NotReplaced(files []string, setting string) string {
	// value: the one sentence of a file left to its owner.
	verb := " is"
	if len(files) > 1 {
		verb = " are"
	}
	return strings.Join(files, ", ") + verb + " there and not as Machines wrote it: not replaced; " + replaces(setting)
}

func replaces(setting string) string { return "station settings apply " + setting + " replaces it" }

func IsNotReplaced(why, setting string) bool {
	// value: a row's Why is the sentence of a file left to its owner,
	// whose way on is his apply of the setting by name.
	return strings.HasSuffix(why, replaces(setting))
}

const heldBy = "held by the setting "

func HeldBy(where, other string) string {
	// value: the words of a value kept that another setting's record
	// holds, after where it is when that is named: that setting's, never
	// the owner's.
	if where == "" {
		return heldBy + other
	}
	return where + " " + heldBy + other
}

func IsHeld(why string) bool {
	// value: a row's Why names a value another setting holds, whose way
	// on is to turn one of the two off, not to change a value of his.
	return strings.Contains(why, heldBy)
}

func (o Observation) Present() bool { return o.State == catalog.StateOK }

type Row struct {
	// value: the setting's catalog name, and Package its whole entry as the
	// machine that judged it reads it; a checked row's Package is empty.
	Name    string
	Package catalog.Setting
	Group   Group
	State   State
	// value: a row of the Checked group: its state there, State left empty.
	Checked CheckedState
	// value: ChangedSince and Applied: when station applied it.
	Since time.Time
	Where string
	// value: NotForThisMachine: the reason, "Mac only"; NotApplied: a
	// value of the owner's kept where the setting sets another, what
	// remains true, which no apply changes.
	Why string
	// value: the app it needs that is not installed here.
	Needs string
	// value: a checked setting: what macOS reads ("off", "locks after
	// 10 min"), what this machine should have instead, and where the owner
	// fixes it.
	Value, Expected string
	Fix             finding.Fix
	// value: the removal of an app that carries it takes it back, or says
	// what stays (Owed).
	Taken bool `json:",omitempty"`
	// value: the files Machines' record still holds values in for a setting
	// the catalogue no longer reaches here (gone from it, or not for this
	// machine any more): no apply and no app's removal reaches them, and
	// station settings off takes them back by the record alone.
	Left []string `json:",omitempty"`
	// value: where its package was read: the owner's own, a shared source
	// or the built-in catalog, and the file; a checked setting stands in the
	// built-in one with no file.
	Origin machinefile.Origin
}

// value: what an apply of the values given for a setting would meet on
// the machine, read and never written: Held, the machine holds them
// already; Left, the sentence of a value of the owner's that apply would
// leave as it is, with the owner's way on; neither, it would write them.

type Given struct {
	Held bool
	Left string
}

func JudgeGiven(row Row, g Given) Row {
	// invariant: a row read against the values given is Applied only while
	// the machine holds them: holding others, it is Not applied, and a
	// value of the owner's an apply would leave is its Why, which no apply
	// changes. A row that reads off here, changed since, needing an app or
	// not for this machine keeps its own verdict.
	if g.Held || row.Needs != "" || (row.State != StateApplied && row.State != StateNotApplied) {
		return row
	}
	row.State, row.Since = StateNotApplied, time.Time{}
	if g.Left != "" {
		row.Why = g.Left
	}
	return row
}

const Unlisted = "no longer in the catalogue"

func (r Row) LeftSaid() string {
	// value: the one sentence of a row with Left, wherever it is shown.
	lead := "no longer what its package writes"
	switch {
	case r.State == StateNotForThisMachine:
		lead = "not for this machine any more"
	case r.Package.Name == "":
		lead = Unlisted
	}
	return lead + ": what Machines wrote is still in " + strings.Join(r.Left, ", ") + "; station settings off " + r.Name + " takes it back"
}

func Known(rows []Row, local func(string) (catalog.Setting, bool)) []Row {
	// invariant: a row a far station judged carries its package as that station
	// reads it; one from an older station, whose wire has none, is shown with
	// this station's package of the same name, and one it does not know keeps
	// its name alone.
	out := slices.Clone(rows)
	for i, r := range out {
		if r.Group == Checked || r.Package.Name != "" {
			continue
		}
		if it, ok := local(r.Name); ok {
			out[i].Package = it
		}
	}
	return out
}

func GroupOf(it catalog.Setting) Group {
	if it.Category == catalog.CategoryHeadless {
		return AlwaysOnMac
	}
	return SetByStation
}

const LaptopReason = "Always-on Macs only"

func WhyNotHere(it catalog.Setting, laptop bool) string {
	// value: "not for this machine"'s reason for one setting here: the
	// Always-on Mac group on a laptop says so, any other the kinds it
	// lives on.
	if laptop && GroupOf(it) == AlwaysOnMac {
		return LaptopReason
	}
	return LivesOnReason(it.Kinds)
}

func LivesOnReason(livesOn []catalog.MachineKind) string {
	// value: "not for this machine" with the kinds it lives on, in the
	// owner's words.
	mac := slices.Contains(livesOn, catalog.Mac)
	vm := slices.Contains(livesOn, catalog.Linux) || slices.Contains(livesOn, catalog.MacOS)
	switch {
	case mac && !vm:
		return "Mac only"
	case !mac && vm:
		return "VMs only"
	}
	return "Macs and macOS VMs only"
}

func Owed(state State, now Observation, recorded bool) bool {
	// invariant: what an app's removal takes back of a setting it carries
	// is decided here alone, for its question and for its run: whatever
	// Machines' own record holds of it, whatever the row reads, Off here
	// included; and with no record, a setting that reads applied, changed
	// since, or beside a value of the owner's kept. Off here with no record
	// owes nothing: Machines does not watch what is off.
	return recorded || state == StateApplied || state == StateChangedSince || now.Kept != ""
}

func JudgeSet(it catalog.Setting, lives bool, applied *Applied, now Observation, off bool) Row {
	// invariant: one setting's state on one machine, from its place, the owner's
	// Off here, what station recorded when it applied it and what is there now.
	// Off here wins over everything but the place; a record whose fingerprint no
	// longer matches, or whose effect is gone, is Changed since; one that still
	// matches what is there, which station now writes otherwise, is Not applied,
	// station's own earlier text for apply to write anew; with no record, a
	// setting already exactly as station writes it is Applied, from before
	// station kept records.
	row := Row{Name: it.Name, Package: it, Group: GroupOf(it), Where: now.Where}
	switch {
	case !lives:
		row.State, row.Where, row.Why = StateNotForThisMachine, "", LivesOnReason(it.Kinds)
	case off:
		row.State = StateOffThisMac
	case now.State == catalog.StatePending:
		row.State = StateReading
	case applied != nil && now.Blind:
		row.State, row.Since = StateApplied, applied.At
	case applied != nil && !now.Present() && now.Digest != "" && applied.Digest == now.Digest:
		row.State = StateNotApplied
	case applied != nil && (!now.Present() || applied.Digest != now.Digest):
		row.State, row.Since = StateChangedSince, applied.At
	case applied != nil:
		row.State, row.Since = StateApplied, applied.At
	case now.Present() && now.Diff == "" && !now.Blind:
		row.State = StateApplied
	default:
		row.State = StateNotApplied
	}
	return row
}
