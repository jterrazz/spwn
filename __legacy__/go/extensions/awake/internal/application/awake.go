package application

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/awake/contract"
	"spwn.sh/extensions/awake/internal/domain"
)

var (
	battery = []string{"pmset", "-g", "batt"}
	clock   = []string{"date", "-u", "+%Y-%m-%dT%H:%M:%SZ"}
	zone    = []string{"date", "+%z"}
)

// value: the exit of a shell asked for a program it does not have: a machine with no `pmset` is no Mac.
const noProgram = 127

// value: the history of why each keep-awake of a machine ended, the newest last.
const Ends = "ends"

// value: the record of the lid of a machine, its last word alone: whether a hold of the lid may still be set, written
// before the lid is held and again once it sleeps again.
const Lid = "lid"

var (
	lidHeld = json.RawMessage(`{"held":true}`)
	lidFree = json.RawMessage(`{"held":false}`)
)

// value: one keep-awake that holds on a machine: when it ends, the term it was asked for, whether it stays on battery,
// and what lets the Mac sleep again.
type session struct {
	until   time.Time
	asked   time.Duration
	battery bool
	lid     bool
	stop    context.CancelFunc
	done    chan struct{}
}

// value: the keep-awakes held while the program runs, by machine: a keep-awake lasts while the program that asked it
// is open, and ends with it. Start runs the hold beside the call that asked it.
type Awake struct {
	Start func(hold func())

	mu   sync.Mutex
	held map[string]*session
}

func New() *Awake {
	return &Awake{Start: func(hold func()) { go hold() }, held: map[string]*session{}}
}

func (a *Awake) Show(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Awake, error) {
	power, err := a.power(ctx, machine)
	if err != nil {
		return contract.Awake{}, err
	}
	now, err := a.now(ctx, machine)
	if err != nil {
		return contract.Awake{}, err
	}
	return a.answer(machine.Name(), power, now), nil
}

// invariant: a keep-awake is refused before anything runs in a guest of a Mac, whose sleep is its Mac's, so no plan
// of root is ever asked there, and when the Mac is powered so that it would not hold; a new
// one replaces the one that held, and holds the Mac by `caffeinate` for its term, which lets go when the term is
// reached, the keep-awake ends, or the context of the call ends, which the engine ends as it shuts down. One asked
// with the lid closed asks the engine for its declared plan that holds the lid, run through the one port of root,
// before the one that held is let go: a refusal is the port's, in its words, and leaves a keep-awake that held
// without the lid as it was. A keep-awake that holds the lid already is let go first, its lid asleep again through
// its own plan, so that the plan that lets it sleep never runs after the new hold, nor while it is asked: a refusal
// then leaves nothing held, and its sentence says the one that held was let go.
func (a *Awake) Keep(ctx context.Context, machine extension.Machine, in contract.KeepInput) (contract.Awake, error) {
	if machine.Guest() {
		return contract.Awake{}, contract.FollowsItsMac.Of(machine.Name())
	}
	asked, err := domain.Ask(in.For)
	if err != nil {
		return contract.Awake{}, contract.OutOfBounds.Of(in.For)
	}
	stays := in.Battery == "true"
	power, err := a.power(ctx, machine)
	if err != nil {
		return contract.Awake{}, err
	}
	switch domain.Judge(power, stays) {
	case domain.NoBattery:
		return contract.Awake{}, contract.NoBattery.Of(machine.Name())
	case domain.Unplugged:
		return contract.Awake{}, contract.Unplugged.Of(machine.Name())
	case domain.BatteryLow:
		return contract.Awake{}, contract.BatteryLow.Of(machine.Name())
	}
	now, err := a.now(ctx, machine)
	if err != nil {
		return contract.Awake{}, err
	}
	term, err := a.term(ctx, machine, in.For, asked, now)
	if err != nil {
		return contract.Awake{}, err
	}
	lid := in.Lid == "true"
	if lid {
		said := machine.Name()
		if held := a.get(machine.Name()); held != nil && held.lid {
			a.end(machine.Name())
			said += ": " + letGo
		}
		if err := a.holdLid(ctx, machine, said); err != nil {
			return contract.Awake{}, err
		}
	}
	a.end(machine.Name())
	held, stop := context.WithCancel(ctx)
	done := make(chan struct{})
	a.put(machine.Name(), &session{until: now.Add(term), asked: term, battery: stays, lid: lid, stop: stop, done: done})
	a.Start(func() {
		defer close(done)
		_, _ = machine.Run(held, hold(machine.Engine(), term)...)
		if lid {
			_ = a.letLid(context.WithoutCancel(held), machine)
		}
	})
	return a.answer(machine.Name(), power, now), nil
}

// value: the plans of admin steps the extension declares, which the engine alone runs, each asked and given back on
// its own: the one that holds the lid, and the one that lets it sleep again.
const (
	HoldLid = "hold-lid"
	FreeLid = "free-lid"
)

