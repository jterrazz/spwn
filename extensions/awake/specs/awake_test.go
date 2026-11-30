package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/awake"
	"spwn.sh/extensions/awake/contract"
	"spwn.sh/extensions/awake/internal/application"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

const (
	batt  = "pmset -g batt"
	clock = "date -u +%Y-%m-%dT%H:%M:%SZ"
)

// value: a Mac with a battery at that charge, drawing from it or from its adapter, its clock that many minutes past
// the moment of every ground.
func laptop(percent int, unplugged bool, later time.Duration) systems.System {
	mac := systems.MacOS()
	mac.Ground.Power = program.Power{Battery: true, Percent: percent, OnBattery: unplugged}
	mac.Ground.Moment = mac.Ground.Moment.Add(later)
	return mac
}

// value: a machine whose holds are watched: the context each `caffeinate` was run with, so a proof sees it let go.
type watched struct {
	*extensiontest.Machine
	holds []context.Context
}

func (w *watched) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	if command[0] == "caffeinate" {
		w.holds = append(w.holds, ctx)
	}
	return w.Machine.Run(ctx, command...)
}

func on(system systems.System) *watched {
	return &watched{Machine: extensiontest.NewMachine("mac", awake.Extension()).On(system)}
}

// value: the use cases with each hold run in the call that asked it, so a proof reads them in order.
func kept() *application.Awake {
	a := application.New()
	a.Start = func(hold func()) { hold() }
	return a
}

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, awake.Extension())
}

// invariant: a keep-awake reads the power and the clock, then holds the Mac by `caffeinate` for its whole term; what
// is left of it is read from the Mac's clock, which a later read finds moved on.
func TestAKeepAwakeHoldsTheMacForItsTermAndSaysWhatIsLeft(t *testing.T) {
	a, mac := kept(), on(laptop(85, false, 0))
	shown, err := a.Keep(context.Background(), mac, contract.KeepInput{For: "4h"})
	want := contract.Awake{Machine: "mac", Battery: true, Percent: 85, Kept: &contract.Kept{For: 14400, Left: 14400}}
	if err != nil || !same(shown, want) {
		t.Fatalf("got %+v, %v", shown, err)
	}
	if ran := []string{batt, clock, "caffeinate -i -t 14400"}; !slices.Equal(mac.Ran, ran) {
		t.Errorf("ran %q, want %q", mac.Ran, ran)
	}
	later := on(laptop(85, false, 48*time.Minute))
	shown, err = a.Show(context.Background(), later, contract.NoInput{})
	if want.Kept.Left = 11520; err != nil || !same(shown, want) {
		t.Errorf("48 minutes later: got %+v, %v", shown, err)
	}
	brief, err := a.Brief(context.Background(), later)
	if err != nil || brief != "Awake · 3 h 12 min left" {
		t.Errorf("the brief: got %q, %v", brief, err)
	}
	gone := on(laptop(85, false, 4*time.Hour))
	if shown, err := a.Show(context.Background(), gone, contract.NoInput{}); err != nil || shown.Kept != nil {
		t.Errorf("at its term: got %+v, %v", shown, err)
	}
}

// invariant: on the Mac the engine runs on, the hold watches the engine's process, so an engine killed with SIGKILL,
// which runs nothing as it dies, still lets the Mac go: `caffeinate -w` ends with the process it watches, as its
// model says; a machine the engine does not run on is held for its term alone.
func TestAKeepAwakeWatchesTheEngineOnTheMacItRunsOn(t *testing.T) {
	mac := on(laptop(85, false, 0))
	mac.Hosting(4242)
	if _, err := kept().Keep(context.Background(), mac, contract.KeepInput{For: "4h"}); err != nil {
		t.Fatal(err)
	}
	if ran := []string{batt, clock, "caffeinate -i -w 4242 -t 14400"}; !slices.Equal(mac.Ran, ran) {
		t.Errorf("ran %q, want %q", mac.Ran, ran)
	}
}

