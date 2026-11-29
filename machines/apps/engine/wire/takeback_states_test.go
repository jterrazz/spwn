package wire

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/apps"
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/confirm"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	machinefilecalls "github.com/jterrazz/studio-station/apps/engine/machinefile/calls"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/dotfile"
	settingsfake "github.com/jterrazz/studio-station/apps/engine/settings/adapter/fake"
	settingscalls "github.com/jterrazz/studio-station/apps/engine/settings/calls"
	settingscontract "github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

// invariant: ADR-110's contract over every state, not one story at a time:
// what Machines wrote into an owner's file it takes back, value by value,
// at `settings off` and when the app a setting requires is removed; what
// the owner kept or changed stays and is said; nothing is left in silence
// and no record is orphaned; and an owner's Off here is written over by
// his own apply of the setting by name alone. The table crosses the fourteen
// states a merged setting can be in with the five verbs that write it or
// take it back, and each cell states the file's bytes, Machines' two
// records, the Off here choice and the words.

const (
	hookSetting = "hook"
	hookApp     = "tool"
	hookFile    = ".app/settings.json"
	hookOld     = ".app/old.json"
	hookFrom    = "pkg/hook.json"
	hookText    = `{"hooks":{"PreToolUse":[{"matcher":"Bash"}]},"telemetry":false}`
)

// value: the bodies the file is seen holding, by the name a cell says.
func hookBodies() map[string]string {
	return map[string]string{
		"mine":         "{\n  \"theme\": \"dark\"\n}\n",
		"whole":        hookText,
		"merged":       "{\n  \"theme\": \"dark\",\n  \"hooks\": {\n    \"PreToolUse\": [\n      {\n        \"matcher\": \"Bash\"\n      }\n    ]\n  },\n  \"telemetry\": false\n}\n",
		"mine-kept":    "{\n  \"theme\": \"dark\",\n  \"telemetry\": true\n}\n",
		"merged-kept":  "{\n  \"theme\": \"dark\",\n  \"telemetry\": true,\n  \"hooks\": {\n    \"PreToolUse\": [\n      {\n        \"matcher\": \"Bash\"\n      }\n    ]\n  }\n}\n",
		"merged-edit":  "{\n  \"theme\": \"dark\",\n  \"hooks\": {\n    \"PreToolUse\": [\n      {\n        \"matcher\": \"Bash\"\n      }\n    ]\n  },\n  \"telemetry\": true\n}\n",
		"merged-fresh": "{\n  \"hooks\": {\n    \"PreToolUse\": [\n      {\n        \"matcher\": \"Bash\"\n      }\n    ]\n  },\n  \"telemetry\": false\n}\n",
	}
}

type hookPrefs map[string][]byte

func (p hookPrefs) Read(group string, v any) error {
	if raw, ok := p[group]; ok {
		return json.Unmarshal(raw, v)
	}
	return nil
}

func (p hookPrefs) Write(group string, v any) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	if string(raw) == "null" || string(raw) == "[]" {
		delete(p, group)
		return nil
	}
	p[group] = raw
	return nil
}

type hookQuiet struct{}

func (hookQuiet) Output(context.Context, local.Cmd) (local.Output, error) {
	return local.Output{ExitCode: 1}, nil
}

// value: a home of the test's own under its temp folder, the setting that
// merges the fragment into one file of it, and the settings family and
// the apps family's configurer wired as the binary wires them.
type hookBench struct {
	t      *testing.T
	home   string
	record string
	prefs  hookPrefs
	has    bool
	store  *settingsfake.Applied
	cat    *settingscalls.Catalogue
	d      settingscalls.Deps
}

func newHookBench(t *testing.T) *hookBench {
	t.Helper()
	home := t.TempDir()
	b := &hookBench{t: t, home: home, record: filepath.Join(home, ".local", "state", "station", "merged.json"), prefs: hookPrefs{}, has: true, store: settingsfake.NewApplied()}
	b.declare(hookFile)
	return b
}

