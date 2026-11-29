package dotfile_test

import (
	"errors"
	"io/fs"
	"slices"
	"strings"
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

var errFull = errors.New("no space left on device")

// value: the bench's disk, filling as one file is written: a write in
// place has already cut that file and leaves half of the new text, a
// replace leaves it as it was; with back set, the replace that would put
// that other file back as it was is refused too.
type filling struct {
	disk
	at, back string
	puts     map[string]int
}

func (f filling) WriteFile(p string, data []byte, perm fs.FileMode) error {
	if strings.HasSuffix(p, f.at) {
		_ = f.disk.WriteFile(p, data[:len(data)/2], perm)
		return errFull
	}
	return f.disk.WriteFile(p, data, perm)
}

func (f filling) Replace(p string, data []byte, perm fs.FileMode) error {
	f.puts[p]++
	if strings.HasSuffix(p, f.at) || (f.back != "" && strings.HasSuffix(p, f.back) && f.puts[p] > 1) {
		return errFull
	}
	return f.disk.Replace(p, data, perm)
}

func (b *bench) four(files filling) {
	b.t.Helper()
	b.over(files, b.ours)
	from := b.first().From
	b.setting.Effect = catalog.Dotfiles{Mode: catalog.WriteFile, Files: []catalog.Copy{
		b.first(), {From: from, To: "~/.app/made/a.conf"}, {From: from, To: "~/.app/b.conf"}, {From: from, To: "~/.app/c.conf"},
	}}
	b.write(wholeMine, 0o640)
}

func TestAWriteThatFailsOnOneFileLeavesEveryFileOfTheSettingAsItWas(t *testing.T) {
	b := newBench(t, catalog.WriteFile, wholeOurs, ".app/tool.conf")
	b.four(filling{disk: b.files, at: "/.app/b.conf", puts: map[string]int{}})

	change, err := b.applier.Apply(t.Context(), b.setting, nil, settings.Write{Replace: true})

	if want := "~/.app/b.conf was not written, and every file of the setting is as it was"; !errors.Is(err, errFull) || !strings.Contains(err.Error(), want) {
		t.Errorf("Apply = %v, want the disk's refusal saying %q", err, want)
	}
	if got := said(change.Steps); len(got) != 0 {
		t.Errorf("the failed apply said %q, want no file said written", got)
	}
	if got := b.read(); got != wholeMine {
		t.Errorf("the owner's file reads %q, want it back as it was, %q", got, wholeMine)
	}
	if info, err := b.files.Stat(b.file); err != nil || info.Mode().Perm() != 0o640 {
		t.Errorf("the owner's file has mode %v, %v; want 0640 back", info, err)
	}
	for _, name := range []string{"made/a.conf", "b.conf", "c.conf"} {
		if !b.gone(b.home + "/.app/" + name) {
			t.Errorf("~/.app/%s is there after the failed apply; want none of the setting's files written", name)
		}
	}
}

func TestAFileAFailedWriteCouldNotPutBackIsNamedWithWhatItHolds(t *testing.T) {
	b := newBench(t, catalog.WriteFile, wholeOurs, ".app/tool.conf")
	b.four(filling{disk: b.files, at: "/.app/b.conf", back: "/.app/tool.conf", puts: map[string]int{}})

	_, err := b.applier.Apply(t.Context(), b.setting, nil, settings.Write{Replace: true})

	if want := "~/.app/b.conf was not written, and ~/.app/tool.conf could not be put back as it was: it holds what Machines writes"; err == nil || !strings.Contains(err.Error(), want) {
		t.Errorf("Apply = %v, want it to say %q", err, want)
	}
	if got := b.read(); got != wholeOurs {
		t.Errorf("the file reads %q, want what the sentence says it holds, %q", got, wholeOurs)
	}
	if !b.gone(b.home+"/.app/made/a.conf") || !b.gone(b.home+"/.app/b.conf") {
		t.Error("the files that could be taken back were not")
	}
}
