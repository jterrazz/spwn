package contracttest

import (
	"bytes"
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the real door below root, as the program composes it, for the proofs of a brick that keeps its files
// through it.
func Door(root string) (contract.Files, error) {
	return system.Folder(root)
}

// value: what a suite lays below the root of the files it proves, and reads back from it, by the same names.
type Ground interface {
	Lay(name string, data []byte, mode contract.Permissions)
	Folder(name string)
	// value: the bytes and the mode of a name, whether it is a file, whether it is a folder.
	Holds(name string) ([]byte, contract.Permissions, bool, bool)
	// value: the names right under a folder, sorted; `.` is the root.
	Names(folder string) []string
}

// invariant: every adapter of Files passes this suite, the fake included: names, bounds, what was seen, modes, and
// archives. What only a real folder can hold, a link, a second name, an owner, a pipe, is the suite Hazards.
func Files(t *testing.T, open func(t *testing.T) (contract.Files, Ground)) {
	ctx := context.Background()

	t.Run("a file is read with what was seen of it", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay(".config/git/config", []byte("[user]\n"), 0o644)
		read, err := files.Read(ctx, ".config/git/config", 1024)
		if err != nil || string(read.Bytes) != "[user]\n" || !read.Seen.There || read.Seen.Sum == "" {
			t.Errorf("got %+v, %v", read, err)
		}
	})
	t.Run("a name that leaves its folder by its letters is refused, before anything is opened", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("kept", []byte("kept"), 0o644)
		for _, name := range []string{"", "/etc/passwd", "../kept", "a/../kept", "./kept", "a//kept", "kept/", "a/.", "nul\x00"} {
			if _, err := files.Read(ctx, name, 1024); !is(err, contract.Outside) {
				t.Errorf("read %q: got %v", name, err)
			}
			if err := files.Write(ctx, name, []byte("x"), 0o644, contract.Seen{}); !is(err, contract.Outside) {
				t.Errorf("write %q: got %v", name, err)
			}
		}
		if data, _, _, _ := ground.Holds("kept"); string(data) != "kept" {
			t.Errorf("kept is now %q", data)
		}
	})
	t.Run("a file that is not there is said so", func(t *testing.T) {
		files, _ := open(t)
		if _, err := files.Read(ctx, "absent", 1024); !is(err, contract.NoFile) {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a file past its bound is refused, and one at its bound is read", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("four", []byte("four"), 0o644)
		if _, err := files.Read(ctx, "four", 3); !is(err, contract.TooLarge) {
			t.Errorf("got %v", err)
		}
		if read, err := files.Read(ctx, "four", 4); err != nil || string(read.Bytes) != "four" {
			t.Errorf("got %+v, %v", read, err)
		}
	})
	t.Run("a file named as a folder is not read through", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("plain", []byte("plain"), 0o644)
		if _, err := files.Read(ctx, "plain/inside", 1024); !is(err, contract.NoFolder) {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a folder is no file to read", func(t *testing.T) {
		files, ground := open(t)
		ground.Folder("kept")
		if _, err := files.Read(ctx, "kept", 1024); !is(err, contract.NotAFile) {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a write replaces a file seen whole, and keeps its mode, a strict one never widened", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay(".ssh/config", []byte("Host old\n"), 0o600)
		read, _ := files.Read(ctx, ".ssh/config", 1024)
		if err := files.Write(ctx, ".ssh/config", []byte("Host new\n"), 0o644, read.Seen); err != nil {
			t.Fatal(err)
		}
		if data, mode, _, _ := ground.Holds(".ssh/config"); string(data) != "Host new\n" || mode != 0o600 {
			t.Errorf("got %q at %o", data, mode)
		}
		if names := ground.Names(".ssh"); !slices.Equal(names, []string{"config"}) {
			t.Errorf("the folder holds %v", names)
		}
	})
	t.Run("a new file seen absent is made at its mode", func(t *testing.T) {
		files, ground := open(t)
		ground.Folder(".config")
		if err := files.Write(ctx, ".config/spwn", []byte("on\n"), 0o640, contract.Seen{}); err != nil {
			t.Fatal(err)
		}
		if data, mode, _, _ := ground.Holds(".config/spwn"); string(data) != "on\n" || mode != 0o640 {
			t.Errorf("got %q at %o", data, mode)
		}
	})
	t.Run("a new file asked setuid, setgid and sticky is made at its nine bits alone", func(t *testing.T) {
		files, ground := open(t)
		ground.Folder("bin")
		if err := files.Write(ctx, "bin/tool", []byte("#!/bin/sh\n"), 0o7755, contract.Seen{}); err != nil {
			t.Fatal(err)
		}
		if _, mode, isFile, _ := ground.Holds("bin/tool"); !isFile || mode != 0o755 {
			t.Errorf("the file is at %o", mode)
		}
	})
	t.Run("a write over a file changed since its read is refused, and the change kept", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("authorized_keys", []byte("one\n"), 0o600)
		read, _ := files.Read(ctx, "authorized_keys", 1024)
		ground.Lay("authorized_keys", []byte("one\ntwo\n"), 0o600)
		if err := files.Write(ctx, "authorized_keys", []byte("three\n"), 0o600, read.Seen); !is(err, contract.Changed) {
			t.Errorf("got %v", err)
		}
		if data, _, _, _ := ground.Holds("authorized_keys"); string(data) != "one\ntwo\n" {
			t.Errorf("got %q", data)
		}
	})
	t.Run("a file seen absent lands only where no name is", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("arrived", []byte("theirs"), 0o644)
		if err := files.Write(ctx, "arrived", []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Changed) {
			t.Errorf("got %v", err)
		}
		if data, _, _, _ := ground.Holds("arrived"); string(data) != "theirs" {
			t.Errorf("got %q", data)
		}
	})
	t.Run("a file seen that has gone is not made again", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("gone", []byte("was"), 0o644)
		read, _ := files.Read(ctx, "gone", 1024)
		if err := files.Remove(ctx, "gone", read.Seen); err != nil {
			t.Fatal(err)
		}
		if err := files.Write(ctx, "gone", []byte("again"), 0o644, read.Seen); !is(err, contract.Changed) {
			t.Errorf("got %v", err)
		}
		if _, _, isFile, _ := ground.Holds("gone"); isFile {
			t.Error("it was made again")
		}
	})
	t.Run("a write makes no folder, and leaves none", func(t *testing.T) {
		files, ground := open(t)
		if err := files.Write(ctx, "new/deep/file", []byte("x"), 0o644, contract.Seen{}); !is(err, contract.NoFolder) {
			t.Errorf("got %v", err)
		}
		if names := ground.Names("."); len(names) != 0 {
			t.Errorf("the root holds %v", names)
		}
	})
	t.Run("a removal takes a file seen, refuses a file changed, and never takes a folder", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("held/file", []byte("one"), 0o644)
		read, _ := files.Read(ctx, "held/file", 1024)
		ground.Lay("held/file", []byte("two"), 0o644)
		if err := files.Remove(ctx, "held/file", read.Seen); !is(err, contract.Changed) {
			t.Errorf("changed: got %v", err)
		}
		if err := files.Remove(ctx, "held", contract.Seen{}); !is(err, contract.NotAFile) {
			t.Errorf("a folder: got %v", err)
		}
		read, _ = files.Read(ctx, "held/file", 1024)
		if err := files.Remove(ctx, "held/file", read.Seen); err != nil {
			t.Fatal(err)
		}
		if _, _, isFile, _ := ground.Holds("held/file"); isFile {
			t.Error("the file is still there")
		}
		if _, _, _, isFolder := ground.Holds("held"); !isFolder {
			t.Error("its folder went with it")
		}
	})
	t.Run("a folder is listed by the names right under it, sorted, the root as .", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("store/plugins/zsh/entry.yaml", []byte("x"), 0o644)
		ground.Folder("store/plugins/git")
		ground.Lay("store/notes", []byte("x"), 0o644)
		if names, err := files.List(ctx, "store/plugins"); err != nil || !slices.Equal(names, []string{"git", "zsh"}) {
			t.Errorf("got %v, %v", names, err)
		}
		if names, err := files.List(ctx, "."); err != nil || !slices.Equal(names, []string{"store"}) {
			t.Errorf("the root: got %v, %v", names, err)
		}
	})
	t.Run("a folder not there, or a file, is no folder to list, and a name that leaves is refused", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("plain", []byte("x"), 0o644)
		for name, mode := range map[string]failure.Mode{"absent": contract.NoFolder, "plain": contract.NoFolder, "../up": contract.Outside, "/etc": contract.Outside} {
			if names, err := files.List(ctx, name); !is(err, mode) {
				t.Errorf("%s: got %v, %v", name, names, err)
			}
		}
	})
	t.Run("a folder is made with every folder on its way, and one there is kept with what it holds", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay(".spwn/kept", []byte("kept"), 0o644)
		if err := files.Make(ctx, ".spwn/histories/engine"); err != nil {
			t.Fatal(err)
		}
		if _, _, _, isFolder := ground.Holds(".spwn/histories/engine"); !isFolder {
			t.Error("the folder was not made")
		}
		if err := files.Make(ctx, ".spwn/histories/engine"); err != nil {
			t.Errorf("made again: got %v", err)
		}
		if names := ground.Names(".spwn"); !slices.Equal(names, []string{"histories", "kept"}) {
			t.Errorf("the folder holds %v", names)
		}
	})
	t.Run("a folder is never made over a file nor through one, and a name that leaves is refused", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("plain", []byte("plain"), 0o644)
		for name, mode := range map[string]failure.Mode{"plain": contract.NotAFile, "plain/inside": contract.NotAFile, "../up": contract.Outside, "a/./b": contract.Outside} {
			if err := files.Make(ctx, name); !is(err, mode) {
				t.Errorf("%s: got %v", name, err)
			}
		}
		if data, _, isFile, _ := ground.Holds("plain"); !isFile || string(data) != "plain" {
			t.Errorf("plain is now %q", data)
		}
		if names := ground.Names("."); !slices.Equal(names, []string{"plain"}) {
			t.Errorf("the root holds %v", names)
		}
	})
	Discard(t, open)
	Unpack(t, open)
	Trees(t, open)
	Exchange(t, open)
}

