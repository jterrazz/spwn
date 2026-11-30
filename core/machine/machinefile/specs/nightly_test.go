package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/specs/systems"
)

// invariant: the nightly update runs only at a beat of the engine, told the time: setting the hour runs nothing, each
// night that comes runs the plan of the followed file once, nights missed while the engine was not running are run
// once at the next beat, and a machine with no hour, or one whose hour was stopped, runs nothing.
func TestTheNightlyUpdateTakesEachNightOnceAtABeat(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("words: [hello]\n"), 0o644)
	part := machinefile.Compose(project, []extension.Key{words}, nil)
	dev := extensiontest.NewMachine("dev", part).On(systems.Ubuntu().With(say()))
	nightly := part.Jobs[slices.IndexFunc(part.Jobs, func(j extension.Job) bool { return j.Name == "nightly" })]
	beat := func(at string) []string {
		t.Helper()
		when, err := time.Parse(time.DateTime, at)
		if err != nil {
			t.Fatal(err)
		}
		before := len(dev.Ran)
		if err := nightly.Run(context.Background(), dev, when); err != nil {
			t.Fatalf("the beat at %s: %v", at, err)
		}
		return dev.Ran[before:]
	}
	if ran := beat("2026-12-01 03:30:00"); len(ran) > 0 {
		t.Errorf("a machine that follows no file ran %q", ran)
	}
	if _, _, refused := dev.Command("machinefile", "follow", "--on", "dev", "Machinefile", "--nightly", "03:00"); refused != "" {
		t.Fatal(refused)
	}
	for _, c := range []struct {
		at  string
		ran []string
	}{
		{"2026-12-01 15:00:00", nil},
		{"2026-12-02 02:59:00", nil},
		{"2026-12-02 03:00:00", []string{"say hello"}},
		{"2026-12-02 03:30:00", nil},
		{"2026-12-05 10:00:00", []string{"say hello"}},
		{"2026-12-05 11:00:00", nil},
	} {
		if ran := beat(c.at); !slices.Equal(ran, c.ran) {
			t.Errorf("the beat at %s ran %q, want %q", c.at, ran, c.ran)
		}
	}
	if _, _, refused := dev.Command("machinefile", "follow", "--on", "dev", "Machinefile", "--no-nightly"); refused != "" {
		t.Fatal(refused)
	}
	if ran := beat("2026-12-07 04:00:00"); len(ran) > 0 {
		t.Errorf("a stopped nightly update ran %q", ran)
	}
}

// invariant: a night is written before it runs, so a night whose step fails is not run again at the beats after it,
// and the next night runs as any other.
func TestANightThatFailsIsNotRunAgain(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("chores: shout\n"), 0o644)
	part := machinefile.Compose(project, []extension.Key{chores}, nil)
	dev := extensiontest.NewMachine("dev", part).On(systems.Ubuntu().With(say()))
	if _, _, refused := dev.Command("machinefile", "follow", "--on", "dev", "Machinefile", "--nightly", "03:00"); refused != "" {
		t.Fatal(refused)
	}
	nightly := part.Jobs[0]
	for _, c := range []struct {
		at  time.Time
		ran []string
	}{
		{time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC), nil},
		{time.Date(2026, 12, 2, 3, 0, 0, 0, time.UTC), []string{"say shout"}},
		{time.Date(2026, 12, 2, 3, 30, 0, 0, time.UTC), nil},
		{time.Date(2026, 12, 2, 9, 0, 0, 0, time.UTC), nil},
		{time.Date(2026, 12, 3, 3, 0, 0, 0, time.UTC), []string{"say shout"}},
	} {
		before := len(dev.Ran)
		_ = nightly.Run(context.Background(), dev, c.at)
		if ran := dev.Ran[before:]; !slices.Equal(ran, c.ran) {
			t.Errorf("the beat at %s ran %q, want %q", c.at, ran, c.ran)
		}
	}
}

// invariant: a night whose plan holds an admin step runs none of its steps: nobody is there to give the rights.
func TestANightWithAnAdminStepRunsNothing(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("greeting: hello\nadmin: git\n"), 0o644)
	part := machinefile.Compose(project, []extension.Key{greeting, admin}, (&held{}).port)
	dev := extensiontest.NewMachine("dev", part).On(systems.Ubuntu().With(say()))
	if _, _, refused := dev.Command("machinefile", "follow", "--on", "dev", "Machinefile", "--nightly", "03:00"); refused != "" {
		t.Fatal(refused)
	}
	nightly := part.Jobs[0]
	_ = nightly.Run(context.Background(), dev, time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC))
	err := nightly.Run(context.Background(), dev, time.Date(2026, 12, 2, 3, 0, 0, 0, time.UTC))
	if err == nil || !strings.HasPrefix(err.Error(), "machinefile.night-refused: Machinefile on dev") || len(dev.Ran) > 0 {
		t.Errorf("a night with an admin step: %v; ran %q", err, dev.Ran)
	}
}
