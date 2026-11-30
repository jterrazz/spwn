package application

import (
	"context"
	"encoding/json"
	"slices"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/application/gateway"
	"spwn.sh/core/engine/findings/internal/domain"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
)

// value: what one check found on a machine: what it says, and the repair.
type Found struct {
	Says   string
	Repair string
}

// value: a check a part of the program gave, read on a machine by its name.
type Check struct {
	Name string
	Read func(ctx context.Context, machine string) ([]Found, error)
}

// value: another Mac, as the link gives it: its name, and the needs it reports, as it wrote them.
type Reporter struct {
	Mac  string
	Read func(ctx context.Context) ([]contract.Need, error)
}

type Findings struct {
	// invariant: every check the program was given is read on every machine that is there, in the order it was given;
	// none is known here by name.
	Checks []Check
	// value: the names of the machines that are there; nil when no space gave any.
	Machines func(ctx context.Context) ([]string, error)
	// value: the other Macs that report what they need, in the order the link lists them, read again at each listing:
	// a Mac whose link closed, or whose channel of needs is off, reports nothing from then on.
	Reporters func() []Reporter
	// value: the ids the owner cleared at this Mac.
	Cleared *Cleared
	// value: this Mac, whose permissions raise a need; none for a program that reads none.
	Mac gateway.Mac
	// value: the shelf of the memory, read at each use since the engine opens it once the parts are composed, which
	// keeps what each device tried; and the book that names each device. None for a program that keeps none.
	Shelf func() record.Shelf
	Book  gateway.Book
}

func (f Findings) machines(ctx context.Context) ([]string, error) {
	if f.Machines == nil {
		return nil, nil
	}
	return f.Machines(ctx)
}

func (f Findings) of(ctx context.Context, machine string) []contract.Need {
	var needs []contract.Need
	for _, check := range f.Checks {
		found, err := check.Read(ctx, machine)
		if err != nil {
			needs = append(needs, domain.Unread(machine, check.Name, err))
			continue
		}
		for _, one := range found {
			needs = append(needs, domain.Found(machine, check.Name, one.Says, one.Repair))
		}
	}
	if machine == extension.ThisMac {
		needs = append(needs, f.given(ctx)...)
		needs = append(needs, f.intruded(ctx)...)
	}
	return needs
}

// invariant: a permission raises a need only from what it was read to be: one the work needs that this Mac refused is
// `bad`, one it needs that macOS never asked is `warn`, each fixed by asking it here; one that is given, one the work
// can do without, and one that could not be read raise none, since nothing was read that this Mac must do. A list
// that cannot be read at all is a need, never a silence.
func (f Findings) given(ctx context.Context) []contract.Need {
	if f.Mac == nil {
		return nil
	}
	permissions, err := f.Mac.Permissions(ctx)
	if err != nil {
		return []contract.Need{domain.Unread(extension.ThisMac, "permissions", err)}
	}
	var needs []contract.Need
	for _, permission := range permissions {
		if !permission.Required {
			continue
		}
		fix := &contract.Fix{Call: "permissions.ask", Arguments: map[string]string{"permission": permission.Name}}
		repair := "give it in System Settings, " + permission.Place + ", or press Ask"
		switch permission.State {
		case "missing":
			need := domain.Found(extension.ThisMac, "permissions", permission.Name+" is refused to Spwn, which needs it: "+permission.Reason, repair)
			need.Tone, need.Fix = domain.Bad, fix
			needs = append(needs, need)
		case "not-asked":
			need := domain.Found(extension.ThisMac, "permissions", permission.Name+" was never asked of this Mac, and Spwn needs it: "+permission.Reason, repair)
			need.Fix = fix
			needs = append(needs, need)
		}
	}
	return needs
}

func names(reporters []Reporter) []string {
	names := make([]string, len(reporters))
	for i, reporter := range reporters {
		names[i] = reporter.Mac
	}
	return names
}