// invariant: two names of one folder trade places and trade back, a folder discarded leaves nothing under its name,
// and a file is never discarded.
func Exchange(t *testing.T, open func(t *testing.T) (contract.Files, Ground)) {
	ctx := context.Background()
	t.Run("two folders of one folder trade places, and trade back", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("apps/Spwn.app/version", []byte("1"), 0o644)
		ground.Lay("apps/.Spwn.app.next/version", []byte("2"), 0o644)
		if err := files.Exchange(ctx, "apps/Spwn.app", "apps/.Spwn.app.next"); err != nil {
			t.Fatal(err)
		}
		if data, _, _, _ := ground.Holds("apps/Spwn.app/version"); string(data) != "2" {
			t.Errorf("the place holds %q", data)
		}
		if data, _, _, _ := ground.Holds("apps/.Spwn.app.next/version"); string(data) != "1" {
			t.Errorf("the other holds %q", data)
		}
		if err := files.Exchange(ctx, "apps/Spwn.app", "apps/.Spwn.app.next"); err != nil {
			t.Fatal(err)
		}
		if data, _, _, _ := ground.Holds("apps/Spwn.app/version"); string(data) != "1" {
			t.Errorf("traded back, the place holds %q", data)
		}
	})
	t.Run("a name that is not there trades with nothing, and nothing moves", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("apps/Spwn.app/version", []byte("1"), 0o644)
		if err := files.Exchange(ctx, "apps/Spwn.app", "apps/absent"); !is(err, contract.NoFile) {
			t.Errorf("got %v", err)
		}
		if names := ground.Names("apps"); !slices.Equal(names, []string{"Spwn.app"}) {
			t.Errorf("the folder holds %v", names)
		}
	})
	t.Run("two names of two folders do not trade", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("apps/Spwn.app/version", []byte("1"), 0o644)
		ground.Lay("other/Spwn.app/version", []byte("2"), 0o644)
		if err := files.Exchange(ctx, "apps/Spwn.app", "other/Spwn.app"); !is(err, contract.Apart) {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a name that leaves its folder by its letters trades with nothing", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("apps/Spwn.app/version", []byte("1"), 0o644)
		if err := files.Exchange(ctx, "apps/Spwn.app", "apps/../kept"); !is(err, contract.Outside) {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a folder discarded leaves nothing under its name, and its neighbours stay", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("state/spwn/logs/engine.log", []byte("line"), 0o600)
		ground.Lay("state/spwn/memory", []byte("rows"), 0o600)
		ground.Lay("state/other/kept", []byte("kept"), 0o600)
		if err := files.Discard(ctx, "state/spwn"); err != nil {
			t.Fatal(err)
		}
		if names := ground.Names("state"); !slices.Equal(names, []string{"other"}) {
			t.Errorf("the folder holds %v", names)
		}
		if data, _, _, _ := ground.Holds("state/other/kept"); string(data) != "kept" {
			t.Errorf("the neighbour holds %q", data)
		}
	})
	t.Run("a file is never discarded, nor a name that is not there", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("state/notes", []byte("mine"), 0o600)
		for _, name := range []string{"state/notes", "state/absent"} {
			if err := files.Discard(ctx, name); !is(err, contract.NoFolder) {
				t.Errorf("%s: got %v", name, err)
			}
		}
		if data, _, _, _ := ground.Holds("state/notes"); string(data) != "mine" {
			t.Errorf("the file holds %q", data)
		}
	})
	t.Run("a file or a folder at the name of a link is kept, and a name that is not there is said absent", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("bin/spwn", []byte("theirs"), 0o755)
		ground.Folder("bin/tools")
		for _, name := range []string{"bin/spwn", "bin/tools"} {
			if err := files.Unlink(ctx, name, "/Applications/Spwn.app/spwn"); !is(err, contract.Elsewhere) {
				t.Errorf("%s: got %v", name, err)
			}
		}
		if err := files.Unlink(ctx, "bin/absent", "/Applications/Spwn.app/spwn"); !is(err, contract.NoFile) {
			t.Errorf("absent: got %v", err)
		}
		if names := ground.Names("bin"); !slices.Equal(names, []string{"spwn", "tools"}) {
			t.Errorf("the folder holds %v", names)
		}
	})
}

