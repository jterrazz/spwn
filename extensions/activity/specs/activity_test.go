package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity"
	"spwn.sh/extensions/activity/contract"
	"spwn.sh/extensions/activity/internal/application"
	"spwn.sh/extensions/activity/internal/domain"
	"spwn.sh/extensions/activity/specs/fake"
	"spwn.sh/specs/systems"
)

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, activity.Extension())
}

var noon = time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)

// value: Ubuntu, its kernel reporting that load on its two processors, and that much written and received since it
// started.
func ubuntu(load float64, written, received int64) systems.System {
	system := systems.Ubuntu()
	system.Ground.Hardware.Load = [3]float64{load, 0, 0}
	system.Ground.Hardware.Written, system.Ground.Hardware.Received = written, received
	return system
}

// value: a sample of Ubuntu as its ground holds it, taken at that second after noon, that busy, having written and
// received that much.
func linux(second, busy int, written, received int64) string {
	return fmt.Sprintf(`{"at":"%s","system":"linux","busy":%d,"memory":{"used":897101824,"total":4118327296},"disk":{"used":4978831360,"total":31025332224},"written":%d,"received":%d}`,
		noon.Add(time.Duration(second)*time.Second).Format(time.RFC3339), busy, written, received)
}

// value: what the disks of the Ubuntu of the proofs wrote and its network received by each beat: 12 MB/s and
// 2.1 MB/s over the first minute, 2 MB/s and 0.5 MB/s over the nine after it.
var (
	wrote    = map[int]int64{0: 2147483648, 30: 2147483648, 60: 2867483648, 600: 3947483648}
	received = map[int]int64{0: 734003200, 30: 734003200, 60: 860003200, 600: 1130003200}
)

const ubuntuNow = `"memory":{"used":897101824,"total":4118327296},"disk":{"used":4978831360,"total":31025332224}`

