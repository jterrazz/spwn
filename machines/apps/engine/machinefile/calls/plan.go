package calls

import (
	"cmp"
	"context"
	"errors"
	"maps"
	"slices"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/accounts"
	accountscalls "github.com/jterrazz/studio-station/apps/engine/accounts/calls"
	"github.com/jterrazz/studio-station/apps/engine/apps"
	appscalls "github.com/jterrazz/studio-station/apps/engine/apps/calls"
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/ports"
	portscalls "github.com/jterrazz/studio-station/apps/engine/ports/calls"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingscalls "github.com/jterrazz/studio-station/apps/engine/settings/calls"
)

type PlanIn struct {
	// value: the Machinefile, by its name or its path; empty, the one this
	// machine is bound to, else the one named after it.
	Machinefile string
	// value: the phase read: empty, apply's; image, what the VM image
	// bakes; boot, a VM's first start.
	Phase catalog.Phase
}

var Plan = call.Call[Deps, PlanIn, machinefile.Plan]{
	// value: what apply would do here: what it asks of the owner, then
	// each package to install, set, adopt or leave, what is extra, and what
	// has to happen once it is applied. It changes nothing.
	Name: "machinefile.plan", Document: 3, Where: call.AtTarget, Applies: machine.Anywhere,
	Errors: []fail.Code{NotFound, BadPhase},
	Run: func(ctx context.Context, d Deps, in PlanIn, _ call.Progress) (machinefile.Plan, error) {
		if bad := badPhase(in.Phase, false); bad != nil {
			return machinefile.Plan{}, bad
		}
		p, err := judged(ctx, d, d.reading(), in.Machinefile, in.Phase)
		return p.Answered(), err
	},
}

type DriftIn struct {
	// value: the machine read, a Mac or a VM, by its name; empty, This Mac.
	Machine string
	// value: the Machinefile, by its name or its path; empty, the one the
	// machine is bound to, else the one named after it.
	Machinefile string
}

var Drift = call.Call[Deps, DriftIn, machinefile.Drift]{
	// value: the plan read as conditions (each package present, absent,
	// outdated, changed, not managed, extra or unknown), then counted by
	// chapter, a VM's ports and accounts included, with what apply would do
	// and the verdict. It never acts.
	Name: "machinefile.drift", Document: 4, Where: call.InProcess, Applies: machine.Anywhere,
	Errors: []fail.Code{NotFound},
	Run: func(ctx context.Context, d Deps, in DriftIn, _ call.Progress) (answer machinefile.Drift, err error) {
		defer func() { answer = answer.Answered() }()
		// invariant: the machine is the input's, never a target, since a
		// call with a target runs inside it, where its Mac's shares do not
		// read: its packages are judged on it, and a VM's ports and
		// accounts are read from its Mac. A drift asked inside a VM reads
		// its packages alone, and its verdict says so; so does a VM whose
		// Mac answered its plan but not its shares. A VM is reached through
		// its Mac: one whose Mac does not answer is refused as that silence.
		// invariant: the input's machine is an address, read as `--on`
		// reads one: every call it makes goes out by that address, through
		// the Router's one resolution, so `<vm>.<computer>` is that
		// computer's VM and a bare name this computer's own first. Its
		// shares are read from the Mac that resolution names, never from
		// another Mac's VM of the same name.
		name := cmp.Or(in.Machine, d.Name)
		at, err := machine.ParseAddress(name)
		if err != nil {
			return machinefile.Drift{}, err
		}
		p, err := plannedOn(ctx, d, at, in.Machinefile)
		if err != nil {
			return machinefile.Drift{}, err
		}
		mac, vm := "", false
		if name != d.Name && d.MacOf != nil {
			mac, vm = d.MacOf(ctx, at)
		}
		if !vm {
			drift := machinefile.DriftOf(p, nil)
			drift.Machine = name
			var seen machinefile.Nights
			drift.Upgrades, seen = nights(ctx, d, at, p.Name)
			drift.Plan = drift.Plan.WithWaiting(seen)
			if d.Kind != machine.Computer {
				drift = drift.AccessUnread()
			}
			return drift, nil
		}
		access, err := accessOf(ctx, d, at.Name, mac, p.Name)
		drift := machinefile.DriftOf(p, access)
		if err != nil {
			drift = drift.AccessUnread()
		}
		drift.Machine = name
		drift.Upgrades = machinefile.UpgradesOf(name, p.Name, false, machinefile.Nights{})
		return drift, nil
	},
}

