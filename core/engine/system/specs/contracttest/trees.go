package contracttest

import (
	"context"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"spwn.sh/core/engine/system/contract"
)

// invariant: every adapter of Files erases and moves a folder as the contract says, the fake included: an erase takes
// the folder whole and nothing beside it; a move lands every file at its bytes and its mode and takes the source, never
// lands over a name taken, and leaves the source whole when it is interrupted before it lands.
func Trees(t *testing.T, open func(t *testing.T) (contract.Files, Ground)) {
	ctx := context.Background()
	lay := func(ground Ground) {
		ground.Lay(".npm/_cacache/index", []byte("index"), 0o644)
		ground.Lay(".npm/_cacache/content/a1", []byte("content"), 0o600)
		ground.Folder(".npm/_logs")
		ground.Lay(".npmrc", []byte("cache=~/.npm\n"), 0o644)
	}
	whole := func(t *testing.T, ground Ground) {
		t.Helper()
		for name, want := range map[string]string{".npm/_cacache/index": "index", ".npm/_cacache/content/a1": "content"} {
			if data, _, isFile, _ := ground.Holds(name); !isFile || string(data) != want {
				t.Errorf("%s is now %q", name, data)
			}
		}
		if _, _, _, isFolder := ground.Holds(".npm/_logs"); !isFolder {
			t.Error("the empty folder of the source is gone")
		}
	}

	t.Run("an erase takes a folder with everything under it, and nothing beside it", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		if err := files.Erase(ctx, ".npm"); err != nil {
			t.Fatal(err)
		}
		if names := ground.Names("."); !slices.Equal(names, []string{".npmrc"}) {
			t.Errorf("the root holds %v", names)
		}
		for _, name := range []string{".npm/_cacache/index", ".npm/_cacache/content/a1", ".npm/_logs"} {
			if _, _, isFile, isFolder := ground.Holds(name); isFile || isFolder {
				t.Errorf("%s is still there", name)
			}
		}
		if data, _, _, _ := ground.Holds(".npmrc"); string(data) != "cache=~/.npm\n" {
			t.Errorf("the file beside it is now %q", data)
		}
	})
	t.Run("an erase of a folder not there, or of a file, is said so, and a name that leaves is refused", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		if err := files.Erase(ctx, ".cache"); !is(err, contract.NoFolder) {
			t.Errorf("absent: got %v", err)
		}
		if err := files.Erase(ctx, ".npmrc"); !is(err, contract.NoFolder) {
			t.Errorf("a file: got %v", err)
		}
		for _, name := range []string{"", ".", "/", "..", "../.npm", ".npm/.."} {
			if err := files.Erase(ctx, name); !is(err, contract.Outside) {
				t.Errorf("erase %q: got %v", name, err)
			}
		}
		whole(t, ground)
	})
	t.Run("a name is under a folder that holds it, made or not yet, and under no folder that is not there or beside it", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		ground.Folder(".cache")
		for name, want := range map[string]bool{".npm": true, ".npm/_cacache/index": true, ".npm/not/yet": true, ".cache/npm": false, ".npmrc": false} {
			if under, err := files.Under(ctx, name, []string{".npm", ".absent"}); err != nil || under != want {
				t.Errorf("%s: under %v, %v; want %v", name, under, err, want)
			}
		}
		if _, err := files.Under(ctx, ".npm", []string{"../.npm"}); !is(err, contract.Outside) {
			t.Errorf("a folder that leaves: got %v", err)
		}
		whole(t, ground)
	})
	t.Run("a folder has one device and number, read again the same, which no other folder has, and a file has none", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		ground.Folder(".cache")
		first, err := files.Identity(ctx, ".npm/_logs")
		if err != nil {
			t.Fatal(err)
		}
		if again, err := files.Identity(ctx, ".npm/_logs"); err != nil || again != first {
			t.Errorf("read again: %v, %v; want %v", again, err, first)
		}
		if other, err := files.Identity(ctx, ".cache"); err != nil || other == first {
			t.Errorf("another folder: %v, %v; want another than %v", other, err, first)
		}
		for _, name := range []string{".npmrc", ".absent"} {
			if _, err := files.Identity(ctx, name); !is(err, contract.NoFolder) {
				t.Errorf("%s: got %v; want %s", name, err, contract.NoFolder.Code)
			}
		}
		if _, err := files.Identity(ctx, "../.npm"); !is(err, contract.Outside) {
			t.Errorf("a folder that leaves: got %v", err)
		}
	})
	t.Run("a move lands every file at its bytes and its mode, and takes the source", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		ground.Folder(".cache")
		if err := files.Move(ctx, ".npm", ".cache/npm"); err != nil {
			t.Fatal(err)
		}
		if data, mode, isFile, _ := ground.Holds(".cache/npm/_cacache/content/a1"); !isFile || string(data) != "content" || mode != 0o600 {
			t.Errorf("the moved file holds %q at %o", data, mode)
		}
		if data, _, isFile, _ := ground.Holds(".cache/npm/_cacache/index"); !isFile || string(data) != "index" {
			t.Errorf("the moved index holds %q", data)
		}
		if _, _, _, isFolder := ground.Holds(".cache/npm/_logs"); !isFolder {
			t.Error("the empty folder did not move")
		}
		if names := ground.Names("."); !slices.Equal(names, []string{".cache", ".npmrc"}) {
			t.Errorf("the root holds %v", names)
		}
	})
	t.Run("a move never lands over a name taken, and leaves both as they were", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		ground.Lay(".cache/npm/_cacache/index", []byte("theirs"), 0o644)
		if err := files.Move(ctx, ".npm", ".cache/npm"); !is(err, contract.Taken) {
			t.Errorf("got %v", err)
		}
		whole(t, ground)
		if data, _, _, _ := ground.Holds(".cache/npm/_cacache/index"); string(data) != "theirs" {
			t.Errorf("the destination is now %q", data)
		}
	})
	t.Run("a move whose destination has no folder, or whose source is none, is refused and changes nothing", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		if err := files.Move(ctx, ".npm", ".cache/npm"); !is(err, contract.NoFolder) {
			t.Errorf("no folder: got %v", err)
		}
		if err := files.Move(ctx, ".bun", ".cache/bun"); !is(err, contract.NoFolder) {
			t.Errorf("no source: got %v", err)
		}
		whole(t, ground)
	})
	t.Run("a move interrupted before it lands leaves the source whole and nothing at its destination", func(t *testing.T) {
		files, ground := open(t)
		lay(ground)
		ground.Folder(".cache")
		done, cancel := context.WithCancel(ctx)
		cancel()
		if err := files.Move(done, ".npm", ".cache/npm"); !is(err, contract.Interrupted) {
			t.Errorf("got %v", err)
		}
		whole(t, ground)
		if names := ground.Names(".cache"); len(names) != 0 {
			t.Errorf("the destination's folder holds %v", names)
		}
	})
}

