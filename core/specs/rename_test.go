package specs_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"
	"time"

	"spwn.sh/core"
	"spwn.sh/core/engine/engine"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
)

// value: the id a need this Mac read has, drawn as the needs draw it: from the Mac, the machine, the check and what it
// says.
func needID(machine, check, says string) string {
	sum := sha256.Sum256([]byte(strings.Join([]string{extension.ThisMac, machine, check, says}, "\x00")))
	return hex.EncodeToString(sum[:4])
}

// invariant: a machine renamed leaves no row of the memory that names it by its old name, in a key or in a document,
// through every store the program carries: its record, the installs of its plugins, the switches its owner turned, the
// needs cleared of it, the grants of the vault, and each history; each moves to the new name, so a machine made later
// under the old name inherits none of them. The rows of another machine stay as they were.
func TestARenameLeavesNoRowOfTheOldName(t *testing.T) {
	ctx := context.Background()
	const history = "example.greetings"
	shelf := record.InProcess()
	made := `"image":"base","system":"linux","made":"2026-11-30T00:00:00Z"`
	install := `"plugin":"git","way":"apt","names":["git"],"added":["git"],"source":"sha256:` + strings.Repeat("0", 64) + `"`
	seeded := []record.Row{
		{Store: "machine.machines", Key: "dev", Document: []byte(`{"kind":"machine-record","name":"dev",` + made + `}`)},
		{Store: "machine.machines", Key: "lab", Document: []byte(`{"kind":"machine-record","name":"lab",` + made + `}`)},
		{Store: "plugins.installs", Key: "git on dev", Document: []byte(`{"kind":"install","machine":"dev",` + install + `}`)},
		{Store: "plugins.installs", Key: "git on lab", Document: []byte(`{"kind":"install","machine":"lab",` + install + `}`)},
		{Store: "extensions.switches", Key: "dev/example", Document: []byte(`{"kind":"switch","on":false}`)},
		{Store: "extensions.switches", Key: "lab/example", Document: []byte(`{"kind":"switch","on":false}`)},
		{Store: "findings.cleared", Key: needID("dev", "example.check", "it is down"), Document: []byte(`{"kind":"clearance","says":"it is down","from":"This Mac","machine":"dev","check":"example.check"}`)},
		{Store: "findings.cleared", Key: needID("lab", "example.check", "it is down"), Document: []byte(`{"kind":"clearance","says":"it is down","from":"This Mac","machine":"lab","check":"example.check"}`)},
		{Store: "vault.book", Key: "book", Document: []byte(`{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["dev","lab"]}]}`)},
		{Store: history, Key: "dev", Document: []byte(`{"kind":"history","documents":["hello"]}`)},
		{Store: history, Key: "lab", Document: []byte(`{"kind":"history","documents":["hello"]}`)},
	}
	for _, row := range seeded {
		shelf.Plant(row.Store, row.Key, row.Document)
	}
	technology := hypervisorfake.New(guests.Guest{Name: "dev"}, guests.Guest{Name: "lab"})
	open := func(context.Context) (guests.Hypervisor, error) {
		return hypervisorfake.Hypervisor{Technology: technology}, nil
	}
	clock := func() time.Time { return time.Date(2026, 11, 30, 0, 0, 0, 0, time.UTC) }
	fleet := machine.Own(open, shelf, clock, nil, nil, nil, nil, nil, nil, nil, nil).Carrying(core.Carried(engine.Reach{Carries: engine.Carried([]string{history})}))
	router := &call.Router{}
	router.List(fleet.Calls...)
	if _, err := call.Ask(ctx, router, machines.Edit, machines.EditInput{Machine: "dev", Name: "box"}); err != nil {
		t.Fatalf("edit --name box = %v", err)
	}
	rows, err := shelf.All(ctx)
	if err != nil {
		t.Fatal(err)
	}
	named := map[string]int{}
	for _, row := range rows {
		if strings.Contains(row.Key, "dev") || bytes.Contains(row.Document, []byte(`"dev"`)) {
			t.Errorf("%s/%s = %s still names dev", row.Store, row.Key, row.Document)
		}
		for _, name := range []string{"box", "lab"} {
			if row.Key == name || strings.HasSuffix(row.Key, " on "+name) || strings.HasPrefix(row.Key, name+"/") || bytes.Contains(row.Document, []byte(`"`+name+`"`)) {
				named[name]++
			}
		}
		if row.Store == "findings.cleared" && bytes.Contains(row.Document, []byte(`"box"`)) && row.Key != needID("box", "example.check", "it is down") {
			t.Errorf("the clear of box is kept under %s; want the id the need has under box", row.Key)
		}
	}
	if named["box"] != 6 || named["lab"] != 6 {
		t.Errorf("rows naming box = %d, lab = %d; want 6 each: a record, an install, a switch, a clear, the vault's book and a history", named["box"], named["lab"])
	}
}