func (b *hookBench) declare(files ...string) {
	copies := make([]catalog.Copy, 0, len(files))
	for _, f := range files {
		copies = append(copies, catalog.Copy{From: hookFrom, To: "~/" + f})
	}
	b.catalogue(catalog.Setting{
		Name: hookSetting, Kinds: []catalog.MachineKind{catalog.Mac}, Requires: hookApp, Reversible: true,
		Effect: catalog.Dotfiles{Mode: catalog.WriteMerge, Files: copies},
	})
}

// value: the same setting as a package that left the merge: its one file
// written whole.
func (b *hookBench) declareWhole() {
	b.catalogue(catalog.Setting{
		Name: hookSetting, Kinds: []catalog.MachineKind{catalog.Mac}, Requires: hookApp, Reversible: true,
		Effect: catalog.Dotfiles{Mode: catalog.WriteFile, Files: []catalog.Copy{{From: hookFrom, To: "~/" + hookFile}}},
	})
}

// value: the same setting as a package whose method writes no file any
// more: macOS defaults, the effect no Applier writes yet.
func (b *hookBench) declareFileless() {
	b.catalogue(catalog.Setting{
		Name: hookSetting, Kinds: []catalog.MachineKind{catalog.Mac}, Requires: hookApp, Reversible: true,
		Effect: catalog.MacOSDefaults{Domain: "com.example.app"},
	})
}

// value: the same setting as a package that left this kind of machine.
func (b *hookBench) declareElsewhere() {
	b.catalogue(catalog.Setting{
		Name: hookSetting, Kinds: []catalog.MachineKind{catalog.Linux}, Requires: hookApp, Reversible: true,
		Effect: catalog.Dotfiles{Mode: catalog.WriteMerge, Files: []catalog.Copy{{From: hookFrom, To: "~/" + hookFile}}},
	})
}

func (b *hookBench) catalogue(its ...catalog.Setting) {
	disk := lockable{local.New([]string{"HOME=" + b.home}, nil, io.Discard, io.Discard).FS}
	off := settingscontract.OffHere(b.prefs)
	b.cat = settingscalls.NewCatalogue(its, settingscalls.CatalogueOptions{
		ThisMachine: catalog.Mac,
		Has:         func(string) bool { return b.has },
		Off: func(name string) bool {
			names, _ := off.Get()
			return slices.Contains(names, name)
		},
		Applied: func(ctx context.Context, name string) *settings.Applied {
			a, err := b.store.Get(ctx, name)
			if err != nil {
				return nil
			}
			return &a
		},
		Appliers: []settingscontract.Applier{dotfile.New(disk, hookQuiet{}, dotfile.Options{
			Home: b.home, Ours: fstest.MapFS{hookFrom: {Data: []byte(hookText)}}, Record: b.record,
		})},
	})
	b.d = settingscalls.Deps{
		Settings: b.cat, Appliers: b.cat.Appliers(), Applied: b.store, OffThisMac: off,
		Now: func() time.Time { return time.Unix(0, 0) },
	}
}

func (b *hookBench) write(file, body string) {
	b.t.Helper()
	full := filepath.Join(b.home, filepath.FromSlash(file))
	if err := os.MkdirAll(filepath.Dir(full), 0o750); err != nil {
		b.t.Fatal(err)
	}
	if err := os.WriteFile(full, []byte(body), 0o600); err != nil {
		b.t.Fatal(err)
	}
}

func (b *hookBench) apply() {
	b.t.Helper()
	changes, err := settingscalls.Apply.Run(context.Background(), b.d, settingscalls.ApplyIn{Names: []string{hookSetting}, Confirm: confirm.Yes, Replace: true}, nil)
	if err != nil || len(changes) != 1 || changes[0].Result == catalog.StateBroken {
		b.t.Fatalf("the state's own apply = %+v, %v", changes, err)
	}
}