// invariant: a Mac that asks over the link is answered this Mac's own needs alone, never what another Mac reported
// here: no Mac relays a third Mac's needs, and two Macs that list each other's needs ask each other once. Every other
// Mac this one knows, dialed or only paired in its book, is outside a reporter's scope; a book that cannot be read is
// a need of this Mac, never a silence.
func (f Findings) reported(ctx context.Context) []contract.Need {
	var needs []contract.Need
	if _, far := devices.AdmittedFor(ctx); far || f.Reporters == nil {
		return nil
	}
	reporters := f.Reporters()
	var paired []string
	if f.Book != nil && len(reporters) > 0 {
		listed, err := f.Book.Devices(ctx)
		if err != nil {
			needs = append(needs, domain.Unread(extension.ThisMac, "devices", err))
		}
		for _, device := range listed {
			paired = append(paired, device.Name)
		}
	}
	for _, reporter := range reporters {
		said, err := reporter.Read(ctx)
		if err != nil {
			needs = append(needs, domain.Unasked(reporter.Mac, err))
			continue
		}
		var others []string
		for _, other := range slices.Concat(names(reporters), paired) {
			if other != reporter.Mac && !slices.Contains(others, other) {
				others = append(others, other)
			}
		}
		dropped := 0
		for _, one := range said {
			need, kept := domain.Reported(reporter.Mac, others, one)
			if !kept {
				dropped++
				continue
			}
			needs = append(needs, need)
		}
		if dropped > 0 {
			needs = append(needs, domain.Dropped(reporter.Mac, dropped))
		}
	}
	return needs
}

// invariant: a need cleared at this Mac leaves the list and every count, and is listed again, marked, only when every
// need is asked for. A machine `--on` names is one of this Mac, This Mac among them, or `<mac>/<machine>` of a Mac that
// reports here; any other is refused before a check is read, and the list holds that machine's needs alone.
func (f Findings) List(ctx context.Context, in contract.ListInput) (contract.Needs, error) {
	machines, err := f.machines(ctx)
	if err != nil {
		return contract.Needs{}, contract.Unread.Because("the machines", err)
	}
	mac, machine := domain.Address(in.Machine)
	there := machine == extension.ThisMac || slices.Contains(machines, machine)
	if mac != extension.ThisMac {
		there = slices.Contains(names(f.reporters()), mac)
	}
	if in.Machine != "" && !there {
		return contract.Needs{}, contract.NoMachine.Of(in.Machine)
	}
	needs := []contract.Need{}
	for _, machine := range machines {
		needs = append(needs, f.of(ctx, machine)...)
	}
	needs = f.Cleared.mark(ctx, append(needs, f.reported(ctx)...))
	if in.Machine != "" {
		needs, machines = domain.On(needs, mac, machine), []string{machine}
	}
	counted := f.Cleared.left(ctx, needs)
	if in.All == "" {
		needs = counted
	}
	return contract.Needs{Needs: domain.Ranked(needs), Counts: domain.Counted(machines, counted)}, nil
}

func (f Findings) reporters() []Reporter {
	if f.Reporters == nil {
		return nil
	}
	return f.Reporters()
}

func (f Findings) Show(ctx context.Context, in contract.NeedInput) (contract.Need, error) {
	listed, err := f.List(ctx, contract.ListInput{Machine: in.Machine, All: "true"})
	if err != nil {
		return contract.Need{}, err
	}
	for _, need := range listed.Needs {
		if need.ID == in.ID {
			return need, nil
		}
	}
	return contract.Need{}, contract.NoNeed.Of(in.ID)
}

// invariant: a need is fixed only through the closed list, by the call this Mac's own read gave it; one another Mac
// reported, and one fixed by hand, are refused before anything runs.
func (f Findings) runnable(ctx context.Context, in contract.NeedInput) (contract.Need, error) {
	need, err := f.Show(ctx, in)
	if err != nil {
		return contract.Need{}, err
	}
	return need, domain.Runnable(need)
}

func (f Findings) Plan(ctx context.Context, in contract.NeedInput) (call.Plan, error) {
	need, err := f.runnable(call.Reading(ctx), in)
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"ask this Mac for " + need.Fix.Arguments["permission"] + ": open the place of System Settings where it is given"}, Writes: []string{}}, nil
}

func (f Findings) Fix(ctx context.Context, in contract.NeedInput) (contract.Fixed, error) {
	need, err := f.runnable(ctx, in)
	if err != nil {
		return contract.Fixed{}, err
	}
	says, err := f.Mac.Ask(ctx, need.Fix.Arguments["permission"])
	if err != nil {
		return contract.Fixed{}, err
	}
	return contract.Fixed{Need: need.ID, Call: need.Fix.Call, Says: says}, nil
}