// value: a context that is done after a count of asks, so a move is interrupted between two of its files.
type midway struct {
	context.Context
	left *int
}

func (m midway) Err() error {
	if *m.left <= 0 {
		return context.Canceled
	}
	*m.left--
	return nil
}

// invariant: what only a real folder holds in an erase and a move is proved on a real folder: a link under a folder
// is erased as a name and never followed, a folder that is a link or behind one is neither erased nor moved, a move
// refuses a link and a file of two names before anything is copied, and a move interrupted between two files leaves
// the source whole and nothing of its own behind. open answers the files of the folder root.
func TreeHazards(t *testing.T, open func(t *testing.T, root string) contract.Files) {
	ctx := context.Background()
	fresh := func(t *testing.T) (contract.Files, Disk, Disk) {
		home, outside := Disk(t.TempDir()), Disk(t.TempDir())
		outside.Lay("folder/config", []byte("theirs"), 0o644)
		home.Lay(".npm/_cacache/index", []byte("index"), 0o644)
		home.Lay(".npm/_cacache/content/a1", []byte("content"), 0o644)
		home.Lay(".npm/_cacache/content/b2", []byte("more"), 0o644)
		home.Folder(".cache")
		return open(t, string(home)), home, outside
	}
	link := func(t *testing.T, target, at string) {
		t.Helper()
		if err := os.Symlink(target, at); err != nil {
			t.Fatal(err)
		}
	}
	untouched := func(t *testing.T, outside Disk) {
		t.Helper()
		if data, _, _, _ := outside.Holds("folder/config"); string(data) != "theirs" {
			t.Errorf("the file outside is now %q", data)
		}
	}
	whole := func(t *testing.T, home Disk) {
		t.Helper()
		for name, want := range map[string]string{".npm/_cacache/index": "index", ".npm/_cacache/content/a1": "content", ".npm/_cacache/content/b2": "more"} {
			if data, _, _, _ := home.Holds(name); string(data) != want {
				t.Errorf("%s is now %q", name, data)
			}
		}
		if names := home.Names(".cache"); len(names) != 0 {
			t.Errorf("the destination's folder holds %v", names)
		}
	}

	t.Run("an erase takes a link under the folder as a name, and what it names is untouched", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, outside.at("folder"), home.at(".npm/elsewhere"))
		if err := files.Erase(ctx, ".npm"); err != nil {
			t.Fatal(err)
		}
		if names := home.Names("."); !slices.Equal(names, []string{".cache"}) {
			t.Errorf("the home holds %v", names)
		}
		untouched(t, outside)
	})
	t.Run("a folder that is a link, or behind one, is neither erased nor moved, and what it names is untouched", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, outside.at("folder"), home.at("go"))
		home.Folder(".local")
		link(t, string(outside), home.at(".local/share"))
		for _, name := range []string{"go", ".local/share/folder"} {
			if err := files.Erase(ctx, name); !is(err, contract.Link) {
				t.Errorf("erase %s: got %v", name, err)
			}
			if err := files.Move(ctx, name, ".cache/moved"); !is(err, contract.Link) {
				t.Errorf("move %s: got %v", name, err)
			}
		}
		untouched(t, outside)
		whole(t, home)
	})
	t.Run("an erase that fails halfway leaves the folder whole or gone, never a part of it at its name", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Lay(".npm/_logs/kept/a.log", []byte("log"), 0o644)
		t.Cleanup(func() {
			_ = filepath.WalkDir(string(home), func(at string, entry fs.DirEntry, err error) error {
				if err == nil && entry.IsDir() {
					_ = os.Chmod(at, 0o700)
				}
				return nil
			})
		})
		if err := os.Chmod(home.at(".npm/_logs"), 0o500); err != nil {
			t.Fatal(err)
		}
		erased := files.Erase(ctx, ".npm")
		if _, err := os.Lstat(home.at(".npm")); os.IsNotExist(err) {
			return
		}
		if erased == nil {
			t.Fatal("the erase answered no failure and left the folder at its name")
		}
		whole(t, home)
		if data, _, _, _ := home.Holds(".npm/_logs/kept/a.log"); string(data) != "log" {
			t.Errorf("the folder is half erased: its log is now %q", data)
		}
	})
	t.Run("a folder is known by what it is: a name under it is under a link to it, and never under a folder it only names", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, home.at(".npm"), home.at(".cache/elsewhere"))
		link(t, home.at(".npm"), home.at("go"))
		for _, c := range []struct {
			name    string
			folders []string
			want    bool
		}{
			{".npm/_cacache/not/yet", []string{".cache/elsewhere"}, true},
			{".cache/elsewhere/npm", []string{".npm"}, false},
			{"go/npm", []string{".npm"}, false},
			{".cache/npm", []string{"go"}, false},
		} {
			if under, err := files.Under(ctx, c.name, c.folders); err != nil || under != c.want {
				t.Errorf("%s under %v: %v, %v; want %v", c.name, c.folders, under, err, c.want)
			}
		}
		untouched(t, outside)
	})
	t.Run("a move of a folder that holds a link is refused before anything is copied", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, outside.at("folder"), home.at(".npm/_cacache/elsewhere"))
		if err := files.Move(ctx, ".npm", ".cache/npm"); !is(err, contract.Link) {
			t.Errorf("got %v", err)
		}
		untouched(t, outside)
		whole(t, home)
	})
	t.Run("a move of a folder that holds a file of two names is refused before anything is copied", func(t *testing.T) {
		files, home, _ := fresh(t)
		if err := os.Link(home.at(".npm/_cacache/index"), home.at(".npm/second")); err != nil {
			t.Fatal(err)
		}
		if err := files.Move(ctx, ".npm", ".cache/npm"); !is(err, contract.TwoNames) {
			t.Errorf("got %v", err)
		}
		whole(t, home)
	})
	t.Run("a move interrupted between two files leaves the source whole and nothing of its own behind", func(t *testing.T) {
		files, home, _ := fresh(t)
		left := 3
		if err := files.Move(midway{Context: ctx, left: &left}, ".npm", ".cache/npm"); !is(err, contract.Interrupted) {
			t.Errorf("got %v", err)
		}
		if left != 0 {
			t.Errorf("the move ended before it was interrupted, %d asks left", left)
		}
		whole(t, home)
	})
}
