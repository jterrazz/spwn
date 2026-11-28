package dotfile_test

import (
	"slices"
	"testing"
	"testing/fstest"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

const (
	wholeOurs    = "ours = true\n"
	wholeMine    = "# mine\n"
	wholeEarlier = "ours = false\n"
	wholeLeft    = "left: ~/.app/tool.conf is there and not as Machines wrote it: not replaced; station settings apply fmt replaces it"
)

func (b *bench) whole(by settings.Write) []string {
	b.t.Helper()
	change, err := b.applier.Apply(b.t.Context(), b.setting, nil, by)
	if err != nil {
		b.t.Fatal(err)
	}
	if change.Left() != (len(change.Steps) == 1 && change.Steps[0].Label == settings.StepLeft) {
		b.t.Errorf("Left() = %v over the steps %q", change.Left(), said(change.Steps))
	}
	return said(change.Steps)
}

func TestAWholeFileThatIsNotMachinesOwnIsReplacedByTheOwnersWordAlone(t *testing.T) {
	// invariant: the writer itself holds the rule, whoever calls it: a
	// file that is there is written over when it is what Machines last
	// recorded, an earlier form Machines wrote, or by the owner's word;
	// any other write leaves it byte for byte and says the one sentence.
	written := []string{"~/.app/tool.conf: written"}
	for _, c := range []struct {
		name string
		by   func(b *bench) settings.Write
		body string
		said []string
	}{
		{"no word", func(*bench) settings.Write { return settings.Write{} }, wholeMine, []string{wholeLeft}},
		{"no word, and a record of another body", func(*bench) settings.Write {
			return settings.Write{Last: &settings.Applied{Setting: "fmt", Digest: "sha256:another"}}
		}, wholeMine, []string{wholeLeft}},
		{"no word, and the file is as last recorded", func(b *bench) settings.Write {
			now, err := b.applier.Observe(b.t.Context(), b.setting)
			if err != nil {
				b.t.Fatal(err)
			}
			return settings.Write{Last: &settings.Applied{Setting: "fmt", Digest: now.Digest}}
		}, wholeOurs, written},
		{"the owner's word", func(*bench) settings.Write { return settings.Write{Replace: true} }, wholeOurs, written},
	} {
		t.Run(c.name, func(t *testing.T) {
			b := newBench(t, catalog.WriteFile, wholeOurs, ".app/tool.conf")
			b.write(wholeMine, 0o600)
			if got := b.whole(c.by(b)); !slices.Equal(got, c.said) {
				t.Errorf("said %q, want %q", got, c.said)
			}
			if got := b.read(); got != c.body {
				t.Errorf("the file reads %q, want %q", got, c.body)
			}
		})
	}
}

func TestAWholeFileIsWrittenWithNoWordWhereNothingOfTheOwnersIs(t *testing.T) {
	earlier := func(b *bench) {
		b.ours["pkg/earlier.conf"] = &fstest.MapFile{Data: []byte(wholeEarlier)}
		first := b.first()
		first.Earlier = []string{"pkg/earlier.conf"}
		b.setting.Effect = catalog.Dotfiles{Mode: catalog.WriteFile, Files: []catalog.Copy{first}}
	}
	for _, c := range []struct {
		name string
		make func(b *bench)
		body string
		said []string
	}{
		{"no file there", func(*bench) {}, wholeOurs, []string{"~/.app/tool.conf: written"}},
		{"the file is what it writes", func(b *bench) { b.write(wholeOurs, 0o600) }, wholeOurs, []string{"~/.app/tool.conf: written"}},
		{"the file is an earlier form Machines wrote", func(b *bench) {
			earlier(b)
			b.write(wholeEarlier, 0o600)
		}, wholeOurs, []string{"~/.app/tool.conf: written"}},
		{"the file is one byte from an earlier form", func(b *bench) {
			earlier(b)
			b.write(wholeEarlier+"\n", 0o600)
		}, wholeEarlier + "\n", []string{wholeLeft}},
	} {
		t.Run(c.name, func(t *testing.T) {
			b := newBench(t, catalog.WriteFile, wholeOurs, ".app/tool.conf")
			c.make(b)
			if got := b.whole(settings.Write{}); !slices.Equal(got, c.said) {
				t.Errorf("said %q, want %q", got, c.said)
			}
			if got := b.read(); got != c.body {
				t.Errorf("the file reads %q, want %q", got, c.body)
			}
		})
	}
}

func TestOneFileOfTheOwnersLeavesEveryFileOfTheSetting(t *testing.T) {
	// invariant: the check runs before the first write: a setting of two
	// files, one of them the owner's, writes neither.
	b := newBench(t, catalog.WriteFile, wholeOurs, ".app/tool.conf")
	b.setting.Effect = catalog.Dotfiles{Mode: catalog.WriteFile, Files: []catalog.Copy{{From: b.first().From, To: "~/.app/other.conf"}, b.first()}}
	b.write(wholeMine, 0o600)
	if got := b.whole(settings.Write{}); !slices.Equal(got, []string{wholeLeft}) {
		t.Errorf("said %q, want %q", got, []string{wholeLeft})
	}
	if !b.gone(b.home + "/.app/other.conf") {
		t.Error("the setting's other file was written beside the owner's file it left")
	}
	if got := b.read(); got != wholeMine {
		t.Errorf("the file reads %q, want %q", got, wholeMine)
	}
}
