package application

import (
	"context"
	"encoding/json"
	"fmt"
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

// value: one keep-awake that holds on a machine: when it ends, the term it was asked for, whether it stays on battery,
// and what lets the Mac sleep again.
type session struct {
	until   time.Time
	asked   time.Duration
	battery bool
	stop    context.CancelFunc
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

// invariant: a keep-awake is refused before anything runs when it asks to hold the lid closed, which needs a
// permission the program does not have, or when the Mac is powered so that it would not hold; a new one replaces the
// one that held, and holds the Mac by `caffeinate` for its term, which lets go when the term is reached, the
// keep-awake ends, or the context of the call ends, which the engine ends as it shuts down.
func (a *Awake) Keep(ctx context.Context, machine extension.Machine, in contract.KeepInput) (contract.Awake, error) {
	if machine.Guest() {
		return contract.Awake{}, contract.FollowsItsMac.Of(machine.Name())
	}
	asked, err := domain.Ask(in.For)
	if err != nil {
		return contract.Awake{}, contract.OutOfBounds.Of(in.For)
	}
	if in.Lid == "true" {
		return contract.Awake{}, contract.LidNeedsPermission.Of(machine.Name())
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
	a.end(machine.Name())
	held, stop := context.WithCancel(ctx)
	a.put(machine.Name(), &session{until: now.Add(term), asked: term, battery: stays, stop: stop})
	a.Start(func() {
		_, _ = machine.Run(held, hold(machine.Engine(), term)...)
	})
	return a.answer(machine.Name(), power, now), nil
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
		shown.Kept = &contract.Kept{For: int(held.asked / time.Second), Left: int(held.until.Sub(now) / time.Second), Battery: held.battery}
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

func (a *Awake) end(machine string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if held := a.held[machine]; held != nil {
		held.stop()
		delete(a.held, machine)
	}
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
