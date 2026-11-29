package calls

import (
	"context"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

const (
	Unknown           fail.Code = "setting.unknown"
	NotForThisMachine fail.Code = "setting.not-for-this-machine"
	NeedsTerminal     fail.Code = "setting.needs-terminal"
	// value: a checked setting named to apply: station reads it, never sets it.
	IsChecked fail.Code = "setting.checked"
	// value: an admin setting named by a run without admin rights: station
	// never calls sudo, the owner runs it so on that Mac's own terminal.
	NeedsAdmin fail.Code = "setting.needs-admin"
)

type Deps struct {
	Settings   Settings
	Appliers   contract.Appliers
	Applied    contract.AppliedStore
	OffThisMac contract.OffHerePrefs
	Now        func() time.Time
	// value: the values a setting asks, from the owner at a terminal; nil
	// where nobody is there to answer.
	Ask Ask
	// value: the script the ~/.zshrc block evaluates.
	Shell Shell
	Kind  machine.Kind
	// value: the facts a checked setting is judged on, and what this machine
	// reports it has (a battery makes it a laptop).
	Facts contract.Inspector
	Caps  machine.Capabilities
	// value: this run has admin rights (it runs under sudo), and the name
	// of the machine it runs on.
	Admin bool
	Mac   string
	// value: the machines of All machines, for the matrix; nil where none
	// is reached from (a VM).
	All AllMachines
	// value: the ports family, which keeps what a setting declares public.
	Public Public
	// value: where each package of the catalog was read, by its name.
	Origin func(name string) machinefile.Origin
}

type Public interface {
	Declare(ctx context.Context, d catalog.Declares, by string) error
	Undeclare(ctx context.Context, d catalog.Declares) error
}

type Shell interface {
	Zsh(ctx context.Context, completion string) (string, error)
}

type Settings interface {
	Packages() []catalog.Setting
	Lives(it catalog.Setting) bool
	// value: the app a setting needs that is not installed here; empty when
	// it needs none or has it.
	Needs(it catalog.Setting) string
	// value: the settings an app carries, which its removal takes back.
	Owed(app string) []catalog.Setting
	// invariant: Admit refuses, before any effect, a setting this run cannot
	// apply (root).
	Admit(name string, interactive bool) error
	// invariant: Apply admits the setting (root), merges its default values
	// with the ones given, and writes it through its Applier; replace is
	// the owner's word for this setting by its name, without which a file
	// of his is left.
	Apply(ctx context.Context, name string, values map[string]string, interactive, replace bool) (settings.Change, error)
}

type Ask interface {
	Values(pkg catalog.Setting) (map[string]string, error)
}

func All(d Deps) []call.Handler {
	return []call.Handler{
		call.BindWatch(List, d), call.Bind(Show, d), call.Bind(Diff, d), call.Bind(Apply, d), call.Bind(Off, d),
		call.Bind(Zsh, d), call.Bind(Matrix, d),
	}
}

func asks(it catalog.Setting) bool { return len(it.Inputs) > 0 || it.Interactive }

// invariant: a setting is named by its catalogue name; one that lives on
// no machine of this kind is refused before any effect.
func find(d Deps, name string, living bool) (catalog.Setting, error) {
	for _, it := range d.Settings.Packages() {
		if it.Name != name {
			continue
		}
		if living && !d.Settings.Lives(it) {
			return it, fail.New(fail.NotForThisMachine, NotForThisMachine, name, map[string]string{"why": settings.WhyNotHere(it, d.Caps.Battery)})
		}
		return it, nil
	}
	return catalog.Setting{}, fail.New(fail.Refused, Unknown, name, nil)
}

// invariant: an admin setting is refused, before any effect, to a run
// without admin rights; the refusal names the Mac, so a run through --on
// says the ssh line to that Mac.
func admitted(d Deps, it catalog.Setting, verb string) error {
	if !it.NeedsRoot || d.Admin {
		return nil
	}
	return fail.New(fail.Refused, NeedsAdmin, it.Name, map[string]string{"mac": d.Mac, "verb": verb})
}

func offThisMac(d Deps) map[string]bool {
	names, _ := d.OffThisMac.Get()
	out := make(map[string]bool, len(names))
	for _, n := range names {
		out[n] = true
	}
	return out
}

func recorders(d Deps) []contract.Recorder {
	var out []contract.Recorder
	for _, a := range d.Appliers {
		if l, ok := a.(contract.Recorder); ok {
			out = append(out, l)
		}
	}
	return out
}

// invariant: what is left is said by this function alone, for the list,
// a plan, a drift, off and an app's removal: the files a record of
// Machines' holds values in that the settings defined here today do not
// account for, by the setting that wrote them, whatever the reason (gone
// from the catalogue, not for this machine, another mode, another file,
// no file at all). A record that cannot be read names none: each setting
// it may hold already says so in its own row (judge).
func leftOf(ctx context.Context, d Deps) map[string][]string {
	var defined []catalog.Setting
	for _, it := range d.Settings.Packages() {
		if d.Settings.Lives(it) {
			defined = append(defined, it)
		}
	}
	out := map[string][]string{}
	for _, l := range recorders(d) {
		held, err := l.Left(ctx, defined)
		if err != nil {
			continue
		}
		for name, files := range held {
			out[name] = append(out[name], files...)
		}
	}
	for name := range out {
		slices.Sort(out[name])
	}
	return out
}

// value: a setting's row with what is left of it, which the removal of
// an app that carries it takes back as it takes back what it applied.
func withLeft(row settings.Row, held map[string][]string) settings.Row {
	row.Left = held[row.Name]
	if len(row.Left) > 0 && row.State != settings.StateNotForThisMachine {
		row.Taken = true
	}
	return row
}

// value: the rows of the settings a record holds and the catalogue has
// no longer, by name.
func unlisted(d Deps, held map[string][]string) []settings.Row {
	known := map[string]bool{}
	for _, it := range d.Settings.Packages() {
		known[it.Name] = true
	}
	var out []settings.Row
	for name, files := range held {
		if !known[name] {
			out = append(out, settings.Row{Name: name, Group: settings.SetByStation, State: settings.StateNotApplied, Why: settings.Unlisted, Left: files, Origin: originOf(d, name)})
		}
	}
	slices.SortFunc(out, func(x, y settings.Row) int { return strings.Compare(x.Name, y.Name) })
	return out
}

func record(ctx context.Context, d Deps, name string) *settings.Applied {
	a, err := d.Applied.Get(ctx, name)
	if err != nil {
		return nil
	}
	return &a
}

// value: one setting judged now: observed through its Applier, beside what
// station recorded and the owner's Off here.
func judge(ctx context.Context, d Deps, it catalog.Setting, off map[string]bool) (settings.Row, settings.Observation) {
	lives := d.Settings.Lives(it)
	var now settings.Observation
	if lives && !off[it.Name] {
		if a, ok := d.Appliers.For(it); ok {
			o, err := a.Observe(ctx, it)
			if err != nil {
				o = settings.Observation{State: catalog.StateBroken, Detail: err.Error()}
			}
			now = o
		}
	}
	row := settings.JudgeSet(it, lives, record(ctx, d, it.Name), now, off[it.Name])
	if !lives {
		row.Why = settings.WhyNotHere(it, d.Caps.Battery)
	}
	row.Origin = originOf(d, it.Name)
	if lives {
		// invariant: a record that cannot be read is taken as holding: the
		// take-back then says it could not be trusted, never nothing.
		holds, err := recorded(ctx, d, it)
		row.Taken = settings.Owed(row.State, now, holds || err != nil)
	}
	if row.State == settings.StateNotApplied {
		row.Needs = d.Settings.Needs(it)
		switch {
		case row.Needs == "":
			row.Why = now.Kept
		case !slices.Contains(it.Needs(), row.Needs):
			row.Why = notHere(row.Needs, it.Name)
		}
		// invariant: a file of the owner's where the setting writes a whole
		// one is left as a value kept is: no apply but his own by name
		// replaces it, and the row says so.
		if theirs := settings.Theirs(now, record(ctx, d, it.Name)); row.Needs == "" && row.Why == "" && len(theirs) > 0 {
			row.Why = settings.NotReplaced(theirs, it.Name)
		}
	}
	return row, now
}

// value: one checked setting judged now: its facts read, each in its
// budget, beside the owner's Off here and what this Mac should have.
func judgeChecked(ctx context.Context, d Deps, it catalog.CheckedSetting, off map[string]bool, expect settings.Expectation) settings.Row {
	lives := d.Settings.Lives(catalog.Setting{Name: it.Name, Kinds: it.Kinds})
	facts := map[catalog.Fact]settings.Fact{}
	if lives && !off[it.Name] && d.Facts != nil {
		for _, f := range it.Facts {
			facts[f] = readFact(ctx, d.Facts, f, it.Budget)
		}
	}
	row := settings.JudgeChecked(it, lives, facts, expect, off[it.Name])
	row.Origin = originOf(d, it.Name)
	return row
}

func readFact(ctx context.Context, i contract.Inspector, f catalog.Fact, budget time.Duration) settings.Fact {
	ctx, cancel := context.WithTimeout(ctx, budget)
	defer cancel()
	got, err := i.Read(ctx, f)
	if err != nil {
		return settings.Fact{State: catalog.StateUnknown, Detail: "no answer in " + strconv.Itoa(int(budget/time.Second)) + " s"}
	}
	return got
}

// invariant: an always-on Mac is one whose Never sleeps is applied, as its
// own row reads it.
func expectation(ctx context.Context, d Deps, off map[string]bool) settings.Expectation {
	alwaysOn := false
	for _, it := range d.Settings.Packages() {
		if it.Effect == catalog.ProcNeverSleeps {
			row, _ := judge(ctx, d, it, off)
			alwaysOn = row.State == settings.StateApplied
		}
	}
	return settings.Expect(d.Caps, alwaysOn, d.Now())
}

func originOf(d Deps, name string) machinefile.Origin {
	if d.Origin == nil {
		return machinefile.Origin{Name: name, Kind: machinefile.Builtin}
	}
	return d.Origin(name)
}
