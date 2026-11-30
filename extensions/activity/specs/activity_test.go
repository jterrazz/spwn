package specs_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity"
	"spwn.sh/extensions/activity/contract"
	"spwn.sh/extensions/activity/internal/application"
	"spwn.sh/extensions/activity/specs/fake"
)

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, activity.Extension())
}

var noon = time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)

// value: a machine held in memory with two processors, whose load is the one given.
func loaded(machine *extensiontest.Machine, load string) *extensiontest.Machine {
	return machine.Answer(load+" 0.00 0.00 1/100 999\n", 0, "cat", "/proc/loadavg").Answer("2\n", 0, "nproc")
}

// invariant: every declared outcome of the call, once, through the command the core derives, after the job of the
// extension ran on a clock held in memory: three beats a half minute apart keep two samples, since one a minute is
// due. The streams are exact.
func TestEveryDeclaredOutcomeOfActivity(t *testing.T) {
	ctx := context.Background()
	e := activity.Extension()
	dev := loaded(extensiontest.NewMachine("dev", e), "1.00")
	for i, load := range []string{"1.00", "4.00", "1.60"} {
		if err := e.Jobs[0].Run(ctx, loaded(dev, load), noon.Add(time.Duration(i)*30*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	if len(dev.Ran) != 4 {
		t.Errorf("three beats, one of them before a sample was due: the machine ran %q", dev.Ran)
	}
	idle := extensiontest.NewMachine("idle", e)
	torn := extensiontest.NewMachine("torn", e)
	if err := torn.Remember(ctx, contract.Samples, json.RawMessage(`{"at":"noon","load":3}`)); err != nil {
		t.Fatal(err)
	}
	outcomes := []struct {
		call    string
		outcome string
		on      *extensiontest.Machine
		args    []string
		exit    int
		stdout  string
		stderr  string
	}{
		{"activity.show", "done", dev, []string{"activity", "show", "dev"}, 0,
			"machine: dev\nnow: 80\npeak: 80\nmean: 65\n2026-11-29T12:00:00Z  50\n2026-11-29T12:01:00Z  80\n", ""},
		{"activity.show", "done, as a document", dev, []string{"activity", "show", "dev", "--json"}, 0,
			`{"data":{"machine":"dev","now":80,"peak":80,"mean":65,"samples":[{"at":"2026-11-29T12:00:00Z","busy":50},{"at":"2026-11-29T12:01:00Z","busy":80}]},"citation":null}` + "\n", ""},
		{"activity.show", "done, before any sample", idle, []string{"activity", "show", "idle", "--json"}, 0,
			`{"data":{"machine":"idle","now":0,"peak":0,"mean":0,"samples":[]},"citation":null}` + "\n", ""},
		{"activity.show", "activity.unreadable", torn, []string{"activity", "show", "torn"}, 1, "",
			"the samples kept of the machine could not be read: torn: samples: json: unknown field \"load\"\n  repair: run it again, and report it if it stays unread: what was kept is not what this build keeps\n"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, stdout, stderr := o.on.Command(o.args...)
		if exit != o.exit || stdout != o.stdout || stderr != o.stderr {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, stdout, o.stdout, stderr, o.stderr)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, bound := range e.Calls {
		meta := bound(nil).Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

var configured = extension.Extension{
	Name:          "activity",
	Histories:     []extension.History{{Name: contract.Samples, Keeps: 4}},
	Configuration: extension.Configured[contract.Configuration]("How activity is sampled on this host."),
}

// invariant: the use cases are proved with the fake in the place of the meter and the time told by the proof: the
// sampler follows the seconds its configuration names, the history keeps no more than it declares, the check finds
// three samples in a row over the configured limit, and the line of its page says the last sample and the peak.
func TestTheSamplerTheCheckAndTheBriefReadTheSameHistory(t *testing.T) {
	ctx := context.Background()
	meter := fake.Meter{}
	work := application.Work{Meter: meter}
	dev := extensiontest.NewMachine("dev", configured).Configure("every", "10")
	if line, err := work.Brief(ctx, dev); err != nil || line != "not sampled yet" {
		t.Errorf("before any sample: got %q, %v", line, err)
	}
	beats := []struct {
		second int
		busy   int
	}{{0, 20}, {5, 99}, {10, 95}, {20, 96}, {29, 99}, {30, 97}, {40, 120}}
	for _, beat := range beats {
		meter["dev"] = beat.busy
		if err := work.Sample(ctx, dev, noon.Add(time.Duration(beat.second)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	read, err := work.Read(ctx, dev, contract.NoInput{})
	want := []contract.Sample{{At: "2026-11-29T12:00:10Z", Busy: 95}, {At: "2026-11-29T12:00:20Z", Busy: 96}, {At: "2026-11-29T12:00:30Z", Busy: 97}, {At: "2026-11-29T12:00:40Z", Busy: 120}}
	if err != nil || len(read.Samples) != len(want) || read.Now != 120 || read.Peak != 120 || read.Mean != 102 {
		t.Fatalf("seven beats, five of them due, four kept: got %+v, %v", read, err)
	}
	for i, sample := range read.Samples {
		if sample != want[i] {
			t.Errorf("sample %d: got %+v, want %+v", i, sample, want[i])
		}
	}
	found, err := work.Overloaded(ctx, dev)
	finding := extension.Finding{Says: "dev is overloaded: its last 3 samples keep more than 90% of its processors busy", Repair: "run `activity show dev`, then stop what works too hard on it"}
	if err != nil || len(found) != 1 || found[0] != finding {
		t.Errorf("three samples in a row over the default limit: got %+v, %v", found, err)
	}
	if found, err := work.Overloaded(ctx, dev.Configure("overloaded", "96")); err != nil || len(found) != 0 {
		t.Errorf("the same samples, configured to warn over 96: got %+v, %v", found, err)
	}
	if line, err := work.Brief(ctx, dev); err != nil || line != "120% busy, 120% at its peak" {
		t.Errorf("the line: got %q, %v", line, err)
	}
	delete(meter, "dev")
	if err := work.Sample(ctx, dev, noon.Add(time.Minute)); err == nil {
		t.Error("a machine that does not say how busy it is was sampled")
	}
}
