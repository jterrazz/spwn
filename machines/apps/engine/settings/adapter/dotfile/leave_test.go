package dotfile_test

import (
	"errors"
	"io/fs"
	"path/filepath"
	"slices"
	"testing"
	"testing/fstest"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

const (
	hooksA = `{"hooks":{"A":[{"run":"a"}]}}`
	hooksB = `{"hooks":{"B":[{"run":"b"}]}}`
)

// value: a second setting merging its own fragment into the bench's file.
func (b *bench) sibling(name, fragment string) catalog.Setting {
	from := "pkg/" + name + ".json"
	b.ours[from] = &fstest.MapFile{Data: []byte(fragment)}
	return catalog.Setting{Name: name, Effect: catalog.Dotfiles{Mode: catalog.WriteMerge, Files: []catalog.Copy{{From: from, To: b.first().To}}}}
}

// value: the first file the bench's setting writes.
func (b *bench) first() catalog.Copy {
	b.t.Helper()
	d, ok := b.setting.Effect.(catalog.Dotfiles)
	if !ok || len(d.Files) == 0 {
		b.t.Fatal("the bench's setting writes no file")
	}
	return d.Files[0]
}

func (b *bench) do(verb string, it catalog.Setting) []string {
	b.t.Helper()
	var change settings.Change
	var err error
	if verb == "off" {
		change, err = b.applier.Undo(b.t.Context(), it)
	} else {
		change, err = b.applier.Apply(b.t.Context(), it, nil, settings.Write{})
	}
	if err != nil {
		b.t.Fatalf("%s %s: %v", verb, it.Name, err)
	}
	return said(change.Steps)
}

func (b *bench) gone(p string) bool {
	_, err := b.files.Stat(p)
	return errors.Is(err, fs.ErrNotExist)
}

func TestTheLastSettingToLeaveTakesBackTheFileAndTheObjectASiblingMade(t *testing.T) {
	// invariant: A makes the file, its folder and /hooks, B merges into
	// them; A leaves first and what it made still holds B's values, so it
	// passes to B, and B's leaving takes back the empty /hooks, the file
	// and the folder: nothing Machines made outlives its last setting.
	for _, order := range [][2]string{{"a", "b"}, {"b", "a"}} {
		t.Run("off "+order[0]+" then "+order[1], func(t *testing.T) {
			b := newBench(t, catalog.WriteMerge, hooksA, ".app/settings.json")
			by := map[string]catalog.Setting{"a": b.setting, "b": b.sibling("b", hooksB)}
			b.do("apply", by["a"])
			b.do("apply", by["b"])
			first := b.do("off", by[order[0]])
			if want := []string{"~/.app/settings.json: taken back"}; !slices.Equal(first, want) {
				t.Errorf("the first to leave said %q, want %q", first, want)
			}
			if b.gone(b.file) {
				t.Fatal("the file went while a setting still holds a value in it")
			}
			last := b.do("off", by[order[1]])
			if want := []string{"~/.app/settings.json: removed"}; !slices.Equal(last, want) {
				t.Errorf("the last to leave said %q, want %q", last, want)
			}
			if !b.gone(b.file) || !b.gone(filepath.Dir(b.file)) || !b.gone(b.record) {
				t.Errorf("left behind: file gone %v, folder gone %v, record gone %v", b.gone(b.file), b.gone(filepath.Dir(b.file)), b.gone(b.record))
			}
		})
	}
}

func TestTheLastSettingToLeaveNeverTakesWhatTheOwnerHadNorWhatHoldsHisValue(t *testing.T) {
	t.Run("an object and a file of the owner's", func(t *testing.T) {
		b := newBench(t, catalog.WriteMerge, hooksA, ".app/settings.json")
		mine := "{\n  \"hooks\": {}\n}\n"
		b.write(mine, 0o600)
		other := b.sibling("b", hooksB)
		b.do("apply", b.setting)
		b.do("apply", other)
		b.do("off", b.setting)
		b.do("off", other)
		if got := b.read(); got != mine {
			t.Errorf("the owner's file came back as %q, want %q", got, mine)
		}
		if !b.gone(b.record) {
			t.Error("a record outlived its last setting")
		}
	})
	t.Run("an object Machines made that holds a value of the owner's", func(t *testing.T) {
		b := newBench(t, catalog.WriteMerge, hooksA, ".app/settings.json")
		other := b.sibling("b", hooksB)
		b.do("apply", b.setting)
		b.do("apply", other)
		b.do("off", b.setting)
		b.write("{\n  \"hooks\": {\n    \"B\": [\n      {\n        \"run\": \"b\"\n      }\n    ],\n    \"mine\": true\n  }\n}\n", 0o600)
		b.do("off", other)
		if want := "{\n  \"hooks\": {\n    \"mine\": true\n  }\n}\n"; b.read() != want {
			t.Errorf("the file reads %q, want %q", b.read(), want)
		}
		if !b.gone(b.record) {
			t.Error("a record outlived its last setting")
		}
	})
}

func TestAFileABlockMadePassesToTheBlockThatStays(t *testing.T) {
	b := newBench(t, catalog.WriteBlock, "alias a=b\n", ".app/shell.conf")
	b.ours["pkg/other.conf"] = &fstest.MapFile{Data: []byte("alias c=d\n")}
	other := catalog.Setting{Name: "other", Effect: catalog.Dotfiles{Mode: catalog.WriteBlock, Files: []catalog.Copy{{From: "pkg/other.conf", To: "~/.app/shell.conf"}}}}
	b.do("apply", b.setting)
	b.do("apply", other)
	b.do("off", b.setting)
	if b.gone(b.file) {
		t.Fatal("the file went while a block still stands in it")
	}
	b.do("off", other)
	if !b.gone(b.file) || !b.gone(filepath.Dir(b.file)) || !b.gone(b.record) {
		t.Errorf("left behind: file gone %v, folder gone %v, record gone %v", b.gone(b.file), b.gone(filepath.Dir(b.file)), b.gone(b.record))
	}
}

func TestOffTakesBackWhatTheRecordHoldsForAFileTheSettingNoLongerDeclares(t *testing.T) {
	for _, mode := range []catalog.WriteMode{catalog.WriteMerge, catalog.WriteBlock} {
		t.Run(string(mode), func(t *testing.T) {
			fragment, old, now := `{"tabWidth": 4}`, ".app/old.json", ".app/now.json"
			mine := "{\n  \"semi\": false\n}\n"
			if mode == catalog.WriteBlock {
				fragment, old, now, mine = "alias a=b\n", ".app/old.conf", ".app/now.conf", "# mine\n"
			}
			b := newBench(t, mode, fragment, old)
			b.write(mine, 0o600)
			b.apply()
			moved := b.setting
			moved.Effect = catalog.Dotfiles{Mode: mode, Files: []catalog.Copy{{From: b.first().From, To: "~/" + now}}}
			if holds, err := b.applier.Holds(t.Context(), moved); err != nil || !holds {
				t.Fatalf("Holds = %v, %v; want the record of the old file held", holds, err)
			}
			b.do("off", moved)
			if got := b.read(); got != mine {
				t.Errorf("the file the setting declared before reads %q, want %q", got, mine)
			}
			if !b.gone(b.record) {
				t.Error("the record of a file the setting no longer declares outlived off")
			}
		})
	}
}

func TestAKeptValueLeavesASettingOnlyWhenApplyWouldWriteNothing(t *testing.T) {
	// invariant: one file holds a value of the owner's the fragment sets
	// otherwise and nothing to write; the other is not there yet, so an
	// apply would make it: the setting is not left as his until it is.
	b := newBench(t, catalog.WriteMerge, `{"telemetry": false}`, ".app/one.json")
	b.write("{\n  \"telemetry\": true\n}\n", 0o600)
	b.setting.Effect = catalog.Dotfiles{Mode: catalog.WriteMerge, Files: []catalog.Copy{b.first(), {From: b.first().From, To: "~/.app/two.json"}}}
	before, err := b.applier.Observe(t.Context(), b.setting)
	if err != nil || before.Kept != "" || before.Present() {
		t.Fatalf("with a file still to write: kept %q, present %v, %v; want no kept words and not present", before.Kept, before.Present(), err)
	}
	b.apply()
	after, err := b.applier.Observe(t.Context(), b.setting)
	if err != nil || after.Kept == "" {
		t.Errorf("once apply would write nothing: kept %q, %v; want the kept words", after.Kept, err)
	}
}

func TestOffThatTakesNothingFromAFileLeavesItsBytesAndNeverSaysTakenBack(t *testing.T) {
	// invariant: the owner laid the file out on one line and edited the
	// entry Machines wrote: off has nothing of Machines' to remove, so it
	// writes nothing, the layout stays, and it says nothing was taken back.
	b := newBench(t, catalog.WriteMerge, `{"hooks":{"PreToolUse":[{"matcher":"Bash"}]}}`, ".app/settings.json")
	b.write("{\n  \"theme\": \"dark\"\n}\n", 0o600)
	b.apply()
	compact := `{"theme":"dark","hooks":{"PreToolUse":[{"matcher":"Edit"}]}}` + "\n"
	b.write(compact, 0o600)
	got := b.off()
	want := []string{
		"~/.app/settings.json: nothing taken back",
		"~/.app/settings.json /hooks/PreToolUse: an entry Machines wrote here is changed or deleted since: what is there is yours, left as it is",
	}
	if !slices.Equal(got, want) {
		t.Errorf("off said %q, want %q", got, want)
	}
	if b.read() != compact {
		t.Errorf("the file was rewritten: %q", b.read())
	}
}