// invariant: a keep-awake the Mac's power would end is refused before anything holds it, each in its own words; a
// machine with no power manager of a Mac is no Mac.
func TestAKeepAwakeThatWouldNotHoldIsRefusedBeforeItStarts(t *testing.T) {
	cases := []struct {
		system systems.System
		in     contract.KeepInput
		want   string
	}{
		{systems.MacOS(), contract.KeepInput{For: "25h"}, "awake.out-of-bounds: 25h"},
		{systems.MacOS(), contract.KeepInput{For: "4h", Battery: "true"}, "awake.no-battery: mac"},
		{laptop(60, true, 0), contract.KeepInput{For: "4h"}, "awake.unplugged: mac"},
		{laptop(20, true, 0), contract.KeepInput{For: "4h", Battery: "true"}, "awake.battery-low: mac"},
		{systems.Ubuntu(), contract.KeepInput{For: "4h"}, "awake.not-a-mac: mac: ubuntu-24.04 has no pmset: a step runs a program the system has"},
	}
	for _, c := range cases {
		mac := on(c.system)
		_, err := kept().Keep(context.Background(), mac, c.in)
		if err == nil || err.Error() != c.want {
			t.Errorf("%s %+v: got %v, want %q", c.system.Name, c.in, err, c.want)
		}
		if len(mac.holds) != 0 {
			t.Errorf("%s %+v: a refused keep-awake held the Mac", c.system.Name, c.in)
		}
	}
}

// invariant: a machine whose shell has no `pmset` is no Mac: it is refused, and its line says it follows its Mac.
func TestAMachineWithNoPowerManagerFollowsItsMac(t *testing.T) {
	machine := extensiontest.NewMachine("box", awake.Extension())
	a := kept()
	if _, err := a.Show(context.Background(), machine, contract.NoInput{}); err == nil || err.Error() != "awake.not-a-mac: box" {
		t.Errorf("got %v, want awake.not-a-mac: box", err)
	}
	if line, err := a.Brief(context.Background(), machine); err != nil || line != "Follows its Mac" {
		t.Errorf("got %q, %v", line, err)
	}
}

// invariant: a virtual machine a Mac runs follows that Mac: a keep-awake, its end and its read are refused there
// before anything runs, even in a guest running macOS that answers `pmset` as a Mac does, and the refusal names what
// to do instead, keeping This Mac awake.
func TestAwakeIsRefusedInAGuestOfAMac(t *testing.T) {
	for _, args := range [][]string{{"awake", "keep", "--on", "mac-1", "4h"}, {"awake", "off", "--on", "mac-1"}, {"awake", "show", "--on", "mac-1"}} {
		guest := extensiontest.NewMachine("mac-1", awake.Extension()).On(laptop(85, false, 0)).Hosted()
		exit, answered, refused := guest.Command(args...)
		if exit != 2 || answered != "" || refused != "awake.follows-its-mac: mac-1" {
			t.Errorf("%q: exit %d, answered %q, refused %q; want awake.follows-its-mac: mac-1", args, exit, answered, refused)
		}
		if len(guest.Ran) != 0 {
			t.Errorf("%q ran %q in the guest; want nothing", args, guest.Ran)
		}
	}
	if repair := contract.FollowsItsMac.Repair; !strings.Contains(repair, `awake keep "This Mac"`) {
		t.Errorf("the refusal says %q; want it to name keeping This Mac awake", repair)
	}
	guest := extensiontest.NewMachine("mac-1", awake.Extension()).On(laptop(85, false, 0)).Hosted()
	if line, err := kept().Brief(context.Background(), guest); err != nil || line != "Follows its Mac" {
		t.Errorf("the brief of a guest: got %q, %v; want Follows its Mac", line, err)
	}
}

