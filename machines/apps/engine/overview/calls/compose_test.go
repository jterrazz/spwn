package calls

import (
	"context"
	"errors"
	"reflect"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/core/store"
	"github.com/jterrazz/studio-station/apps/engine/devices"
	"github.com/jterrazz/studio-station/apps/engine/engine"
	enginecalls "github.com/jterrazz/studio-station/apps/engine/engine/calls"
	machinefilecalls "github.com/jterrazz/studio-station/apps/engine/machinefile/calls"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/overview"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
)

type downRouter struct{ gate <-chan struct{} }

func (r downRouter) Invoke(_ context.Context, _ machine.Ref, name string, _, _ any, _ call.Progress) error {
	if name != enginecalls.Read.Name && r.gate != nil {
		<-r.gate
	}
	return errors.New("down")
}

func (downRouter) Watch(context.Context, machine.Ref, string, any, call.Progress) (<-chan call.Update[any], error) {
	return nil, errors.New("down")
}

type noPrefs struct{}

func (noPrefs) Read(string, any) error  { return nil }
func (noPrefs) Write(string, any) error { return nil }

type noSettings struct{ gate <-chan struct{} }

func (s noSettings) List(context.Context) ([]struct{}, error) {
	if s.gate != nil {
		<-s.gate
	}
	return nil, errors.New("down")
}
func (noSettings) Placed(struct{}) (string, catalog.State) { return "", catalog.StateUnknown }

func (noSettings) Recorded(context.Context, string) bool { return false }

type noFacts struct{}

func (noFacts) Read(context.Context, catalog.Fact) (settings.Fact, error) {
	return settings.Fact{}, errors.New("down")
}

func readerOf(kind machine.Kind, gate <-chan struct{}) *Reader[struct{}] {
	return New(Deps[struct{}]{
		Calls: downRouter{gate: gate}, Kind: kind, ThisMac: ThisMac{Hostname: "macbook-pro", DefaultName: func() string { return "macbook-pro" }},
		Name: setupcontract.Name(noPrefs{}), Settings: noSettings{gate: gate}, Facts: noFacts{},
	})
}

func TestAComposeTheCallerLeavesStrandsNoGoroutine(t *testing.T) {
	before := runtime.NumGoroutine()
	gate := make(chan struct{})
	ctx, cancel := context.WithCancel(context.Background())
	readerOf(machine.Computer, gate).Compose(ctx, true)
	cancel()
	close(gate)
	bound, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	for runtime.NumGoroutine() > before && bound.Err() == nil {
		runtime.Gosched()
	}
	if after := runtime.NumGoroutine(); after > before {
		t.Fatalf("%d goroutines after a cancelled compose, %d before", after, before)
	}
}

func TestAMachineThatIsNotAComputerNeverReadsTheOtherMacs(t *testing.T) {
	var last overview.Summary
	done := make(chan struct{})
	updates := readerOf(machine.Server, nil).Compose(context.Background(), true)
	go func() {
		defer close(done)
		for u := range updates {
			last = u
		}
	}()
	bound, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	select {
	case <-done:
	case <-bound.Done():
		t.Fatal("a server asked for the other Macs never finished")
	}
	if last.Verdict.Sentence == "Reading macbook-pro." {
		t.Fatalf("a server's verdict still waits on the other Macs: %+v", last.Verdict)
	}
}

func TestARefusedFileOfTheOwnerIsANeedWithTheFileToFix(t *testing.T) {
	head := overview.Head{Name: "laptop", Kind: machine.Computer, ThisMac: true}
	refused := &Refusal{Text: "~/.config/station/catalog/apps/jq.yaml:3: unknown key", File: "~/.config/station/catalog/apps/jq.yaml"}

	got := summarize(head, nil, nil, nil, nil, &machines.RollUp{}, refused).Needs
	want := overview.Need{Machine: "laptop", Section: section.Overview, Broken: true, Severity: finding.Broken, Subject: overview.RefusedSubject,
		Text: refused.Text, Path: refused.File, Upkeep: overview.NeedsYou, Verb: overview.VerbFix, Mark: overview.Mark(overview.NeedsYou), Noun: "Overview"}
	if len(got) != 1 || !reflect.DeepEqual(got[0], want) {
		t.Fatalf("needs %+v, want exactly %+v", got, want)
	}
	if none := summarize(head, nil, nil, nil, nil, &machines.RollUp{}, nil).Needs; len(none) != 0 {
		t.Errorf("no refused file, yet needs %+v", none)
	}
}

func TestAVMNameTwoOtherMacsListIsOneNeedThatNamesBothAndAccusesNeither(t *testing.T) {
	head := overview.Head{Name: "laptop", Kind: machine.Computer, ThisMac: true}
	reading := &engine.Reading{State: machines.EngineRunning, Shared: []engine.SharedName{{Name: "build", Macs: []string{"mac-mini", "mac-studio"}}}}

	got := summarize(head, nil, nil, reading, nil, &machines.RollUp{}, nil).Needs
	if len(got) != 1 {
		t.Fatalf("%d needs, want the one of the name: %+v", len(got), got)
	}
	n := got[0]
	if n.Subject != overview.SharedNameSubject+"build" || n.Text != "mac-mini and mac-studio both name a machine build" || n.Detail != "Neither's build is shown until one is renamed." {
		t.Errorf("the need is %q %q %q", n.Subject, n.Text, n.Detail)
	}
	if said := n.Text + n.Detail; strings.Contains(said, "tried") || strings.Contains(said, "forget") || n.Command != "" || n.Call != "" || n.Broken {
		t.Errorf("the need %+v accuses a Mac or carries a gesture, want neither", n)
	}
	if n.Machine != "laptop" || n.Section != section.Overview || n.Upkeep != overview.NeedsYou {
		t.Errorf("the need %+v, want This Mac's, of its Overview, needing you", n)
	}
}