// invariant: a folder is discarded whole, reached as List reaches it, by a name judged as a file's is.
func Discard(t *testing.T, open func(t *testing.T) (contract.Files, Ground)) {
	ctx := context.Background()
	t.Run("a folder is discarded whole, and what is beside it is kept", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("agents/neo/agent.yaml", []byte("name: neo\n"), 0o644)
		ground.Lay("agents/neo/journal/day.md", []byte("x"), 0o644)
		ground.Lay("agents/neon/agent.yaml", []byte("name: neon\n"), 0o644)
		if err := files.Discard(ctx, "agents/neo"); err != nil {
			t.Fatal(err)
		}
		if names := ground.Names("agents"); !slices.Equal(names, []string{"neon"}) {
			t.Errorf("the folder holds %v", names)
		}
		if data, _, _, _ := ground.Holds("agents/neon/agent.yaml"); string(data) != "name: neon\n" {
			t.Errorf("its neighbour is now %q", data)
		}
	})
	t.Run("a file is never discarded, and both it and nothing are no folder", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("agents/neo", []byte("a file"), 0o644)
		if err := files.Discard(ctx, "agents/neo"); !is(err, contract.NoFolder) {
			t.Errorf("a file: got %v", err)
		}
		if err := files.Discard(ctx, "agents/ghost"); !is(err, contract.NoFolder) {
			t.Errorf("nothing: got %v", err)
		}
		if data, _, _, _ := ground.Holds("agents/neo"); string(data) != "a file" {
			t.Errorf("the file is now %q", data)
		}
	})
	t.Run("a folder named to leave its folder by its letters is neither listed nor discarded", func(t *testing.T) {
		files, ground := open(t)
		ground.Lay("kept/file", []byte("kept"), 0o644)
		for _, name := range []string{"", "/", "..", "../kept", "a/../kept", "./kept", "kept/", "kept/.", "nul\x00"} {
			if _, err := files.List(ctx, name); !is(err, contract.Outside) {
				t.Errorf("list %q: got %v", name, err)
			}
			if err := files.Discard(ctx, name); !is(err, contract.Outside) {
				t.Errorf("discard %q: got %v", name, err)
			}
		}
		if data, _, _, _ := ground.Holds("kept/file"); string(data) != "kept" {
			t.Errorf("kept is now %q", data)
		}
	})
}