func (b *hookBench) turnOff() {
	b.t.Helper()
	if err := b.d.OffThisMac.Set([]string{hookSetting}); err != nil {
		b.t.Fatal(err)
	}
}

func (b *hookBench) body(file string) string {
	data, err := os.ReadFile(filepath.Join(b.home, filepath.FromSlash(file)))
	if errors.Is(err, fs.ErrNotExist) {
		return "absent"
	}
	if err != nil {
		b.t.Fatal(err)
	}
	for name, body := range hookBodies() {
		if body == string(data) {
			return name
		}
	}
	return fmt.Sprintf("%q", data)
}

// value: what the cell reads once the verb ran: the file by its body's
// name (and the file the setting declared before, when it is there), the
// fragments' record by setting, file and count of entries, whether the
// applied record is there, and whether the setting is Off here.
func (b *hookBench) seen(words string) hookCell {
	c := hookCell{file: b.body(hookFile), words: strings.ReplaceAll(words, b.home, "~")}
	if old := b.body(hookOld); old != "absent" {
		c.file += " old:" + old
	}
	c.record = "none"
	if data, err := os.ReadFile(b.record); err == nil {
		var r struct {
			Files []struct {
				Setting, Path string
				Made          bool
				Values        []json.RawMessage
			}
		}
		if json.Unmarshal(data, &r) != nil {
			c.record = "unreadable"
		} else {
			parts := make([]string, 0, len(r.Files))
			for _, f := range r.Files {
				part := fmt.Sprintf("%s %s %d", f.Setting, f.Path, len(f.Values))
				if f.Made {
					part += " made"
				}
				parts = append(parts, part)
			}
			c.record = strings.Join(parts, ", ")
		}
	}
	if _, err := b.store.Get(context.Background(), hookSetting); err == nil {
		c.record += " +applied"
	}
	names, _ := b.d.OffThisMac.Get()
	c.off = slices.Contains(names, hookSetting)
	if updates, err := settingscalls.List.Run(context.Background(), b.d, settingscalls.ListIn{}, nil); err == nil {
		var rows []settings.Row
		for u := range updates {
			rows = u.Value
		}
		for _, r := range rows {
			if r.Name == hookSetting && len(r.Left) > 0 {
				c.left = r.LeftSaid()
			}
		}
	}
	return c
}

func hookSaid(changes []settings.Change, err error) string {
	var parts []string
	for _, ch := range changes {
		steps := make([]string, 0, len(ch.Steps))
		for _, s := range ch.Steps {
			steps = append(steps, stepWords(s))
		}
		parts = append(parts, strings.TrimSpace(string(ch.Result)+" "+strings.Join(steps, "; ")))
	}
	if err != nil {
		parts = append(parts, "error: "+err.Error())
	}
	if len(parts) == 0 {
		return "nothing said"
	}
	return strings.Join(parts, " | ")
}

type hookCell struct {
	file, record, words string
	off                 bool
	// value: what the settings list says is left of it, for a setting the
	// catalogue no longer reaches; empty for any other.
	left string
}

type hookState struct {
	name string
	// value: how an owner comes to the state: by station's commands, by
	// his own hand in a file of his, or by a package that changed.
	reach string
	make  func(b *hookBench)
}