// invariant: off ends the keep-awake that holds and lets the Mac go; with none, it is refused and holds nothing.
func TestOffLetsTheMacGoAndIsRefusedWhenNothingHolds(t *testing.T) {
	a, mac := kept(), on(laptop(85, false, 0))
	if _, err := a.Off(context.Background(), mac, contract.NoInput{}); err == nil || err.Error() != "awake.not-kept: mac" {
		t.Errorf("nothing held: got %v", err)
	}
	if _, err := a.Keep(context.Background(), mac, contract.KeepInput{For: "30m"}); err != nil {
		t.Fatal(err)
	}
	shown, err := a.Off(context.Background(), mac, contract.NoInput{})
	if err != nil || shown.Kept != nil {
		t.Errorf("got %+v, %v", shown, err)
	}
	if len(mac.holds) != 1 || mac.holds[0].Err() == nil {
		t.Errorf("the hold was not let go: %d holds", len(mac.holds))
	}
}

// invariant: the hold ends with the context of the call that asked it, which the engine ends as it shuts down, so
// an engine that ends lets the Mac go before it exits.
func TestAnEngineThatShutsDownLetsTheMacGo(t *testing.T) {
	ctx, shutdown := context.WithCancel(context.Background())
	defer shutdown()
	mac := on(laptop(85, false, 0))
	if _, err := kept().Keep(ctx, mac, contract.KeepInput{For: "4h"}); err != nil {
		t.Fatal(err)
	}
	shutdown()
	if len(mac.holds) != 1 || mac.holds[0].Err() == nil {
		t.Errorf("the hold outlived the shutdown of the engine: %d holds", len(mac.holds))
	}
}