// invariant: an archive lands whole or not at all, in either form: a zip, a gzipped tar.
func Unpack(t *testing.T, open func(t *testing.T) (contract.Files, Ground)) {
	ctx := context.Background()
	bounds := contract.Bounds{Most: 1 << 20, MostEach: 1 << 16, Entries: 64}
	plain := []Entry{{Name: "skill/"}, {Name: "skill/SKILL.md", Body: "# skill\n"}, {Name: "skill/bin/run", Body: "#!/bin/sh\n", Runs: true}}
	for _, form := range []struct {
		name  string
		write func(...Entry) []byte
	}{{"zip", Zip}, {"tar.gz", TarGz}} {
		t.Run("a "+form.name+" of plain files lands whole where nothing is", func(t *testing.T) {
			files, ground := open(t)
			ground.Folder("skills")
			if err := files.Unpack(ctx, form.write(plain...), "skills/review", bounds); err != nil {
				t.Fatal(err)
			}
			if data, mode, isFile, _ := ground.Holds("skills/review/skill/SKILL.md"); !isFile || string(data) != "# skill\n" || mode != 0o644 {
				t.Errorf("got %q at %o", data, mode)
			}
			if _, mode, isFile, _ := ground.Holds("skills/review/skill/bin/run"); !isFile || mode != 0o755 {
				t.Errorf("the program is at %o", mode)
			}
			if names := ground.Names("skills"); !slices.Equal(names, []string{"review"}) {
				t.Errorf("the folder holds %v", names)
			}
		})
		t.Run("a "+form.name+" entry asked setuid and setgid lands at the bits it runs with alone", func(t *testing.T) {
			files, ground := open(t)
			ground.Folder("skills")
			raised := []Entry{{Name: "run", Body: "#!/bin/sh\n", Runs: true, Setuid: true}, {Name: "notes", Body: "x", Setuid: true}}
			if err := files.Unpack(ctx, form.write(raised...), "skills/review", bounds); err != nil {
				t.Fatal(err)
			}
			for name, want := range map[string]contract.Permissions{"run": 0o755, "notes": 0o644} {
				if _, mode, isFile, _ := ground.Holds("skills/review/" + name); !isFile || mode != want {
					t.Errorf("%s is at %o, want %o", name, mode, want)
				}
			}
		})
		t.Run("a "+form.name+" never lands over a name taken", func(t *testing.T) {
			files, ground := open(t)
			ground.Lay("skills/review/mine", []byte("mine"), 0o644)
			if err := files.Unpack(ctx, form.write(plain...), "skills/review", bounds); !is(err, contract.Taken) {
				t.Errorf("got %v", err)
			}
			if names := ground.Names("skills/review"); !slices.Equal(names, []string{"mine"}) {
				t.Errorf("the folder holds %v", names)
			}
		})
		for _, hostile := range []struct {
			does  string
			entry Entry
		}{
			{"climbs", Entry{Name: "../../escaped", Body: "x"}},
			{"is absolute", Entry{Name: "/tmp/escaped", Body: "x"}},
			{"climbs from inside", Entry{Name: "skill/../../escaped", Body: "x"}},
			{"is a link", Entry{Name: "skill/link", Link: "/etc/passwd"}},
			{"is written twice", Entry{Name: "skill/SKILL.md", Body: "again"}},
			{"holds a backslash", Entry{Name: "skill\\..\\escaped", Body: "x"}},
			{"is under a file", Entry{Name: "skill/SKILL.md/inside", Body: "x"}},
		} {
			t.Run("a "+form.name+" with an entry that "+hostile.does+" is refused, and nothing of it lands", func(t *testing.T) {
				files, ground := open(t)
				ground.Folder("skills")
				if err := files.Unpack(ctx, form.write(append(slices.Clone(plain), hostile.entry)...), "skills/review", bounds); !is(err, contract.Hostile) {
					t.Errorf("got %v", err)
				}
				if names := ground.Names("skills"); len(names) != 0 {
					t.Errorf("the folder holds %v", names)
				}
				if names := ground.Names("."); !slices.Equal(names, []string{"skills"}) {
					t.Errorf("the root holds %v", names)
				}
			})
		}
		t.Run("a "+form.name+" past its bound in all is refused, though each entry is within its own", func(t *testing.T) {
			files, ground := open(t)
			ground.Folder("skills")
			var many []Entry
			for _, name := range []string{"a", "b", "c", "d", "e"} {
				many = append(many, Entry{Name: name, Body: strings.Repeat("x", 300)})
			}
			if err := files.Unpack(ctx, form.write(many...), "skills/review", contract.Bounds{Most: 1000, MostEach: 400, Entries: 64}); !is(err, contract.Overflowing) {
				t.Errorf("got %v", err)
			}
			if names := ground.Names("skills"); len(names) != 0 {
				t.Errorf("the folder holds %v", names)
			}
		})
		t.Run("a "+form.name+" with one entry past its own bound is refused", func(t *testing.T) {
			files, ground := open(t)
			ground.Folder("skills")
			big := Entry{Name: "big", Body: string(bytes.Repeat([]byte("x"), 401))}
			if err := files.Unpack(ctx, form.write(big), "skills/review", contract.Bounds{Most: 1000, MostEach: 400, Entries: 64}); !is(err, contract.Overflowing) {
				t.Errorf("got %v", err)
			}
		})
		t.Run("a "+form.name+" past its count of entries is refused", func(t *testing.T) {
			files, ground := open(t)
			ground.Folder("skills")
			if err := files.Unpack(ctx, form.write(plain...), "skills/review", contract.Bounds{Most: 1000, MostEach: 400, Entries: 2}); !is(err, contract.Overflowing) {
				t.Errorf("got %v", err)
			}
		})
	}
	t.Run("a tar with an entry that is a second name of a file before it is refused, and nothing of it lands", func(t *testing.T) {
		files, ground := open(t)
		ground.Folder("skills")
		hard := append(slices.Clone(plain), Entry{Name: "skill/again", Hard: "skill/SKILL.md"})
		if err := files.Unpack(ctx, TarGz(hard...), "skills/review", bounds); !is(err, contract.Hostile) {
			t.Errorf("got %v", err)
		}
		if names := ground.Names("skills"); len(names) != 0 {
			t.Errorf("the folder holds %v", names)
		}
	})
	t.Run("bytes that are no archive are refused", func(t *testing.T) {
		files, ground := open(t)
		ground.Folder("skills")
		if err := files.Unpack(ctx, []byte("not an archive at all"), "skills/review", bounds); !is(err, contract.Hostile) {
			t.Errorf("got %v", err)
		}
	})
}