func hookStates() []hookState {
	return []hookState{
		{"never applied", "commands", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
		}},
		{"applied", "commands", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
		}},
		{"applied with a kept value", "commands", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine-kept"])
			b.apply()
		}},
		{"applied then a value changed", "commands, then his hand in the file", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.write(hookFile, hookBodies()["merged-edit"])
		}},
		{"off here with no record", "commands", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.turnOff()
		}},
		{"off here with a record", "his hand in preferences.json, or a station before this rule", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.turnOff()
		}},
		{"app missing", "the app removed outside Machines", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.has = false
		}},
		{"record unreadable", "his hand in merged.json", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			if err := os.WriteFile(b.record, []byte("not json\n"), 0o600); err != nil {
				b.t.Fatal(err)
			}
		}},
		{"record names a file the setting no longer declares", "a package that changed", func(b *hookBench) {
			b.declare(hookOld)
			b.write(hookOld, hookBodies()["mine"])
			b.apply()
			b.declare(hookFile)
			b.write(hookFile, hookBodies()["mine"])
		}},
		{"recorded, and the catalogue has it no longer", "a package removed or renamed", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.catalogue()
		}},
		{"recorded as a merge, and the package now writes the file whole", "a package that changed", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.declareWhole()
		}},
		{"recorded, and the setting is not for this machine any more", "a package that changed", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.declareElsewhere()
		}},
		{"recorded as a merge, and the package now has no file method", "a package that changed", func(b *hookBench) {
			b.write(hookFile, hookBodies()["mine"])
			b.apply()
			b.declareFileless()
		}},
		{"never applied, a whole file, and the owner's file is there", "commands", func(b *hookBench) {
			b.declareWhole()
			b.write(hookFile, hookBodies()["mine"])
		}},
		{"never applied, a whole file, the owner's file is there, and the app it requires is not", "commands", func(b *hookBench) {
			b.declareWhole()
			b.write(hookFile, hookBodies()["mine"])
			b.has = false
		}},
	}
}

type hookVerb struct {
	name string
	run  func(b *hookBench) string
}

func hookVerbs() []hookVerb {
	return []hookVerb{
		{"settings off", func(b *hookBench) string {
			return hookSaid(settingscalls.Off.Run(context.Background(), b.d, settingscalls.OffIn{Names: []string{hookSetting}, Confirm: confirm.Yes}, nil))
		}},
		{"apps remove", func(b *hookBench) string {
			// invariant: the take-back runs once the app is removed.
			b.has = false
			steps, err := configurer{settings: b.cat, taking: b.d}.TakeBack(context.Background(), hookApp)
			return hookSteps(steps, err)
		}},
		{"then at install", func(b *hookBench) string {
			step, err := configurer{settings: b.cat, taking: b.d}.Configure(context.Background(), hookSetting, false)
			if err != nil {
				return "error: " + err.Error()
			}
			return hookSteps([]apps.Step{step}, nil)
		}},
		{"bare apply", func(b *hookBench) string {
			return hookSaid(settingscalls.Apply.Run(context.Background(), b.d, settingscalls.ApplyIn{Confirm: confirm.Yes}, nil))
		}},
		{"machinefile", func(b *hookBench) string {
			// invariant: a Machinefile's plan reads the setting's row and its
			// apply sets a line by settings.apply with its name: the two are
			// run here as machinefile.plan and machinefile.apply run them.
			row, err := settingscalls.Show.Run(context.Background(), b.d, settingscalls.ShowIn{Name: hookSetting}, nil)
			if err != nil {
				return "error: " + err.Error()
			}
			seen := machinefilecalls.SettingSeen(row)
			plan := machinefile.Judge(machinefile.Resolved{Name: "m", Steps: []machinefile.Step{{Package: hookSetting, Kind: catalog.KindSetting, Phase: catalog.PhaseApply}}},
				catalog.Catalog{}, map[string]machinefile.Seen{hookSetting: seen}, nil, false, catalog.PhaseApply)
			said := "plan " + string(plan.Lines[0].Action)
			if seen.Detail != "" {
				said += " (" + seen.Detail + ")"
			}
			if plan.Lines[0].Action != machinefile.Set {
				return said
			}
			return said + " | " + hookSaid(settingscalls.Apply.Run(context.Background(), b.d, settingscalls.ApplyIn{Names: []string{hookSetting}, Confirm: confirm.Yes}, nil))
		}},
	}
}

func hookSteps(steps []apps.Step, err error) string {
	var parts []string
	for _, s := range steps {
		parts = append(parts, strings.TrimSpace(string(s.Result)+" "+s.Detail))
	}
	if err != nil {
		parts = append(parts, "error: "+err.Error())
	}
	if len(parts) == 0 {
		return "nothing said"
	}
	return strings.Join(parts, " | ")
}