// invariant: at each beat, a keep-awake the power no longer lets hold ends and its reason is remembered, one whose
// term is reached is forgotten, and a Mac nothing holds is asked nothing.
func TestTheGuardEndsWhatThePowerNoLongerLetsHold(t *testing.T) {
	ctx, a := context.Background(), kept()
	idle := on(laptop(85, false, 0))
	if err := a.Guard(ctx, idle, systems.MacOS().Ground.Moment); err != nil || len(idle.Ran) != 0 {
		t.Errorf("nothing held: ran %q, %v", idle.Ran, err)
	}
	mac := on(laptop(85, false, 0))
	if _, err := a.Keep(ctx, mac, contract.KeepInput{For: "4h"}); err != nil {
		t.Fatal(err)
	}
	unplugged := on(laptop(70, true, time.Minute))
	if err := a.Guard(ctx, unplugged, systems.MacOS().Ground.Moment.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	ends, err := unplugged.History(ctx, application.Ends)
	if err != nil || len(ends) != 1 || string(ends[0]) != `{"why":"unplugged"}` {
		t.Errorf("the end remembered: %q, %v", ends, err)
	}
	if mac.holds[0].Err() == nil {
		t.Error("an unplugged keep-awake still holds the Mac")
	}
	if _, err := a.Keep(ctx, mac, contract.KeepInput{For: "1h", Battery: "true"}); err != nil {
		t.Fatal(err)
	}
	if err := a.Guard(ctx, unplugged, systems.MacOS().Ground.Moment.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if shown, _ := a.Show(ctx, mac, contract.NoInput{}); shown.Kept == nil {
		t.Error("a keep-awake asked to stay on battery ended when unplugged")
	}
	late := on(laptop(85, false, time.Hour))
	if err := a.Guard(ctx, late, systems.MacOS().Ground.Moment.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if ends, _ := late.History(ctx, application.Ends); len(ends) != 1 || string(ends[0]) != `{"why":"term"}` {
		t.Errorf("at its term: %q", ends)
	}
}

// invariant: through the command the core derives, `until 18:00` is the words of the term and `--battery` a switch:
// the Mac is kept until that hour of its own day, read in its time zone.
func TestAKeepAwakeUntilAnHourOnBatteryAnswersThroughItsCommand(t *testing.T) {
	mac := extensiontest.NewMachine("mac", awake.Extension()).On(laptop(85, false, 0))
	exit, answered, refused := mac.Command("awake", "keep", "--on", "mac", "until", "18:00", "--battery")
	if want := `{"machine":"mac","battery":true,"percent":85,"on-battery":false,"kept":{"for":14280,"left":14280,"battery":true,"lid":false}}` + "\n"; exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
	if !slices.Contains(mac.Ran, "date +%z") {
		t.Errorf("the time zone was not read: %q", mac.Ran)
	}
}

// invariant: on a host whose port of root has no face to ask through, `--lid` is refused by the port, its named
// refusal said whole, with the question that names its admin step and its command, before anything runs; the
// keep-awake that held still holds.
func TestALidHeldClosedIsRefusedByThePortOfRootOfAHostThatCannotAsk(t *testing.T) {
	mac := extensiontest.NewMachine("mac", awake.Extension()).On(laptop(85, false, 0))
	exit, answered, refused := mac.Command("awake", "keep", "--on", "mac", "4h", "--lid")
	want := "awake.lid-refused: mac: system.root-refused: Spwn asks the rights of an administrator for this plan alone, to run keep the Mac awake with its lid closed (pmset -a disablesleep 1)"
	if exit != 2 || answered != "" || !strings.HasPrefix(refused, want) || strings.Contains(refused, "disablesleep 0") {
		t.Errorf("exit %d\n answered %q\n refused %q\n    want %q", exit, answered, refused, want)
	}
	if slices.ContainsFunc(mac.Ran, func(ran string) bool { return strings.HasPrefix(ran, "caffeinate") }) {
		t.Errorf("a refused lid held the Mac: %q", mac.Ran)
	}
	a, held := kept(), on(laptop(85, false, 0))
	if _, err := a.Keep(context.Background(), held, contract.KeepInput{For: "1h"}); err != nil {
		t.Fatal(err)
	}
	if _, err := a.Keep(context.Background(), held, contract.KeepInput{For: "4h", Lid: "true"}); err == nil || !strings.HasPrefix(err.Error(), "awake.lid-refused: mac: system.root-refused: ") {
		t.Errorf("got %v", err)
	}
	if shown, _ := a.Show(context.Background(), held, contract.NoInput{}); shown.Kept == nil || shown.Kept.For != 3600 || held.holds[0].Err() != nil {
		t.Errorf("a refused lid let the keep-awake that held go: %+v", shown.Kept)
	}
}

// invariant: with the rights given, the lid is held as root by a plan of its own, whose rights are given back at once,
// then the Mac by `caffeinate`; however the keep-awake ends, the lid sleeps again by a second plan, asked on its own,
// since no authorization outlives its plan.
func TestALidHeldClosedAndLetSleepAgainAreTwoPlansEachAskedOnItsOwn(t *testing.T) {
	a, mac := kept(), on(laptop(85, false, 0))
	mac.Admitting(0)
	shown, err := a.Keep(context.Background(), mac, contract.KeepInput{For: "4h", Lid: "true"})
	if err != nil || shown.Kept == nil || !shown.Kept.Lid {
		t.Fatalf("got %+v, %v", shown, err)
	}
	if _, err := a.Off(context.Background(), mac, contract.NoInput{}); err != nil {
		t.Fatal(err)
	}
	want := []string{batt, clock, "asked: pmset -a disablesleep 1", "root: pmset -a disablesleep 1", "ended", "caffeinate -i -t 14400", "asked: pmset -a disablesleep 0", "root: pmset -a disablesleep 0", "ended", batt, clock}
	if !slices.Equal(mac.Ran, want) {
		t.Errorf("ran %q\nwant %q", mac.Ran, want)
	}
}

// invariant: a lid the Mac does not let be held, its rights given, fails in its own words: the rights are given back
// at once, the lid is let sleep again by its own plan, and nothing holds the Mac.
func TestALidTheMacDoesNotLetBeHeldGivesTheRightsBack(t *testing.T) {
	a, mac := kept(), on(laptop(85, false, 0))
	mac.Admitting(1)
	if _, err := a.Keep(context.Background(), mac, contract.KeepInput{For: "4h", Lid: "true"}); err == nil || err.Error() != "awake.lid-not-held: mac: `pmset -a disablesleep 1` answered exit 1" {
		t.Errorf("got %v", err)
	}
	if want := []string{batt, clock, "asked: pmset -a disablesleep 1", "root: pmset -a disablesleep 1", "ended", "asked: pmset -a disablesleep 0", "root: pmset -a disablesleep 0", "ended"}; !slices.Equal(mac.Ran, want) {
		t.Errorf("ran %q\nwant %q", mac.Ran, want)
	}
}

// value: a machine whose holds last until their context ends, as `caffeinate` does on a real Mac, and say when each
// one started.
type holding struct {
	*extensiontest.Machine
	started chan struct{}
}

func (h holding) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	ran, err := h.Machine.Run(ctx, command...)
	if command[0] == "caffeinate" {
		h.started <- struct{}{}
		<-ctx.Done()
	}
	return ran, err
}

// invariant: a second keep-awake with the lid closed, while the first still holds it, lets the first go and its lid
// sleep again through its own plan before it asks for its own: the port of root, which holds one plan at a time, is
// never asked while a plan holds it, and the engine that ends lets the second lid sleep again.
func TestASecondLidHeldClosedLetsTheFirstGoBeforeItAsks(t *testing.T) {
	ctx := context.Background()
	mac := holding{Machine: extensiontest.NewMachine("mac", awake.Extension()).On(laptop(85, false, 0)).Admitting(0), started: make(chan struct{})}
	a := application.New()
	for _, term := range []string{"4h", "1h"} {
		if _, err := a.Keep(ctx, mac, contract.KeepInput{For: term, Lid: "true"}); err != nil {
			t.Fatalf("%s: %v", term, err)
		}
		<-mac.started
	}
	a.Ends(ctx)
	hold, free := []string{"asked: pmset -a disablesleep 1", "root: pmset -a disablesleep 1", "ended"}, []string{"asked: pmset -a disablesleep 0", "root: pmset -a disablesleep 0", "ended"}
	want := slices.Concat([]string{batt, clock}, hold, []string{"caffeinate -i -t 14400", batt, clock}, free, hold, []string{"caffeinate -i -t 3600"}, free)
	if !slices.Equal(mac.Ran, want) {
		t.Errorf("ran %q\nwant %q", mac.Ran, want)
	}
	if said, _ := mac.History(ctx, application.Lid); len(said) == 0 || string(said[len(said)-1]) != `{"held":false}` {
		t.Errorf("the record after the end: %q", said)
	}
}

// value: a machine whose port of root refuses the plan that holds the lid once told to, and gives every other.
type refusing struct {
	holding
	refuses *bool
}

func (r refusing) Root(ctx context.Context, plan string) (extension.Rooted, error) {
	if plan == application.HoldLid && *r.refuses {
		return nil, errors.New("the owner did not give the rights")
	}
	return r.holding.Root(ctx, plan)
}

// invariant: a second keep-awake with the lid closed whose ask is refused leaves nothing held: the first, which held
// the lid, was let go and its lid let sleep again before the ask, and the refusal says so in its sentence.
func TestARefusedSecondLidSaysTheFirstWasLetGo(t *testing.T) {
	ctx, refuses := context.Background(), false
	mac := refusing{holding: holding{Machine: extensiontest.NewMachine("mac", awake.Extension()).On(laptop(85, false, 0)).Admitting(0), started: make(chan struct{})}, refuses: &refuses}
	a := application.New()
	if _, err := a.Keep(ctx, mac, contract.KeepInput{For: "4h", Lid: "true"}); err != nil {
		t.Fatal(err)
	}
	<-mac.started
	refuses = true
	_, err := a.Keep(ctx, mac, contract.KeepInput{For: "1h", Lid: "true"})
	if want := "awake.lid-refused: mac: the keep-awake that held the lid was let go first: the owner did not give the rights"; err == nil || err.Error() != want {
		t.Errorf("got %v\nwant %s", err, want)
	}
	if n := len(mac.Ran); n < 3 || !slices.Equal(mac.Ran[n-3:], []string{"asked: pmset -a disablesleep 0", "root: pmset -a disablesleep 0", "ended"}) {
		t.Errorf("the first lid was not let sleep again: %q", mac.Ran)
	}
	if shown, _ := a.Show(ctx, mac, contract.NoInput{}); shown.Kept != nil {
		t.Errorf("a refused lid left a keep-awake held: %+v", shown.Kept)
	}
	if said, _ := mac.History(ctx, application.Lid); len(said) == 0 || string(said[len(said)-1]) != `{"held":false}` {
		t.Errorf("the record after the refusal: %q", said)
	}
}

// value: a machine whose holds last until their context ends, as `caffeinate` does on a real Mac.
type lasting struct {
	*extensiontest.Machine
}

func (l lasting) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	ran, err := l.Machine.Run(ctx, command...)
	if command[0] == "caffeinate" {
		<-ctx.Done()
	}
	return ran, err
}

// invariant: an engine killed while the lid is held leaves its record said, and the next engine, as it opens, lets
// the lid sleep again once through the one port of root and clears the record: a second opening asks nothing.
func TestALidLeftHeldByAKilledEngineSleepsAgainAsTheNextOneOpens(t *testing.T) {
	ctx, mac := context.Background(), on(laptop(85, false, 0))
	mac.Admitting(0)
	killed := application.New()
	killed.Start = func(func()) {}
	if _, err := killed.Keep(ctx, mac, contract.KeepInput{For: "4h", Lid: "true"}); err != nil {
		t.Fatal(err)
	}
	if said, _ := mac.History(ctx, application.Lid); len(said) != 1 || string(said[0]) != `{"held":true}` {
		t.Fatalf("the record before the kill: %q", said)
	}
	mac.Ran = nil
	again := kept()
	if err := again.Opens(ctx, mac); err != nil {
		t.Fatal(err)
	}
	if want := []string{"asked: pmset -a disablesleep 0", "root: pmset -a disablesleep 0", "ended"}; !slices.Equal(mac.Ran, want) {
		t.Errorf("ran %q\nwant %q", mac.Ran, want)
	}
	mac.Ran = nil
	if err := again.Opens(ctx, mac); err != nil || len(mac.Ran) != 0 {
		t.Errorf("a second opening ran %q, %v", mac.Ran, err)
	}
}

// invariant: an engine that ends waits for every hold it started: the lid sleeps again through the port of root and
// the rights are given back before it returns, and the record is cleared.
func TestAnEngineThatEndsWaitsForTheLidToSleepAgain(t *testing.T) {
	ctx := context.Background()
	mac := lasting{Machine: extensiontest.NewMachine("mac", awake.Extension()).On(laptop(85, false, 0)).Admitting(0)}
	a := application.New()
	if _, err := a.Keep(ctx, mac, contract.KeepInput{For: "4h", Lid: "true"}); err != nil {
		t.Fatal(err)
	}
	a.Ends(ctx)
	if n := len(mac.Ran); n < 2 || mac.Ran[n-2] != "root: pmset -a disablesleep 0" || mac.Ran[n-1] != "ended" {
		t.Errorf("the engine ended before the lid slept again: %q", mac.Ran)
	}
	if said, _ := mac.History(ctx, application.Lid); len(said) != 1 || string(said[0]) != `{"held":false}` {
		t.Errorf("the record after the end: %q", said)
	}
}

// invariant: through the command the core derives, `awake show` answers the read of a Mac that nothing holds.
func TestAwakeShowAnswersThroughItsCommand(t *testing.T) {
	mac := extensiontest.NewMachine("mac", awake.Extension()).On(systems.MacOS())
	exit, answered, refused := mac.Command("awake", "show", "--on", "mac")
	if want := `{"machine":"mac","battery":false,"percent":0,"on-battery":false,"kept":null}` + "\n"; exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
}

// invariant: the page is the desktop's Awake page of one Mac: the terms with the one that holds picked, the battery
// switch where there is a battery, what holds now beside it, and End now while something holds.
func TestThePageIsTheDesktopsAwakePage(t *testing.T) {
	e := awake.Extension()
	cases := map[string]string{
		`{"machine":"This Mac","battery":true,"percent":85,"on-battery":false,"kept":{"for":14400,"left":11520,"battery":false}}`: `{"actions":[{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"End now","target":"This Mac","weight":"danger"}],"blocks":[{"kind":"split","main":[{"kind":"form","aside":{"kind":"badge","text":"Awake · 3 h 12 min left","tone":"ok"},"rows":[{"control":{"kind":"choice","options":[{"action":{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"Off","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"30m"},"asks":{"kind":"none"},"call":"awake.keep","label":"30 min","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"1h"},"asks":{"kind":"none"},"call":"awake.keep","label":"1 h","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"4 h","target":"This Mac","weight":"plain"},"picked":true},{"action":{"kind":"call","arguments":{"for":"24h"},"asks":{"kind":"none"},"call":"awake.keep","label":"24 h","target":"This Mac","weight":"plain"},"picked":false}]},"detail":"From 1 minute to 24 hours, then it ends by itself","label":"Keep awake"},{"control":{"kind":"switch","on":false,"press":{"kind":"call","arguments":{"battery":"true","for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"Also on battery","target":"This Mac","weight":"plain"}},"detail":"Otherwise unplugging ends it","label":"Also on battery"}],"title":"This Mac"}],"side":[{"kind":"facts","facts":[{"label":"Kept for","value":{"kind":"text","quiet":true,"text":"4 h"}},{"label":"Ends","value":{"kind":"text","quiet":true,"text":"in 3 h 12 min"}},{"label":"Lid closed","value":{"kind":"text","quiet":true,"text":"ends it"}},{"label":"Unplugged","value":{"kind":"text","quiet":true,"text":"ends it"}}],"title":"Now on This Mac"}]}],"says":"Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}`,
		`{"machine":"Mac mini","battery":false,"percent":0,"on-battery":false,"kept":null}`:                                       `{"blocks":[{"kind":"split","main":[{"kind":"form","aside":{"kind":"badge","text":"Sleeps normally","tone":"plain"},"rows":[{"control":{"kind":"choice","options":[{"action":{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"Off","target":"Mac mini","weight":"plain"},"picked":true},{"action":{"kind":"call","arguments":{"for":"30m"},"asks":{"kind":"none"},"call":"awake.keep","label":"30 min","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"1h"},"asks":{"kind":"none"},"call":"awake.keep","label":"1 h","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"4 h","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"24h"},"asks":{"kind":"none"},"call":"awake.keep","label":"24 h","target":"Mac mini","weight":"plain"},"picked":false}]},"detail":"Mac mini has no battery: it is kept on its power adapter alone","label":"Keep awake"}],"title":"Mac mini"}],"side":[]}],"says":"Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}`,
	}
	for answer, want := range cases {
		document, err := e.Pages[0].Blocks(json.RawMessage(answer))
		if err != nil {
			t.Fatal(err)
		}
		drawn, _ := json.Marshal(document)
		if string(drawn) != want {
			t.Errorf("the page of %s:\n got %s\nwant %s", answer, drawn, want)
		}
	}
}

func same(got, want contract.Awake) bool {
	a, _ := json.Marshal(got)
	b, _ := json.Marshal(want)
	return string(a) == string(b)
}