// invariant: a Mac's nights are read where they run: This Mac's from its
// own ledger, another Mac's through its engine; a Mac whose nights do not
// read says so, never guessed bound or not. Asked inside a VM, the
// machine is no Mac.
func nights(ctx context.Context, d Deps, at machine.Ref, file string) (machinefile.Upgrades, machinefile.Nights) {
	name, own := at.Address(), at == machine.Ref{Name: d.Name}
	if own && d.Kind != machine.Computer {
		return machinefile.UpgradesOf(name, file, false, machinefile.Nights{}), machinefile.Nights{}
	}
	var n Nightly
	var err error
	if own {
		n, err = LastNight.Run(ctx, d, NightlyIn{}, nil)
	} else {
		n, err = call.Invoke(ctx, d.Far, at, LastNight, NightlyIn{}, nil)
	}
	if err != nil {
		return machinefile.Upgrades{File: file, Sentence: "Whether " + name + " upgrades by itself does not read now."}, machinefile.Nights{}
	}
	seen := machinefile.Nights{Bound: n.Bound, Night: n.Night, Ran: n.Ran}
	return machinefile.UpgradesOf(name, file, true, seen), seen
}

func plannedOn(ctx context.Context, d Deps, at machine.Ref, file string) (machinefile.Plan, error) {
	if at == (machine.Ref{Name: d.Name}) {
		return judged(ctx, d, d.reading(), file, "")
	}
	return call.Invoke(ctx, d.Far, at, Plan, PlanIn{Machinefile: file}, nil)
}

var errUnanswered = errors.New("its Mac did not answer its ports")

// invariant: a VM's shares are its Mac's: its ports read through every
// Mac with no target and kept for it, a listing that came with an error
// kept when it holds Macs; they are unread unless the listing holds its
// Mac answering, its engine running (This Mac's entry for a VM of This
// Mac, else the Mac its name names, in any case). Its accounts are asked
// of its Mac, the first reading carrying them; what its file gives it is
// read from This Mac's sources, as the Mac's rights read it. A port it
// listens on inside its rights and does not share is absent. A server's
// ports and accounts are what it runs, never its file's: they are not
// read, so not counted.
func answering(h ports.MacPorts, mac string, thisMac bool) bool {
	return itsMac(h, mac, thisMac) && (h.ThisMac || h.Reachable) && h.Engine.Running
}

func itsMac(h ports.MacPorts, mac string, thisMac bool) bool {
	// value: whether a listing's entry is the VM's own Mac: another Mac's
	// VM of the same name shares nothing for it.
	return (h.ThisMac && thisMac) || (!h.ThisMac && !thisMac && strings.EqualFold(h.Name, mac))
}

