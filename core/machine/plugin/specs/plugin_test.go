package specs_test

import (
	"slices"
	"testing"

	"spwn.sh/core/machine/plugin/internal/domain"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems"
)

// value: a Library of the proofs: what each plugin requires, by its name.
var library = map[string][]string{
	"node":       {"@spwn/curl"},
	"bun":        {"@spwn/curl"},
	"@spwn/curl": nil,
	"web":        {"node", "bun"},
	"alone":      nil,
	"broken":     {"@spwn/gone"},
	"egg":        {"hen"},
	"hen":        {"egg"},
}

func requires(name string) ([]string, bool) {
	needs, held := library[name]
	return needs, held
}

func said(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}

func TestPluginsInstallAfterWhatTheyRequireEachOnce(t *testing.T) {
	for _, c := range []struct {
		does   string
		wanted []string
		order  []string
		says   string
	}{
		{"a plugin that requires nothing installs alone", []string{"alone"}, []string{"alone"}, ""},
		{"what a plugin requires is installed before it", []string{"node"}, []string{"@spwn/curl", "node"}, ""},
		{"a plugin two others require is installed once, and requires are expanded", []string{"web"}, []string{"@spwn/curl", "node", "bun", "web"}, ""},
		{"plugins asked keep their order", []string{"alone", "bun", "node"}, []string{"alone", "@spwn/curl", "bun", "node"}, ""},
		{"a plugin no source holds is refused", []string{"alone", "gone"}, nil, "plugins.unknown: gone"},
		{"a plugin that requires one no source holds is refused before anything", []string{"alone", "broken"}, nil, "plugins.unknown: @spwn/gone, which broken requires"},
		{"a ring of requires is refused, named round", []string{"egg"}, nil, "plugins.cycle: egg requires hen requires egg"},
	} {
		order, err := domain.Order(c.wanted, requires)
		if said(err) != c.says || !slices.Equal(order, c.order) {
			t.Errorf("%s: got %q, %q; want %q, %q", c.does, order, said(err), c.order, c.says)
		}
	}
}

var (
	ubuntu = domain.System{OS: "linux", Families: []string{"debian", "linux"}, Ways: []string{"apt"}}
	mac    = domain.System{OS: "macos"}
	tool   = plugin.App{Methods: []plugin.Method{{OS: "macos", Cask: "tool"}, {Family: "debian", Apt: []string{"tool", "tool-data"}}}}
)

func TestTheMethodIsTheFirstWrittenForTheSystemOfTheMachine(t *testing.T) {
	if got, err := domain.Choose("tool", tool, ubuntu); err != nil || domain.Way(got) != "apt" || !slices.Equal(got.Apt, []string{"tool", "tool-data"}) {
		t.Errorf("on Ubuntu: %+v, %v", got, err)
	}
	if got, err := domain.Choose("tool", tool, mac); err != nil || domain.Way(got) != "cask" {
		t.Errorf("on macOS: %+v, %v", got, err)
	}
	if _, err := domain.Choose("tool", plugin.App{Methods: tool.Methods[:1]}, ubuntu); said(err) != "plugins.no-method: tool on linux" {
		t.Errorf("with no method for the system: %v", err)
	}
	if got, err := domain.Choose("tool", plugin.App{Methods: []plugin.Method{{OS: "any", Bun: "tool"}}}, ubuntu); err != nil || domain.Way(got) != "bun" {
		t.Errorf("a method for any system: %+v, %v", got, err)
	}
}

func TestAMethodRequiresThePluginThatGivesItsWayWhereTheMachineLacksIt(t *testing.T) {
	plugins := map[string]plugin.Manifest{
		"@spwn/homebrew": {App: &plugin.App{Installs: []string{"cask"}}},
		"@spwn/bun":      {App: &plugin.App{Installs: []string{"bun"}}},
		"tool":           {App: &tool},
	}
	cask, _ := domain.Choose("tool", tool, mac)
	if got := domain.Brings(cask, mac, plugins); !slices.Equal(got, []string{"@spwn/homebrew"}) {
		t.Errorf("a cask on a Mac without Homebrew: %q", got)
	}
	if got := domain.Brings(cask, domain.System{OS: "macos", Ways: []string{"cask"}}, plugins); len(got) != 0 {
		t.Errorf("a cask on a Mac with Homebrew: %q", got)
	}
	apt, _ := domain.Choose("tool", tool, ubuntu)
	if got := domain.Brings(apt, ubuntu, plugins); len(got) != 0 {
		t.Errorf("apt on Ubuntu: %q", got)
	}
}

// value: whether the fake Ubuntu holds a name apt installs, read as dpkg-query says it.
func held(t *testing.T, machine *systems.Machine) func(string) bool {
	return func(pkg string) bool {
		answer, err := machine.Run([]string{"dpkg-query", "--show", "--showformat=${Version}\\n", pkg}, "")
		if err != nil {
			t.Fatal(err)
		}
		return answer.Exit == 0
	}
}

// invariant: the record is begun from what dpkg-query reads of the machine: git, which the image of Ubuntu holds, is
// the owner's, and the install added only what it did not hold.
func TestAnInstallRecordsOnlyWhatTheMachineDidNotHold(t *testing.T) {
	machine := systems.Ubuntu().Boot(nil)
	record := domain.Begin("tool", []string{"git", "tool"}, held(t, machine))
	if !slices.Equal(record.Names, []string{"git", "tool"}) || !slices.Equal(record.Added, []string{"tool"}) {
		t.Errorf("got %+v", record)
	}
	if owned := domain.Begin("git", []string{"git"}, held(t, machine)); len(domain.Removal(owned, nil)) != 0 {
		t.Errorf("removing a plugin whose name the owner held before takes %q", domain.Removal(owned, nil))
	}
}

func TestARemovalKeepsWhatAnotherAppStillHolds(t *testing.T) {
	tool := domain.Record{Plugin: "tool", Names: []string{"tool", "libtool"}, Added: []string{"tool", "libtool"}}
	other := domain.Record{Plugin: "other", Names: []string{"other", "libtool"}, Added: []string{"other"}}
	if got := domain.Removal(tool, []domain.Record{tool, other}); !slices.Equal(got, []string{"tool"}) {
		t.Errorf("got %q", got)
	}
	if got := domain.Removal(tool, nil); !slices.Equal(got, []string{"tool", "libtool"}) {
		t.Errorf("alone: got %q", got)
	}
}

func TestARecordIsKeptUnlessTheRunFailedWholeUninterrupted(t *testing.T) {
	for _, c := range []struct {
		failed, interrupted, kept bool
	}{
		{false, false, true},
		{true, false, false},
		{true, true, true},
		{false, true, true},
	} {
		if got := domain.Settled(c.failed, c.interrupted); got != c.kept {
			t.Errorf("failed %v, interrupted %v: kept %v", c.failed, c.interrupted, got)
		}
	}
}