// invariant: the engine runs the plan that holds the lid and gives its authorization back at once, so no plan holds
// root while the keep-awake lasts; the record that the lid may be held is written before the step runs, so an engine
// killed while it holds leaves it said. A step that fails lets the lid sleep again through its own plan, and the
// keep-awake is refused, nothing held.
func (a *Awake) holdLid(ctx context.Context, machine extension.Machine, said string) error {
	plan, err := machine.Root(ctx, HoldLid)
	if err != nil {
		return contract.LidRefused.Because(said, err)
	}
	if err := machine.Remember(ctx, Lid, lidHeld); err != nil {
		_ = plan.End(ctx)
		return contract.LidNotHeld.Because(said, err)
	}
	ran := plan.Run(ctx)
	if err := errors.Join(ran, plan.End(ctx)); err != nil {
		_ = a.letLid(ctx, machine)
		return contract.LidNotHeld.Because(said, err)
	}
	return nil
}

// value: what a refused or failed hold of the lid says when a keep-awake that held the lid was let go before it asked.
const letGo = "the keep-awake that held the lid was let go first"

// invariant: the lid sleeps again through its own plan, asked of the owner on its own, since no authorization
// outlives the plan it was given for; the record is cleared only once the plan ran and gave its authorization back.
func (a *Awake) letLid(ctx context.Context, machine extension.Machine) error {
	plan, err := machine.Root(ctx, FreeLid)
	if err != nil {
		return contract.LidRefused.Because(machine.Name(), err)
	}
	ran := plan.Run(ctx)
	if err := errors.Join(ran, plan.End(ctx)); err != nil {
		return contract.LidNotHeld.Because(machine.Name(), err)
	}
	return machine.Remember(ctx, Lid, lidFree)
}

// invariant: as the engine opens, a lid its record says may still be held, by an engine killed before it let it go,
// is let sleep again once, through the one port of root, and the record cleared; a record that says nothing is held
// asks nothing.
func (a *Awake) Opens(ctx context.Context, machine extension.Machine) error {
	if a.get(machine.Name()) != nil {
		return nil
	}
	said, err := machine.History(ctx, Lid)
	if err != nil || len(said) == 0 || string(said[len(said)-1]) != string(lidHeld) {
		return err
	}
	return a.letLid(ctx, machine)
}

// invariant: as the engine ends, every keep-awake ends whole before it returns: each hold is let go and, when it held
// the lid, the lid sleeps again through the port of root, which the engine waits for before it exits.
func (a *Awake) Ends(context.Context) {
	for _, machine := range a.machines() {
		a.end(machine)
	}
}

func (a *Awake) machines() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return slices.Collect(maps.Keys(a.held))
}

// invariant: on the Mac the engine runs on, `caffeinate` watches the engine's process, so the Mac lets the hold go
// when the engine ends with no word, killed by SIGKILL or crashed; elsewhere it holds for its term alone.
func hold(engine int, term time.Duration) []string {
	seconds := strconv.Itoa(int(term / time.Second))
	if engine > 0 {
		return []string{"caffeinate", "-i", "-w", strconv.Itoa(engine), "-t", seconds}
	}
	return []string{"caffeinate", "-i", "-t", seconds}
}

func (a *Awake) Off(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Awake, error) {
	power, err := a.power(ctx, machine)
	if err != nil {
		return contract.Awake{}, err
	}
	now, err := a.now(ctx, machine)
	if err != nil {
		return contract.Awake{}, err
	}
	if a.holding(machine.Name(), now) == nil {
		return contract.Awake{}, contract.NotKept.Of(machine.Name())
	}
	a.end(machine.Name())
	return a.answer(machine.Name(), power, now), nil
}

// invariant: at each beat, a keep-awake whose term is reached is forgotten, and one the Mac's power no longer lets
// hold ends, its reason remembered; a machine nothing holds is not asked anything.
func (a *Awake) Guard(ctx context.Context, machine extension.Machine, at time.Time) error {
	held := a.get(machine.Name())
	switch {
	case held == nil:
		return nil
	case !at.Before(held.until):
		a.end(machine.Name())
		return a.remember(ctx, machine, "term")
	}
	power, err := a.power(ctx, machine)
	if err != nil {
		return err
	}
	if why := domain.Judge(power, held.battery); why != domain.Holds {
		a.end(machine.Name())
		return a.remember(ctx, machine, string(why))
	}
	return nil
}

// value: what the page says on the overview: whether the Mac is kept, and for how long still; a machine that did not
// say is not read, and a machine that is no Mac follows its Mac.
func (a *Awake) Brief(ctx context.Context, machine extension.Machine) (string, error) {
	shown, err := a.Show(ctx, machine, contract.NoInput{})
	switch {
	case err != nil && (strings.HasPrefix(err.Error(), string(contract.NotAMac.Code)+":") || strings.HasPrefix(err.Error(), string(contract.FollowsItsMac.Code)+":")):
		return "Follows its Mac", nil
	case err != nil:
		return "Not read", nil
	case shown.Kept == nil:
		return "Sleeps normally", nil
	}
	return "Awake · " + contract.Say(shown.Kept.Left) + " left", nil
}