func accessOf(ctx context.Context, d Deps, vm, mac, file string) (*machinefile.Access, error) {
	lib, err := library(ctx, d)
	if err != nil {
		return nil, err
	}
	asked, err := machinefile.GivenOf(lib, file, vm)
	if err != nil {
		return nil, err
	}
	if asked.Server {
		return nil, nil
	}
	listing, err := call.Invoke(ctx, d.Far, machine.Ref{}, portscalls.List, portscalls.ListIn{Of: vm}, nil)
	if err != nil && len(listing.AllMachines.Macs) == 0 {
		return nil, err
	}
	if !slices.ContainsFunc(listing.AllMachines.Macs, func(h ports.MacPorts) bool { return answering(h, mac, mac == d.Name) }) {
		return nil, errUnanswered
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	updates, err := call.Follow(ctx, d.Far, machine.Ref{Name: mac}, accountscalls.Programs, accountscalls.ProgramsIn{Machine: vm}, nil)
	if err != nil {
		return nil, err
	}
	first, ok := <-updates
	if !ok {
		return nil, ctx.Err()
	}
	if first.Err != nil {
		return nil, first.Err
	}
	rights := ports.RightsOf(asked.Ports, asked.Server)
	access := &machinefile.Access{}
	held := map[int]bool{}
	for _, h := range listing.AllMachines.Macs {
		for _, s := range h.Shared {
			if s.VM != vm || !itsMac(h, mac, mac == d.Name) {
				continue
			}
			port := machinefile.PortHeld{Port: s.GuestPort, Seen: s.To}
			if rights.Allows(s.GuestPort) {
				port.Asked = rights.AudienceOf(s.GuestPort)
			}
			held[s.GuestPort] = true
			access.Ports = append(access.Ports, port)
		}
	}
	for _, h := range listing.AllMachines.Macs {
		for _, l := range h.Ports {
			if l.Machine.Name != vm || !itsMac(h, mac, mac == d.Name) || held[l.Port] || !rights.Allows(l.Port) {
				continue
			}
			held[l.Port] = true
			access.Ports = append(access.Ports, machinefile.PortHeld{Port: l.Port, Asked: rights.AudienceOf(l.Port)})
		}
	}
	signedIn, granted := map[accounts.Program]bool{}, map[accounts.Program]bool{}
	for _, p := range first.Value.Programs {
		if p.State == accounts.ProgramSignedIn {
			signedIn[p.Program] = true
			granted[p.Program] = p.How == accounts.HowGranted
		}
	}
	for _, name := range slices.Concat(asked.SignIns, asked.Grants) {
		program := accounts.Program(name)
		access.Accounts = append(access.Accounts, machinefile.AccountHeld{Account: name, Seen: signedIn[program], Asked: true})
		delete(granted, program)
	}
	for _, program := range slices.Sorted(maps.Keys(granted)) {
		if granted[program] {
			access.Accounts = append(access.Accounts, machinefile.AccountHeld{Account: string(program), Seen: true})
		}
	}
	return access, nil
}

// value: the plan of a Machinefile against this machine, as `this` says
// it (Deps.reading for a plan read, Deps.Machine for one carried out),
// with when the machine last applied it.
func judged(ctx context.Context, d Deps, this machinefile.Machine, asked string, phase catalog.Phase) (machinefile.Plan, error) {
	p, err := judgedOnce(ctx, d, this, asked, phase)
	if err != nil {
		return machinefile.Plan{}, err
	}
	at, ok, err := d.Ledger.LastApply(ctx, p.Name)
	if err != nil {
		return machinefile.Plan{}, err
	}
	if ok {
		p.Applied = &at
	}
	return p, nil
}

// invariant: whether a line run as root asks a password is the machine's
// answer, read once and only for a plan a sudo need is in; a read that
// cannot tell asks it, so a run off a terminal is refused as before.
func judgedOnce(ctx context.Context, d Deps, this machinefile.Machine, asked string, phase catalog.Phase) (machinefile.Plan, error) {
	r, cat, err := resolveIn(ctx, d, this, asked)
	if err != nil {
		return machinefile.Plan{}, err
	}
	seen, left, err := observe(ctx, d, appscalls.ListIn{}, settingValues(r.Steps))
	if err != nil {
		return machinefile.Plan{}, err
	}
	ledger, err := d.Ledger.List(ctx)
	if err != nil {
		return machinefile.Plan{}, err
	}
	p := machinefile.Judge(r, cat, seen, ledger, false, phase)
	if p, err = withBlocks(ctx, d, p, cat); err != nil {
		return machinefile.Plan{}, Worded(err)
	}
	p.Left = left
	p = d.withFiles(ctx, p)
	// invariant: whether the machine asks a password is read when a run of
	// this plan, an apply or an upgrade, would ask one.
	sudo := func(a machinefile.Asked) bool { return a.Need == catalog.NeedSudo }
	if !slices.ContainsFunc(p.Interactive(true), sudo) && !slices.ContainsFunc(p.UpgradeNeeds(), sudo) {
		return p, nil
	}
	if asked, err := d.Password.Asked(ctx); err == nil && !asked {
		p = machinefile.Judge(r, cat, seen, ledger, true, phase)
		if p, err = withBlocks(ctx, d, p, cat); err != nil {
			return machinefile.Plan{}, Worded(err)
		}
		p.Left = left
		p = d.withFiles(ctx, p)
	}
	return p, nil
}

// invariant: whether a file a line writes is there is this machine's own
// answer, read where the plan is judged, so a plan asked `--on` a VM reads
// the VM's files; with no reader, each stays unread.
// invariant: the plan names the machine's `spwn` skill too, each copy the
// run writes at its end, wherever a run of its phase writes one: it is
// there once a run wrote it. A plan no line of which acts names no copy
// already there: its run has nothing new to say in it.
func (d Deps) withFiles(ctx context.Context, p machinefile.Plan) machinefile.Plan {
	if d.Skill != nil && p.Phase != catalog.PhaseImage {
		state := machinefile.FileNew
		if _, ok, err := d.Skill.Read(ctx); err != nil {
			state = machinefile.FileUnread
		} else if ok {
			state = machinefile.FileExists
		}
		p.Skill = nil
		acts := slices.ContainsFunc(p.Lines, machinefile.Line.Acts)
		for _, at := range catalog.SpwnSkillFiles {
			if !acts && state == machinefile.FileExists {
				break
			}
			p.Skill = append(p.Skill, machinefile.FileWrite{FileWrite: catalog.FileWrite{Path: at, Level: catalog.LevelKept, Part: catalog.PartWhole}, State: state})
		}
	}
	if d.There == nil {
		return p
	}
	return p.Files(d.There)
}

// invariant: what each package reads is its family's own read, the one
// `station apps` and `station settings` print: apps' inventory and
// settings' judge, through this machine's calls.
func observe(ctx context.Context, d Deps, in appscalls.ListIn, given map[string]map[string]string) (map[string]machinefile.Seen, []machinefile.Leftover, error) {
	self := machine.Ref{}
	reports, err := call.Read(ctx, d.Calls, self, appscalls.List, in, nil)
	if err != nil {
		return nil, nil, err
	}
	rows, err := call.Read(ctx, d.Calls, self, settingscalls.List, settingscalls.ListIn{Values: given}, nil)
	if err != nil {
		return nil, nil, err
	}
	seen := map[string]machinefile.Seen{}
	for _, r := range reports {
		seen[r.App.Name] = appSeen(r)
	}
	var left []machinefile.Leftover
	for _, r := range rows {
		if len(r.Left) > 0 {
			left = append(left, machinefile.Leftover{Package: r.Name, Files: r.Left, Detail: r.LeftSaid()})
		}
		if r.Group != settings.Checked {
			seen[r.Name] = SettingSeen(r)
		}
	}
	return seen, left, nil
}

// invariant: a setting the Machinefile gives values is read against them,
// so its line says keep only while the machine holds them; one of whose
// values is a `vault:` reference is read as it stands, since a plan reads
// no vault.
func settingValues(steps []machinefile.Step) map[string]map[string]string {
	var out map[string]map[string]string
	for _, s := range steps {
		if s.Kind != catalog.KindSetting || len(s.Values) == 0 {
			continue
		}
		values := map[string]string{}
		for k, v := range s.Values {
			if strings.HasPrefix(string(v), catalog.VaultPrefix) {
				values = nil
				break
			}
			values[k] = string(v)
		}
		if values == nil {
			continue
		}
		if out == nil {
			out = map[string]map[string]string{}
		}
		out[s.Package] = values
	}
	return out
}

func appSeen(r apps.Report) machinefile.Seen {
	s := machinefile.Seen{State: r.State, Method: string(r.Method), Version: r.Version, Detail: r.Detail, Irreversible: r.Irreversible, Holds: r.Holds, HoldsUnread: r.HoldsUnread}
	if r.Why == apps.WhyMissing {
		s.Lacks = r.Needs
	}
	switch apps.StateOf(r) {
	case apps.OK:
		s.Condition = machinefile.Present
	case apps.UpdateAvailable:
		s.Condition, s.Version = machinefile.Outdated, r.Version
	case apps.Failed:
		s.Condition = machinefile.Changed
	case apps.NotInstalled:
		s.Condition, s.State = machinefile.Absent, catalog.StateAbsent
	case apps.NotManaged:
		s.Condition = machinefile.NotManaged
	case apps.NotKnown, apps.Pending:
		s.Condition = machinefile.Unknown
	}
	return s
}

func SettingSeen(r settings.Row) machinefile.Seen {
	// value: a setting's row as a plan reads it: its condition, its state
	// and the words of what is there.
	s := machinefile.Seen{Detail: r.Why}
	switch r.State {
	case settings.StateApplied:
		s.Condition, s.State, s.Detail = machinefile.Present, catalog.StateOK, r.Where
	case settings.StateChangedSince:
		s.Condition, s.State, s.Detail = machinefile.Changed, catalog.StateDegraded, r.Where
	case settings.StateNotApplied:
		s.Condition, s.State = machinefile.Absent, catalog.StateAbsent
		// invariant: a value of the owner's kept is left, as off here is and
		// as a bare settings apply leaves it: no apply changes it.
		if r.Why != "" && r.Needs == "" {
			s.State = catalog.StateDegraded
		}
	case settings.StateOffThisMac:
		s.Condition, s.State, s.Detail = machinefile.Absent, catalog.StateDegraded, "off here, your choice"
	case settings.StateNotForThisMachine, settings.StateReading, settings.StateChecked:
		s.Condition, s.State = machinefile.Unknown, catalog.StateUnknown
	}
	return s
}