const (
	hookMerged      = "ok ~/.app/settings.json: merged an entry in /hooks/PreToolUse and /telemetry"
	hookTakenBack   = "ok ~/.app/settings.json: taken back"
	hookKept        = "~/.app/settings.json /telemetry: kept: still yours, not this setting's value, so it does not hold"
	hookOffHere     = "absent off here, your choice: nothing written; station settings apply hook"
	hookNoRecord    = "cannot read ~/.local/state/station/merged.json: invalid character 'o' in literal null (expecting 'u')"
	hookStale       = "ok ~/.app/settings.json: no record of a value Machines wrote: left as it is; ~/.app/old.json: taken back"
	hookRecorded    = "hook ~/.app/settings.json 4"
	hookChanged     = "no longer what its package writes: what Machines wrote is still in ~/.app/settings.json; station settings off hook takes it back"
	hookNotReplaced = "degraded left: ~/.app/settings.json is there and not as Machines wrote it: not replaced; station settings apply hook replaces it"
	hookElsewhere   = "not for this machine any more: what Machines wrote is still in ~/.app/settings.json; station settings off hook takes it back"
	hookLeft        = "no longer in the catalogue: what Machines wrote is still in ~/.app/settings.json; station settings off hook takes it back"
)

// value: every cell, read as: the state, then under each verb what is
// there once it ran. No cell is out of a run's reach in this bench; the
// states station's commands alone do not reach say so in their reach.
func hookCells() map[string]map[string]hookCell {
	return map[string]map[string]hookCell{
		"never applied": {
			"settings off":    {file: "mine", record: "none", off: true, words: "ok"},
			"apps remove":     {file: "mine", record: "none", words: "nothing said"},
			"then at install": {file: "merged", record: hookRecorded, words: hookMerged},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: hookMerged},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "plan set | " + hookMerged},
		},
		"applied": {
			"settings off":    {file: "mine", record: "none", off: true, words: hookTakenBack},
			"apps remove":     {file: "mine", record: "none", words: hookTakenBack},
			"then at install": {file: "merged", record: hookRecorded + " +applied", words: "ok ~/.app/settings.json: as Machines wrote it: nothing written"},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: "nothing said"},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "plan keep (~/.app/settings.json)"},
		},
		"applied with a kept value": {
			"settings off":    {file: "mine-kept", record: "none", off: true, words: hookTakenBack},
			"apps remove":     {file: "mine-kept", record: "none", words: hookTakenBack},
			"then at install": {file: "merged-kept", record: "hook ~/.app/settings.json 3 +applied", words: "degraded " + hookKept},
			"bare apply":      {file: "merged-kept", record: "hook ~/.app/settings.json 3 +applied", words: "nothing said"},
			"machinefile":     {file: "merged-kept", record: "hook ~/.app/settings.json 3 +applied", words: "plan leave (kept: ~/.app/settings.json /telemetry still yours, not this setting's value, so it does not hold)"},
		},
		"applied then a value changed": {
			"settings off":    {file: "mine-kept", record: "none", off: true, words: hookTakenBack + "; ~/.app/settings.json /telemetry: yours, kept"},
			"apps remove":     {file: "mine-kept", record: "none", words: "degraded ~/.app/settings.json: taken back; ~/.app/settings.json /telemetry: yours, kept"},
			"then at install": {file: "merged-edit", record: "hook ~/.app/settings.json 3 +applied", words: "degraded " + hookKept},
			"bare apply":      {file: "merged-edit", record: "hook ~/.app/settings.json 3 +applied", words: "degraded ~/.app/settings.json: as Machines wrote it: nothing written; " + hookKept},
			"machinefile":     {file: "merged-edit", record: hookRecorded + " +applied", words: "plan leave (~/.app/settings.json)"},
		},
		"off here with no record": {
			"settings off":    {file: "mine", record: "none", off: true, words: "ok"},
			"apps remove":     {file: "mine", record: "none", off: true, words: "nothing said"},
			"then at install": {file: "mine", record: "none", off: true, words: hookOffHere},
			"bare apply":      {file: "mine", record: "none", off: true, words: "nothing said"},
			"machinefile":     {file: "mine", record: "none", off: true, words: "plan leave (off here, your choice)"},
		},
		"off here with a record": {
			"settings off":    {file: "mine", record: "none", off: true, words: hookTakenBack},
			"apps remove":     {file: "mine", record: "none", off: true, words: hookTakenBack},
			"then at install": {file: "merged", record: hookRecorded + " +applied", off: true, words: hookOffHere},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", off: true, words: "nothing said"},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", off: true, words: "plan leave (off here, your choice)"},
		},
		"app missing": {
			"settings off":    {file: "mine", record: "none", off: true, words: hookTakenBack},
			"apps remove":     {file: "mine", record: "none", words: hookTakenBack},
			"then at install": {file: "merged", record: hookRecorded + " +applied", words: "error: hook is written only where tool is installed, and here it is not: nothing written; station apps install tool"},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: "nothing said"},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "plan keep (~/.app/settings.json)"},
		},
		"record unreadable": {
			"settings off":    {file: "merged", record: "unreadable +applied", words: "broken failed: " + hookNoRecord},
			"apps remove":     {file: "merged", record: "unreadable +applied", words: "broken failed: " + hookNoRecord},
			"then at install": {file: "merged", record: "unreadable +applied", words: "error: " + hookNoRecord},
			"bare apply":      {file: "merged", record: "unreadable +applied", words: "broken failed: " + hookNoRecord},
			"machinefile":     {file: "merged", record: "unreadable +applied", words: "plan leave"},
		},
		"record names a file the setting no longer declares": {
			"settings off":    {file: "mine old:mine", record: "none", off: true, words: hookStale},
			"apps remove":     {file: "mine old:mine", record: "none", words: hookStale},
			"then at install": {file: "merged old:mine", record: hookRecorded + " +applied", words: "ok ~/.app/old.json: taken back and 1 more"},
			"bare apply":      {file: "merged old:mine", record: hookRecorded + " +applied", words: "ok ~/.app/old.json: taken back; ~/.app/settings.json: merged an entry in /hooks/PreToolUse and /telemetry"},
			"machinefile":     {file: "mine old:merged", record: "hook ~/.app/old.json 4 +applied", words: "plan leave (~/.app/settings.json)", left: "no longer what its package writes: what Machines wrote is still in ~/.app/old.json; station settings off hook takes it back"},
		},
		// invariant: the record is the source of what Machines owes: off
		// takes it back by the record alone and records no Off here, since
		// nothing applies it; the removal of an app cannot know the setting
		// was its own, so it does not guess, and the list's row says it.
		"recorded, and the catalogue has it no longer": {
			"settings off":    {file: "mine", record: "none", words: hookTakenBack},
			"apps remove":     {file: "merged", record: hookRecorded + " +applied", words: "nothing said", left: hookLeft},
			"then at install": {file: "merged", record: hookRecorded + " +applied", words: `error: unknown setting "hook"`, left: hookLeft},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: "nothing said", left: hookLeft},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "error: setting.unknown: hook", left: hookLeft},
		},
		// invariant: the file is the owner's with Machines' merge in it, so
		// no write but his apply of the setting by name replaces it whole:
		// that one first takes back what the merge recorded, and says it.
		// Until then the row reads changed since and the record stays held.
		"recorded as a merge, and the package now writes the file whole": {
			"settings off":    {file: "mine", record: "none", off: true, words: hookTakenBack + "; ~/.app/settings.json: yours, kept"},
			"apps remove":     {file: "mine", record: "none", words: hookTakenBack + "; ~/.app/settings.json: yours, kept"},
			"then at install": {file: "merged", record: hookRecorded + " +applied", words: hookNotReplaced, left: hookChanged},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: hookNotReplaced, left: hookChanged},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "plan leave (~/.app/settings.json)", left: hookChanged},
		},
		"recorded, and the setting is not for this machine any more": {
			"settings off":    {file: "mine", record: "none", words: hookTakenBack},
			"apps remove":     {file: "merged", record: hookRecorded + " +applied", words: "nothing said", left: hookElsewhere},
			"then at install": {file: "merged", record: hookRecorded + " +applied", words: "error: hook lives on linux; here is a Mac", left: hookElsewhere},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: "nothing said", left: hookElsewhere},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "plan leave (VMs only)", left: hookElsewhere},
		},
		// invariant: no applier writes the effect the package came to
		// have, so its own verbs fail or read nothing here; what the cells
		// hold is the record: off and the removal take the merge back by it,
		// and until then the row says what is left.
		"recorded as a merge, and the package now has no file method": {
			"settings off":    {file: "mine", record: "none", off: true, words: "ok hook: yours, kept as it is; ~/.app/settings.json: taken back"},
			"apps remove":     {file: "mine", record: "none", words: "ok hook: yours, kept as it is; ~/.app/settings.json: taken back"},
			"then at install": {file: "merged", record: hookRecorded + " +applied", words: `error: no handler for setting "hook"`, left: hookChanged},
			"bare apply":      {file: "merged", record: hookRecorded + " +applied", words: `broken failed: no handler for setting "hook"`, left: hookChanged},
			"machinefile":     {file: "merged", record: hookRecorded + " +applied", words: "plan leave", left: hookChanged},
		},
		// invariant: a file of the owner's where the setting writes a whole
		// one is replaced by his apply of the setting by name alone.
		"never applied, a whole file, and the owner's file is there": {
			"settings off":    {file: "mine", record: "none", off: true, words: "ok"},
			"apps remove":     {file: "mine", record: "none", words: "nothing said"},
			"then at install": {file: "mine", record: "none", words: hookNotReplaced},
			"bare apply":      {file: "mine", record: "none", words: hookNotReplaced},
			"machinefile":     {file: "mine", record: "none", words: "plan leave (~/.app/settings.json is there and not as Machines wrote it: not replaced; station settings apply hook replaces it)"},
		},
		// invariant: with the app it requires not here the row reads as one
		// to set, so a Machinefile that lists both sets it by its name; the
		// writer itself leaves the file, which that apply never replaces.
		"never applied, a whole file, the owner's file is there, and the app it requires is not": {
			"settings off":    {file: "mine", record: "none", off: true, words: "ok"},
			"apps remove":     {file: "mine", record: "none", words: "nothing said"},
			"then at install": {file: "mine", record: "none", words: hookNotReplaced},
			"bare apply":      {file: "mine", record: "none", words: "nothing said"},
			"machinefile":     {file: "mine", record: "none", words: "plan set | " + hookNotReplaced},
		},
	}
}

func TestWhatMachinesWroteItTakesBackOverEveryState(t *testing.T) {
	cells, table := 0, hookCells()
	for _, state := range hookStates() {
		for _, verb := range hookVerbs() {
			cells++
			want, ok := table[state.name][verb.name]
			if !ok {
				t.Errorf("%s x %s: the table has no cell", state.name, verb.name)
				continue
			}
			t.Run(state.name+" x "+verb.name, func(t *testing.T) {
				b := newHookBench(t)
				state.make(b)
				got := b.seen(verb.run(b))
				if got != want {
					t.Errorf("reached by %s\n got {file: %q, record: %q, off: %v, words: %q, left: %q}\nwant {file: %q, record: %q, off: %v, words: %q, left: %q}",
						state.reach, got.file, got.record, got.off, got.words, got.left, want.file, want.record, want.off, want.words, want.left)
				}
			})
		}
	}
	if cells != 75 {
		t.Errorf("the table crosses %d cells, not the 15 states by the 5 verbs", cells)
	}
}