func (a *Awake) answer(machine string, power domain.Power, now time.Time) contract.Awake {
	shown := contract.Awake{Machine: machine, Battery: power.Battery, Percent: power.Percent, OnBattery: power.OnBattery}
	if held := a.holding(machine, now); held != nil {
		shown.Kept = &contract.Kept{For: int(held.asked / time.Second), Left: int(held.until.Sub(now) / time.Second), Battery: held.battery, Lid: held.lid}
	}
	return shown
}

// invariant: a keep-awake whose term the clock has reached holds no more, and is let go.
func (a *Awake) holding(machine string, now time.Time) *session {
	held := a.get(machine)
	if held != nil && !now.Before(held.until) {
		a.end(machine)
		return nil
	}
	return held
}

func (a *Awake) get(machine string) *session {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.held[machine]
}

func (a *Awake) put(machine string, held *session) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.held[machine] = held
}

// invariant: a keep-awake ends whole before anything follows it: its hold is let go and, when it held the lid, the
// lid sleeps again, so a new keep-awake never holds the lid while an older one still lets it go.
func (a *Awake) end(machine string) {
	if held := a.take(machine); held != nil {
		held.stop()
		<-held.done
	}
}

func (a *Awake) take(machine string) *session {
	a.mu.Lock()
	defer a.mu.Unlock()
	held := a.held[machine]
	delete(a.held, machine)
	return held
}

func (a *Awake) remember(ctx context.Context, machine extension.Machine, why string) error {
	said, _ := json.Marshal(map[string]string{"why": why})
	return machine.Remember(ctx, Ends, said)
}

// invariant: a virtual machine a Mac runs follows that Mac, and is refused before anything runs in it, whatever power
// manager it answers with; a machine that has no power manager of a Mac is no Mac, and is refused; one whose power
// manager does not answer as a Mac's does is unread.
func (a *Awake) power(ctx context.Context, machine extension.Machine) (domain.Power, error) {
	if machine.Guest() {
		return domain.Power{}, contract.FollowsItsMac.Of(machine.Name())
	}
	ran, err := machine.Run(ctx, battery...)
	switch {
	case err != nil:
		return domain.Power{}, contract.NotAMac.Because(machine.Name(), err)
	case ran.Exit == noProgram:
		return domain.Power{}, contract.NotAMac.Of(machine.Name())
	case ran.Exit != 0:
		return domain.Power{}, contract.Unreadable.Of(fmt.Sprintf("%s: `%s` answered exit %d", machine.Name(), strings.Join(battery, " "), ran.Exit))
	}
	power, err := domain.Read(ran.Output)
	if err != nil {
		return domain.Power{}, contract.Unreadable.Because(machine.Name(), err)
	}
	return power, nil
}

// invariant: an hour is read on the Mac's own day, in its time zone, which its clock says as an offset from UTC; a
// length needs no zone, and none is read for it.
func (a *Awake) term(ctx context.Context, machine extension.Machine, words string, asked domain.Asked, now time.Time) (time.Duration, error) {
	if asked.Until {
		ran, err := machine.Run(ctx, zone...)
		switch {
		case err != nil:
			return 0, contract.Unreadable.Because(machine.Name()+": its time zone", err)
		case ran.Exit != 0:
			return 0, contract.Unreadable.Of(fmt.Sprintf("%s: its time zone answered exit %d", machine.Name(), ran.Exit))
		}
		offset, err := time.Parse("-0700", strings.TrimSpace(ran.Output))
		if err != nil {
			return 0, contract.Unreadable.Because(machine.Name()+": its time zone", err)
		}
		now = now.In(offset.Location())
	}
	hour, minute, second := now.Clock()
	seconds, err := asked.Term(hour*3600 + minute*60 + second)
	if err != nil {
		return 0, contract.OutOfBounds.Of(words + ": less than a minute away")
	}
	return time.Duration(seconds) * time.Second, nil
}

func (a *Awake) now(ctx context.Context, machine extension.Machine) (time.Time, error) {
	ran, err := machine.Run(ctx, clock...)
	switch {
	case err != nil:
		return time.Time{}, contract.Unreadable.Because(machine.Name()+": its clock", err)
	case ran.Exit != 0:
		return time.Time{}, contract.Unreadable.Of(fmt.Sprintf("%s: its clock answered exit %d", machine.Name(), ran.Exit))
	}
	now, err := time.Parse(time.RFC3339, strings.TrimSpace(ran.Output))
	if err != nil {
		return time.Time{}, contract.Unreadable.Because(machine.Name()+": its clock", err)
	}
	return now, nil
}