func TestAnotherMacWhoseStreamIsRefusedIsOneNeedPerMacWithItsCountAndNoKey(t *testing.T) {
	head := overview.Head{Name: "laptop", Kind: machine.Computer, ThisMac: true}
	reading := &engine.Reading{State: machines.EngineRunning, Refused: []engine.Refused{
		{Mac: "mac-mini", Keys: 20000, Repeats: true, Why: "a Mac exports no key of the family records"},
		{Mac: "mac-c", Keys: 1, Why: "it is a VM of laptop"},
	}}

	got := summarize(head, nil, nil, reading, nil, &machines.RollUp{}, nil).Needs
	want := []overview.Need{
		{Subject: overview.OtherMacSubject + "mac-mini", Text: "mac-mini tried 20000 times to write or speak for things that are not its own",
			Detail: "None was written or shown. The last was refused because a Mac exports no key of the family records. If two machines share a name, rename one; else update Spwn on mac-mini, or forget that Mac if it goes on."},
		{Subject: overview.OtherMacSubject + "mac-c", Text: "mac-c tried to write or speak for 1 thing that is not its own",
			Detail: "None was written or shown. The last was refused because it is a VM of laptop. If two machines share a name, rename one; else update Spwn on mac-c, or forget that Mac if it goes on."},
	}
	if len(got) != len(want) {
		t.Fatalf("%d needs, want one per Mac, %d: %+v", len(got), len(want), got)
	}
	for i, w := range want {
		at := slices.IndexFunc(got, func(n overview.Need) bool { return n.Subject == w.Subject })
		if at < 0 {
			t.Errorf("no need of subject %q: %+v", w.Subject, got)
			continue
		}
		n := got[at]
		if n.Subject != w.Subject || n.Text != w.Text || n.Detail != w.Detail {
			t.Errorf("need %d is\n  %q %q %q\nwant\n  %q %q %q", i, n.Subject, n.Text, n.Detail, w.Subject, w.Text, w.Detail)
		}
		if n.Machine != "laptop" || n.Section != section.Overview || n.Upkeep != overview.NeedsYou || n.Command != "station machines" || !n.InTerminal {
			t.Errorf("need %d: %+v, want This Mac's, of its Overview, needing you, with the machines to read in a terminal", i, n)
		}
	}
	if none := summarize(head, nil, nil, &engine.Reading{State: machines.EngineRunning}, nil, &machines.RollUp{}, nil).Needs; len(none) != 0 {
		t.Errorf("nothing refused, yet needs %+v", none)
	}
}

func TestADeviceBookItsEngineCannotReadIsARedNeedInItsOwnWords(t *testing.T) {
	head := overview.Head{Name: "laptop", Kind: machine.Computer, ThisMac: true}
	for state, text := range map[engine.BookState]string{engine.BookUnreadable: devices.CannotRead, engine.BookNewer: devices.ByNewer} {
		_, got := engineOf(head, &engine.Reading{State: machines.EngineRunning, BookState: state})
		if len(got) != 1 || got[0].Text != text || got[0].Severity != finding.Broken || got[0].Urgency != finding.Red || got[0].Subject != overview.DevicesSubject {
			t.Errorf("a book %q gives %+v; want one red need saying %q", state, got, text)
		}
	}
}

func TestALedgerAnOlderStationWroteIsANeedThatNamesItsFile(t *testing.T) {
	laptop := machine.Ref{Name: "laptop"}
	older := &store.UnreadableError{Path: "~/.local/state/station/ledger.json", Cause: &store.OlderError{Version: 1, Current: 2}}
	found := overview.AppsRead(nil, laptop, nightsOf(machinefilecalls.Nightly{}, older, time.Date(2026, 11, 12, 9, 0, 0, 0, time.UTC))).Findings
	if len(found) != 1 || found[0].Fix.Path != older.Path || found[0].Severity != finding.Broken || !strings.Contains(found[0].Text, "written at version 1 by an older station") {
		t.Fatalf("findings %+v, want one broken line saying the ledger's version, naming its file", found)
	}
	if other := overview.AppsRead(nil, laptop, nightsOf(machinefilecalls.Nightly{}, errors.New("no such call"), time.Date(2026, 11, 12, 9, 0, 0, 0, time.UTC))).Findings; len(other) != 0 {
		t.Errorf("a night that cannot be asked for another reason, yet findings %+v", other)
	}
}

type registered string

func (r registered) Read(_ string, into any) error {
	if s, ok := into.(*string); ok {
		*s = string(r)
	}
	return nil
}
func (registered) Write(string, any) error { return nil }

func TestTheOverviewsHeadNamesThisMacAsEveryCallDoes(t *testing.T) {
	for _, c := range []struct{ registered, want string }{{"mac-studio", "mac-studio"}, {"", "reading-mac"}} {
		r := New(Deps[struct{}]{
			Calls: downRouter{}, Kind: machine.Server, ThisMac: ThisMac{Hostname: "Reading-Mac.lan", DefaultName: func() string { return "reading-mac" }},
			Name: setupcontract.Name(registered(c.registered)), Settings: noSettings{}, Facts: noFacts{},
		})
		var last overview.Summary
		for u := range r.Compose(t.Context(), false) {
			last = u
		}
		if last.Head.Name != c.want {
			t.Errorf("registered %q, default name reading-mac: the head names %q, want %q", c.registered, last.Head.Name, c.want)
		}
	}
}