// invariant: a need is cleared only at this Mac, by its id, and stays cleared while it says the same thing: a need
// that changes has another id, and is listed again. A clear changes nothing on the machine or the Mac it is about.
func (f Findings) Clear(ctx context.Context, in contract.ClearInput) (contract.Cleared, error) {
	need, err := f.Show(ctx, contract.NeedInput{ID: in.ID})
	if err != nil {
		return contract.Cleared{}, err
	}
	if err := f.Cleared.add(ctx, need); err != nil {
		return contract.Cleared{}, err
	}
	return contract.Cleared{Need: need.ID}, nil
}

func (f Findings) ClearPlan(ctx context.Context, in contract.ClearInput) (call.Plan, error) {
	need, err := f.Show(call.Reading(ctx), contract.NeedInput{ID: in.ID})
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"clear " + need.ID + " from the list of this Mac, until it says something else: " + need.Says}, Writes: []string{}}, nil
}

// value: how many needs one machine has, for the tree that shows it beside the machine: the ones not cleared.
func (f Findings) Count(ctx context.Context, machine string) int {
	return len(f.Cleared.left(ctx, f.of(ctx, machine)))
}

// value: the needs of one machine, ranked, for the overview of that machine: the ones this Mac read of it and the
// owner did not clear.
func (f Findings) Of(ctx context.Context, machine string) []contract.Need {
	return domain.Ranked(f.Cleared.left(ctx, f.of(ctx, machine)))
}

// value: the store of the clears, one row per need the owner cleared at this Mac, under its id. Only the owner can
// clear one again, so a reset never reaches it.
var ClearedStore = record.Declare("findings.cleared", record.Kept, contract.ClearanceDocument)

// value: the ids the owner cleared at this Mac, kept in the memory, so a clear outlives the engine.
type Cleared struct {
	Book record.Book[contract.Clearance]
}

func OpenCleared(shelf record.Shelf) *Cleared {
	return &Cleared{Book: record.Open(ClearedStore, contract.ClearanceDocument, shelf)}
}

func (c *Cleared) add(ctx context.Context, need contract.Need) error {
	document, err := cleared(contract.Clearance{Says: need.Says, From: need.From, Machine: need.Machine, Check: need.Check})
	if err != nil {
		return err
	}
	return c.Book.Put(ctx, need.ID, document)
}

func cleared(clearance contract.Clearance) ([]byte, error) {
	return json.Marshal(struct {
		Kind string `json:"kind"`
		contract.Clearance
	}{contract.ClearanceDocument.Kind, clearance})
}

// invariant: a machine of this Mac renamed takes every clear of a need this Mac read of it, each under the id the
// same need has under the new name, so a need cleared stays cleared, and a machine that takes the old name later
// finds none of them cleared. A clear another Mac's need, or one kept before a clear named its machine, is left.
func Carried(from, to string) record.Move {
	return record.Move{Store: ClearedStore.Name, Row: func(key string, document []byte) (string, []byte, bool, error) {
		var clearance contract.Clearance
		if json.Unmarshal(document, &clearance) != nil || clearance.From != extension.ThisMac || clearance.Machine != from {
			return key, document, false, nil
		}
		clearance.Machine = to
		need := domain.Identified(contract.Need{From: clearance.From, Machine: to, Check: clearance.Check, Says: clearance.Says})
		next, err := cleared(clearance)
		return need.ID, next, true, err
	}}
}

// invariant: a clear that cannot be read hides nothing: a store that cannot be listed, and a row that no longer fits,
// clear no need, so every need stays listed.
func (c *Cleared) ids(ctx context.Context) []string {
	if c == nil {
		return nil
	}
	entries, _, err := c.Book.List(ctx)
	if err != nil {
		return nil
	}
	ids := make([]string, len(entries))
	for i, entry := range entries {
		ids[i] = entry.Key
	}
	return ids
}

func (c *Cleared) mark(ctx context.Context, needs []contract.Need) []contract.Need {
	ids := c.ids(ctx)
	for i := range needs {
		needs[i].Cleared = slices.Contains(ids, needs[i].ID)
	}
	return needs
}

func (c *Cleared) left(ctx context.Context, needs []contract.Need) []contract.Need {
	ids := c.ids(ctx)
	return slices.DeleteFunc(slices.Clone(needs), func(need contract.Need) bool { return slices.Contains(ids, need.ID) })
}
