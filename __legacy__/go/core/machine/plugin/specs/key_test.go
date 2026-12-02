package specs_test

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/machine/plugin"
	"spwn.sh/core/machine/plugin/contract"
)

// value: the key `plugins` as a Machinefile carries it out: one plan prepared, the rights asked once for every admin
// step of it, then the act it prepared, handed that one authorization, on the owner's word.
func applied(t *testing.T, dev *extensiontest.Machine, port *root, part extension.Extension, wanted string, gone ...string) (extension.Prepared, []extension.Carried, error) {
	t.Helper()
	if len(part.Keys) != 1 || part.Keys[0].Name != "plugins" || part.Keys[0].Prepare == nil {
		t.Fatalf("the brick gives no key `plugins` that carries out its own steps")
	}
	ctx := context.Background()
	var raw json.RawMessage
	if wanted != "" {
		raw = json.RawMessage(wanted)
	}
	prepared, err := part.Keys[0].Prepare(ctx, dev, raw, gone)
	if err != nil {
		return prepared, nil, err
	}
	steps := slices.Clone(prepared.Steps)
	for _, removal := range prepared.Removes {
		steps = append(steps, removal.Steps...)
	}
	var admin []system.Admin
	for _, step := range steps {
		if step.Root() {
			admin = append(admin, system.Admin{Does: step.Does(), Command: system.Command{Program: step.Run()[0], Args: step.Run()[1:]}})
		}
	}
	var authorized system.Authorized
	if len(admin) > 0 {
		if authorized, err = port.Authorize(ctx, admin); err != nil {
			return prepared, nil, err
		}
	}
	carried, err := prepared.Carry(confirmation.Given(ctx), func(ctx context.Context, step extension.Step) (extension.Ran, error) {
		if port.first == nil {
			port.first = maps.Clone(port.shelf.rows)
		}
		ran, err := authorized.Run(ctx, system.Command{Program: step.Run()[0], Args: step.Run()[1:]})
		return extension.Ran{Output: ran.Output, Exit: ran.Exit}, err
	})
	return prepared, carried, err
}

// invariant: the key `plugins` installs through the path of `plugins install` alone: its record is written before
// the manager runs, begun from what the machine held, and read again after; its admin steps run through the one
// authorization the Machinefile holds, and the brick asks root for nothing of its own.
func TestTheKeyInstallsThroughThePathOfAnInstall(t *testing.T) {
	dev, held, port, part := benched(t)
	prepared, carried, err := applied(t, dev, port, part, `["tool"]`)
	if err != nil {
		t.Fatalf("the key: %v", err)
	}
	if len(prepared.Steps) != 3 || len(carried) != 3 || carried[0].Does != prepared.Steps[0].Does() {
		t.Errorf("planned %d steps, carried %+v", len(prepared.Steps), carried)
	}
	if len(port.seen) != 1 {
		t.Fatalf("root was asked %d times, want once, by the Machinefile", len(port.seen))
	}
	var before contract.Install
	if err := json.Unmarshal(port.first[plugin.Store.Name+"\x00tool on dev"], &before); err != nil {
		t.Errorf("no record was written before the manager ran: %v", err)
	}
	if !slices.Equal(before.Added, []string{"tool", "tool-data"}) {
		t.Errorf("before the manager ran, the record added %q", before.Added)
	}
	after, found := held.record(t, "tool")
	if !found || !slices.Equal(after.Added, []string{"tool"}) || !strings.HasPrefix(after.Source, "sha256:") {
		t.Errorf("after the manager ran, the record is %+v (found %v)", after, found)
	}
	if again, _, err := applied(t, dev, port, part, `["tool"]`); err != nil || len(again.Steps) != 0 {
		t.Errorf("a plugin recorded with the app it ran plans %d steps, %v", len(again.Steps), err)
	}
}

// invariant: a plugin whose app changed since its install refuses the whole plan of the key before anything runs: the
// file never names it again, the owner does, with `plugins install --confirm`, and the key then plans nothing.
func TestTheKeyRefusesAChangedSourceUntilItIsNamedAgain(t *testing.T) {
	dev, _, port, part := benched(t)
	if _, _, err := applied(t, dev, port, part, `["tool"]`); err != nil {
		t.Fatalf("the first apply: %v", err)
	}
	port.library["tool"] = strings.Replace(port.library["tool"], "app:\n", "app:\n    needs: [sudo]\n", 1)
	ran := len(port.ran)
	if _, _, err := applied(t, dev, port, part, `["tool"]`); err == nil || err.Error() != "plugins.source-changed: tool" {
		t.Errorf("a changed source through the key: %v", err)
	}
	if len(port.ran) != ran || len(port.asked) != 1 {
		t.Errorf("a refused plan ran %q, asked root %d times", port.ran[ran:], len(port.asked))
	}
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 {
		t.Fatalf("named again: %s", refused)
	}
	if prepared, _, err := applied(t, dev, port, part, `["tool"]`); err != nil || len(prepared.Steps) != 0 {
		t.Errorf("once named again, the key plans %d steps, %v", len(prepared.Steps), err)
	}
}

// invariant: asked to take back, the key takes back only a plugin a record of the machine holds, and of it only what
// the record says its install added: git, the owner's, stays; a plugin another program installed, which no record
// holds, is never taken; and a plugin the file still wants requires is kept.
func TestTheKeyTakesBackOnlyWhatTheInstallRecordHolds(t *testing.T) {
	dev, held, port, part := benched(t)
	port.library["needs-tool"] = "kind: plugin\nsummary: 'Needs the tool.'\nrequires: [tool]\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n"
	port.hold("plain", true)
	simulates(dev, "tool")
	if _, _, err := applied(t, dev, port, part, `["tool"]`); err != nil {
		t.Fatalf("the first apply: %v", err)
	}
	if kept, _, err := applied(t, dev, port, part, `["needs-tool"]`, "tool"); err != nil || len(kept.Removes) != 0 {
		t.Errorf("a plugin the file still requires: removals %+v, %v", kept.Removes, err)
	}
	prepared, _, err := applied(t, dev, port, part, `[]`, "tool", "plain")
	if err != nil {
		t.Fatalf("the removal: %v", err)
	}
	if len(prepared.Removes) != 1 || prepared.Removes[0].Item != "tool" {
		t.Errorf("the removals planned: %+v", prepared.Removes)
	}
	if last := port.asked[len(port.asked)-1]; !slices.Equal(last, []string{"apt-get remove -y -qq tool"}) || !port.held["git"] || !port.held["plain"] {
		t.Errorf("root was asked %q; git held %v, plain held %v", last, port.held["git"], port.held["plain"])
	}
	if _, found := held.record(t, "tool"); found {
		t.Errorf("the record outlived a removal that took all it added")
	}
}
