package domain_test

import (
	"strings"
	"testing"

	"spwn.sh/core/machine/setting/internal/domain"
)

var (
	path    = domain.Mark{Space: "setting", Name: "path", Comment: "#"}
	shell   = domain.Mark{Space: "plugin", Name: "path", Comment: "#"}
	before  = "# the owner's own lines\nexport EDITOR=vi\n"
	after   = "alias ll='ls -l'\n# his last line\n"
	block   = "# >>> spwn setting path >>>\nexport PATH=$HOME/bin:$PATH\n# <<< spwn setting path <<<\n"
	written = before + block + after
)

// invariant: a block is the only part of a file Spwn writes: the owner's lines before and after it are the same bytes
// once it is replaced, and once it is taken back the file is his file again, byte for byte.
func TestTheOwnersLinesAroundABlockAreTheSameBytes(t *testing.T) {
	replaced, outcome, err := domain.Put(written, path, "export PATH=$HOME/tools:$PATH", "export PATH=$HOME/bin:$PATH", true)
	if err != nil || outcome != domain.Written {
		t.Fatalf("replaced: %q, %v", outcome, err)
	}
	if !strings.HasPrefix(replaced, before) || !strings.HasSuffix(replaced, after) {
		t.Errorf("the owner's lines moved:\n%s", replaced)
	}
	if want := before + strings.Replace(block, "bin", "tools", 1) + after; replaced != want {
		t.Errorf("replaced:\n%q\nwant\n%q", replaced, want)
	}
	taken, outcome, err := domain.Take(replaced, path, "export PATH=$HOME/tools:$PATH")
	if err != nil || outcome != domain.Taken || taken != before+after {
		t.Errorf("taken back: %q, %v:\n%q", outcome, err, taken)
	}
}

// invariant: a block that is not there lands at the end; a last line with no line end is given one first, and the end
// marker always ends its own line, so what an installer appends later is never glued to it.
func TestANewBlockLandsAtTheEndAndItsEndMarkerEndsItsLine(t *testing.T) {
	for _, file := range []string{"", "export EDITOR=vi\n", "# >>> spwn plugin path >>>\nx\n# <<< spwn plugin path <<<"} {
		put, outcome, err := domain.Put(file, path, "export PATH=$HOME/bin:$PATH", "", false)
		if err != nil || outcome != domain.Written {
			t.Fatalf("%q: %q, %v", file, outcome, err)
		}
		if !strings.HasPrefix(put, file) || !strings.HasSuffix(put, "\n"+block) && put != block {
			t.Errorf("%q: put\n%q", file, put)
		}
		appended := put + "export INSTALLER=1\n"
		if found, err := domain.Find(appended, path); err != nil || !found.There {
			t.Errorf("%q: a line appended after the block breaks it: %v", file, err)
		}
	}
}

// invariant: a block has its own marker namespace: a setting's block and a plugin's block of one name never touch each
// other.
func TestTwoSpacesOfOneNameNeverTouchEachOther(t *testing.T) {
	theirs := "# >>> spwn plugin path >>>\neval \"$(brew shellenv)\"\n# <<< spwn plugin path <<<\n"
	put, _, err := domain.Put(theirs, path, "export PATH=$HOME/bin:$PATH", "", false)
	if err != nil || put != theirs+block {
		t.Fatalf("put beside the other space: %v\n%q", err, put)
	}
	taken, outcome, err := domain.Take(put, shell, "eval \"$(brew shellenv)\"")
	if err != nil || outcome != domain.Taken || taken != block {
		t.Errorf("the plugin's block taken back: %q, %v\n%q", outcome, err, taken)
	}
}

// invariant: markers that do not pair are damage, said by their lines, and the file is not written.
func TestDamageIsSaidByItsLines(t *testing.T) {
	for file, want := range map[string]string{
		"# >>> spwn setting path >>>\na\n# >>> spwn setting path >>>\nb\n# <<< spwn setting path <<<\n": "its start at line 1 is met again at line 3, before its end",
		"a\n# <<< spwn setting path <<<\n":                        "its end at line 2 has no start",
		"a\nb\n# >>> spwn setting path >>>\nc\n":                  "its start at line 3 never ends",
		block + "x\n" + block:                                     "a second block starts at line 5",
		"# >>> spwn setting path >>>\na\n# >>> spwn setting path": "its start at line 1 never ends",
	} {
		_, err := domain.Find(file, path)
		if err == nil || err.Error() != "the block setting path is damaged: "+want {
			t.Errorf("%q: got %v, want %s", file, err, want)
		}
		if put, _, err := domain.Put(file, path, "y", "", false); err == nil || put != file {
			t.Errorf("%q: a damaged file is written: %q", file, put)
		}
		if taken, _, err := domain.Take(file, path, "a"); err == nil || taken != file {
			t.Errorf("%q: a damaged file is taken back: %q", file, taken)
		}
	}
}

// invariant: a block the owner edited, or one Spwn has no record of, is his: it is left and said, both when a value is
// set and when it is taken back. One he deleted since Spwn wrote it is his choice too: a value set is not written back,
// and taken back it is said not there.
func TestABlockTheOwnerHoldsIsLeftAndSaid(t *testing.T) {
	edited := strings.Replace(written, "bin", "mine", 1)
	for _, c := range []struct {
		does           string
		file, wrote    string
		held           bool
		outcome        domain.Outcome
		putIsUnchanged bool
	}{
		{"edited since Spwn wrote it", edited, "export PATH=$HOME/bin:$PATH", true, domain.Owners, true},
		{"already as Spwn writes it, with no record", strings.Replace(written, "bin", "new", 1), "", false, domain.Already, true},
		{"there with no record", written, "", false, domain.Owners, true},
		{"deleted since Spwn wrote it", before + after, "export PATH=$HOME/bin:$PATH", true, domain.Deleted, true},
		{"deleted with its whole file", "", "export PATH=$HOME/bin:$PATH", true, domain.Deleted, true},
	} {
		put, outcome, err := domain.Put(c.file, path, "export PATH=$HOME/new:$PATH", c.wrote, c.held)
		if err != nil || outcome != c.outcome || put != c.file {
			t.Errorf("%s: %q, %v\n%q", c.does, outcome, err, put)
		}
	}
	if taken, outcome, err := domain.Take(edited, path, "export PATH=$HOME/bin:$PATH"); err != nil || outcome != domain.Owners || taken != edited {
		t.Errorf("an edited block taken back: %q, %v", outcome, err)
	}
	if taken, outcome, err := domain.Take(before+after, path, "export PATH=$HOME/bin:$PATH"); err != nil || outcome != domain.Absent || taken != before+after {
		t.Errorf("a deleted block taken back: %q, %v", outcome, err)
	}
}