// invariant: every declared outcome of the call, once, through the command the core derives, after the job of the
// extension ran on a clock held in memory and machines on the fake systems: four beats keep three samples, since one
// a minute is due, the rates are taken between two samples in a row, a Mac is read by its own programs, this Mac as
// any Mac, and a machine that answers nothing leaves a gap. The streams are exact.
func TestEveryDeclaredOutcomeOfActivity(t *testing.T) {
	ctx := context.Background()
	e := activity.Extension()
	dev := extensiontest.NewMachine("dev", e)
	for _, beat := range []struct {
		second int
		load   float64
	}{{0, 1.00}, {30, 4.00}, {60, 1.60}, {600, 0.40}} {
		if err := e.Jobs[0].Run(ctx, dev.On(ubuntu(beat.load, wrote[beat.second], received[beat.second])), noon.Add(time.Duration(beat.second)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	if len(dev.Ran) != 21 {
		t.Errorf("four beats, one of them before a sample was due, seven programs a reading: the machine ran %q", dev.Ran)
	}
	mac := extensiontest.NewMachine("mac", e).On(systems.MacOS())
	here := extensiontest.NewMachine(extension.ThisMac, e).On(systems.MacOS())
	if err := e.Jobs[0].Run(ctx, here, noon); err != nil {
		t.Fatal(err)
	}
	if err := e.Jobs[0].Run(ctx, mac, noon); err != nil {
		t.Fatal(err)
	}
	gone := extensiontest.NewMachine("gone", e).Unplug()
	if err := e.Jobs[0].Run(ctx, gone, noon); err == nil {
		t.Error("a machine that answers nothing was read")
	}
	idle := extensiontest.NewMachine("idle", e)
	torn := extensiontest.NewMachine("torn", e)
	if err := torn.Remember(ctx, contract.Samples, json.RawMessage(`{"at":"noon","load":3}`)); err != nil {
		t.Fatal(err)
	}
	outcomes := []struct {
		call     string
		outcome  string
		on       *extensiontest.Machine
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"activity.show", "done", dev, []string{"activity", "show", "--on", "dev"}, 0,
			`{"machine":"dev","span":"6m","system":"linux","now":20,"peak":20,"mean":20,` + ubuntuNow + `,"samples":[` + linux(600, 20, wrote[600], received[600]) + `],"rates":[]}` + "\n", ""},
		{"activity.show", "done, over an hour", dev, []string{"activity", "show", "--on", "dev", "--span", "1h"}, 0,
			`{"machine":"dev","span":"1h","system":"linux","now":20,"peak":80,"mean":50,` + ubuntuNow + `,"written":2,"received":0.5,"samples":[` +
				linux(0, 50, wrote[0], received[0]) + "," + linux(60, 80, wrote[60], received[60]) + "," + linux(600, 20, wrote[600], received[600]) + `],` +
				`"rates":[{"at":"2026-11-29T12:01:00Z","written":12,"received":2.1},{"at":"2026-11-29T12:10:00Z","written":2,"received":0.5}]}` + "\n", ""},
		{"activity.show", "done, on a Mac", mac, []string{"activity", "show", "--on", "mac"}, 0,
			`{"machine":"mac","span":"6m","system":"macos","now":20,"peak":20,"mean":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"samples":[` +
				`{"at":"2026-11-29T12:00:00Z","system":"macos","busy":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"written":8589934592,"received":1073741824}],"rates":[]}` + "\n", ""},
		{"activity.show", "done, on this Mac", here, []string{"activity", "show", "--on", extension.ThisMac}, 0,
			`{"machine":"This Mac","span":"6m","system":"macos","now":20,"peak":20,"mean":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"samples":[` +
				`{"at":"2026-11-29T12:00:00Z","system":"macos","busy":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"written":8589934592,"received":1073741824}],"rates":[]}` + "\n", ""},
		{"activity.show", "done, with a gap and no figure", gone, []string{"activity", "show", "--on", "gone"}, 0,
			`{"machine":"gone","span":"6m","samples":[{"at":"2026-11-29T12:00:00Z","unread":"` + "`uname -s`" + ` did not answer: the machine does not answer"}],"rates":[]}` + "\n", ""},
		{"activity.show", "done, before any sample", idle, []string{"activity", "show", "--on", "idle"}, 0,
			`{"machine":"idle","span":"6m","samples":[],"rates":[]}` + "\n", ""},
		{"activity.show", "activity.unreadable", torn, []string{"activity", "show", "--on", "torn"}, 1, "", `activity.unreadable: torn: samples: json: unknown field "load"`},
		{"activity.show", "activity.unknown-span", dev, []string{"activity", "show", "--on", "dev", "--span", "2d"}, 2, "", `activity.unknown-span: 2d: the spans are [6m 1h 24h]`},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := o.on.Command(o.args...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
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

// value: the document of the page of a machine, drawn from what `activity.show` answered over the span, after
// checking that the reading ran no program and that the document is sound and fits its pattern.
func page(t *testing.T, e extension.Extension, machine *extensiontest.Machine, span string) string {
	t.Helper()
	ctx := context.Background()
	ran := len(machine.Ran)
	answered, err := e.Calls[0](machine).Invoke(ctx, json.RawMessage(`{"span":"`+span+`"}`), nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(machine.Ran) != ran {
		t.Errorf("the reading ran %q", machine.Ran[ran:])
	}
	written, _ := json.Marshal(answered)
	document, err := e.Pages[0].Blocks(written)
	if err != nil {
		t.Fatal(err)
	}
	if err := document.Sound(); err != nil {
		t.Error(err)
	}
	if err := document.Fits(e.Pages[0].Pattern); err != nil {
		t.Error(err)
	}
	drawn, _ := json.Marshal(document)
	return string(drawn)
}

// invariant: the page is the document the desktop's Activity page draws, in the demo's shape, from what
// `activity.show` answered and nothing else: four tiles, CPU and memory with their series, the disk and the network
// in megabytes a second with the series of their rates; the machine's row, which opens its place; no process; the
// span picked. A reading never runs a program: the page is drawn from what was kept.
func TestThePageIsTheDocumentTheDesktopDraws(t *testing.T) {
	ctx := context.Background()
	e := activity.Extension()
	dev := extensiontest.NewMachine("dev", e)
	for _, beat := range []struct {
		second int
		load   float64
	}{{0, 1.00}, {60, 1.60}, {600, 0.40}} {
		if err := e.Jobs[0].Run(ctx, dev.On(ubuntu(beat.load, wrote[beat.second], received[beat.second])), noon.Add(time.Duration(beat.second)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	want := `{"blocks":[` +
		`{"kind":"tiles","tiles":[` +
		`{"line":"","reads":{"kind":"amount","amount":{"unit":"percent","value":20}},"series":{"ceiling":100,"measure":1,"points":[50,80,20]},"title":"CPU"},` +
		`{"line":"","reads":{"kind":"amount","amount":{"of":3.8,"unit":"GB","value":0.8}},"series":{"ceiling":3.8,"measure":2,"points":[0.8,0.8,0.8]},"title":"Memory"},` +
		`{"line":"","reads":{"kind":"amount","amount":{"note":"written","unit":"MB/s","value":2}},"series":{"ceiling":12,"measure":3,"points":[12,2]},"title":"Disk"},` +
		`{"line":"","reads":{"kind":"amount","amount":{"note":"in","unit":"MB/s","value":0.5}},"series":{"ceiling":3,"measure":4,"points":[2.1,0.5]},"title":"Network"}]},` +
		`{"kind":"table","columns":["Machine","Kind","CPU","Memory","State"],"none":"No Mac is listed.","rows":[[` +
		`{"kind":"named","label":"dev","mark":"blue","nested":true,"opens":"machine/dev"},` +
		`{"kind":"text","quiet":true,"text":"Linux workspace · on This Mac"},` +
		`{"kind":"spark","amount":{"unit":"percent","value":20},"series":{"ceiling":100,"measure":1,"points":[50,80,20]}},` +
		`{"kind":"meter","amount":{"of":3.8,"unit":"GB","value":0.8},"measure":2},` +
		`{"kind":"badge","text":"Running","tone":"ok"}]],"title":"By machine"},` +
		`{"kind":"table","columns":["Process","Machine","CPU","Memory"],"none":"No process is listed.","rows":[],"title":"Busiest"}],` +
		`"none":"What a machine reports appears here as soon as it does.","says":"dev · last 1 h",` +
		`"span":{"options":[{"id":"6m","label":"6 min"},{"id":"1h","label":"1 h"},{"id":"24h","label":"24 h"}],"picked":"1h"}}`
	if drawn := page(t, e, dev, "1h"); drawn != want {
		t.Errorf("got  %s\nwant %s", drawn, want)
	}
}

// invariant: this Mac's row is the computer itself, as the demo draws it: marked a Mac, at the top of the tree, online,
// and opening its own place; with one sample, the disk and the network have no rate yet and say so.
func TestThisMacIsDrawnAsTheComputerItself(t *testing.T) {
	e := activity.Extension()
	here := extensiontest.NewMachine(extension.ThisMac, e).On(systems.MacOS())
	if err := e.Jobs[0].Run(context.Background(), here, noon); err != nil {
		t.Fatal(err)
	}
	drawn := page(t, e, here, "6m")
	for _, want := range []string{
		`{"line":"","reads":{"kind":"said","words":"Not read"},"title":"Disk"}`,
		`{"line":"","reads":{"kind":"said","words":"Not read"},"title":"Network"}`,
		`[{"kind":"named","label":"This Mac","mark":"mac","nested":false,"opens":"machine/This Mac"},{"kind":"text","quiet":true,"text":"This Mac · macOS"},`,
		`{"kind":"badge","text":"Online","tone":"ok"}]]`,
	} {
		if !strings.Contains(drawn, want) {
			t.Errorf("the page of this Mac holds no %s:\n%s", want, drawn)
		}
	}
}

var configured = extension.Extension{
	Name:          "activity",
	Histories:     []extension.History{{Name: contract.Samples, Description: "The samples of a machine's activity, the newest last.", Keeps: 4}},
	Configuration: extension.Configured[contract.Configuration]("How activity is sampled on this host."),
}

// invariant: the use cases are proved with the fake in the place of the meter and the time told by the proof: the
// sampler follows the seconds its configuration names, the history keeps no more than it declares, the check finds
// three samples read in a row over the configured limit, the line of its page says the last sample and the peak, and a
// machine that says nothing leaves a gap the line and the check read as such.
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
		meter["dev"] = domain.Reading{System: domain.Linux, Busy: beat.busy, Memory: domain.Size{Used: 1, Total: 2}, Disk: domain.Size{Used: 3, Total: 4}}
		if err := work.Sample(ctx, dev, noon.Add(time.Duration(beat.second)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	read, err := work.Read(ctx, dev, contract.Shown{})
	want := []int{95, 96, 97, 120}
	if err != nil || len(read.Samples) != len(want) || *read.Now != 120 || *read.Peak != 120 || *read.Mean != 102 {
		t.Fatalf("seven beats, five of them due, four kept: got %+v, %v", read, err)
	}
	for i, sample := range read.Samples {
		if *sample.Busy != want[i] || sample.At != noon.Add(time.Duration(10*(i+1))*time.Second).Format(time.RFC3339) {
			t.Errorf("sample %d: got %+v, want %d%%", i, sample, want[i])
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
	if err := work.Sample(ctx, dev.Configure("overloaded", "90"), noon.Add(time.Minute)); err == nil {
		t.Error("a machine that says nothing of its work was sampled")
	}
	if line, err := work.Brief(ctx, dev); err != nil || line != "not read: the machine says nothing of its work" {
		t.Errorf("after a gap, the line: got %q, %v", line, err)
	}
	if found, err := work.Overloaded(ctx, dev); err != nil || len(found) != 0 {
		t.Errorf("a gap breaks the streak: got %+v, %v", found, err)
	}
	flat := extensiontest.NewMachine("flat", configured)
	meter["flat"] = domain.Reading{System: domain.Linux, Busy: 40, Memory: domain.Size{Used: 1, Total: 2}, Disk: domain.Size{Used: 3, Total: 4}}
	if err := work.Sample(ctx, flat, noon); err != nil {
		t.Fatal(err)
	}
	if err := work.Sample(ctx, flat, noon.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if line, err := work.Brief(ctx, flat); err != nil || line != "40% busy" {
		t.Errorf("a flat line names no peak: got %q, %v", line, err)
	}
}

// value: a meter whose machine answers with words a tool wrote.
type refusing struct{ says string }

func (r refusing) Read(context.Context, extension.Machine) (domain.Reading, error) {
	return domain.Reading{}, errors.New(r.says)
}

// invariant: the gap a machine leaves keeps why it was not read screened, so its words and the line that reads them
// hold no secret a tool wrote.
func TestAGapKeepsNoSecretOfWhy(t *testing.T) {
	ctx := context.Background()
	token := "g" + "hp_" + strings.Repeat("A1b2C3d4E5", 4)
	work := application.Work{Meter: refusing{says: "the registry refused " + token}}
	dev := extensiontest.NewMachine("dev", configured)
	if err := work.Sample(ctx, dev, noon); err == nil {
		t.Fatal("a machine that refused was sampled")
	}
	read, err := work.Read(ctx, dev, contract.Shown{})
	if err != nil || len(read.Samples) != 1 || read.Samples[0].Unread != "the registry refused withheld" {
		t.Errorf("the gap: got %+v, %v", read.Samples, err)
	}
	if line, err := work.Brief(ctx, dev); err != nil || strings.Contains(line, token) {
		t.Errorf("the line: got %q, %v", line, err)
	}
}
