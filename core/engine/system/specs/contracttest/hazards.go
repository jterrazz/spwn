package contracttest

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
	"time"

	"spwn.sh/core/engine/system/contract"
)

// value: a real folder as a ground: what a suite lays is laid there, by the system's own calls.
type Disk string

func (d Disk) at(name string) string { return filepath.Join(string(d), filepath.FromSlash(name)) }

func (d Disk) Lay(name string, data []byte, mode contract.Permissions) {
	if err := os.MkdirAll(filepath.Dir(d.at(name)), 0o755); err != nil {
		panic(err)
	}
	if err := os.WriteFile(d.at(name), data, os.FileMode(mode)); err != nil {
		panic(err)
	}
	if err := os.Chmod(d.at(name), os.FileMode(mode)); err != nil {
		panic(err)
	}
}

func (d Disk) Folder(name string) {
	if err := os.MkdirAll(d.at(name), 0o755); err != nil {
		panic(err)
	}
}

// invariant: the mode a name is said to hold is the system's own twelve bits, the setuid, setgid and sticky bits
// included, so a suite sees one that a write or an unpack would have let through.
func (d Disk) Holds(name string) ([]byte, contract.Permissions, bool, bool) {
	info, err := os.Lstat(d.at(name))
	if err != nil {
		return nil, 0, false, false
	}
	mode := contract.Permissions(info.Sys().(*syscall.Stat_t).Mode & 0o7777)
	if info.IsDir() {
		return nil, mode, false, true
	}
	data, _ := os.ReadFile(d.at(name))
	return data, mode, info.Mode().IsRegular(), false
}

func (d Disk) Names(folder string) []string {
	entries, _ := os.ReadDir(d.at(folder))
	var names []string
	for _, entry := range entries {
		names = append(names, entry.Name())
	}
	slices.Sort(names)
	return names
}

// invariant: what only a real folder holds is proved on a real folder, made for the run: no link is followed,
// anywhere on the way or at the file, dangling or not, nor by a name that differs from it by its case alone, nor while
// a folder is swapped for one and back; a file of two names is neither read nor written; a folder others can write is
// refused; a pipe is never waited on; a root that is a link holds the folder it names, and a root moved, replaced or
// swapped for a link after it was opened is refused; a folder another holds is waited on no longer than the context;
// and a write leaves no lock and no file of its own behind. open answers the files of the folder root.
func Hazards(t *testing.T, open func(t *testing.T, root string) contract.Files) {
	ctx := context.Background()
	fresh := func(t *testing.T) (contract.Files, Disk, Disk) {
		home, outside := Disk(t.TempDir()), Disk(t.TempDir())
		outside.Lay("target", []byte("theirs"), 0o644)
		outside.Folder("folder")
		outside.Lay("folder/config", []byte("theirs"), 0o644)
		return open(t, string(home)), home, outside
	}
	untouched := func(t *testing.T, outside Disk) {
		t.Helper()
		for _, name := range []string{"target", "folder/config"} {
			if data, _, _, _ := outside.Holds(name); string(data) != "theirs" {
				t.Errorf("%s is now %q", name, data)
			}
		}
		if names := outside.Names("folder"); !slices.Equal(names, []string{"config"}) {
			t.Errorf("the folder outside holds %v", names)
		}
	}
	link := func(t *testing.T, target, at string) {
		t.Helper()
		if err := os.Symlink(target, at); err != nil {
			t.Fatal(err)
		}
	}

	t.Run("a link at the file is neither read nor replaced", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, outside.at("target"), home.at("config"))
		if _, err := files.Read(ctx, "config", 1024); !is(err, contract.Link) {
			t.Errorf("read: got %v", err)
		}
		if err := files.Write(ctx, "config", []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Link) {
			t.Errorf("write: got %v", err)
		}
		if err := files.Remove(ctx, "config", contract.Seen{}); !is(err, contract.Link) {
			t.Errorf("remove: got %v", err)
		}
		untouched(t, outside)
	})
	t.Run("a link anywhere on the way to the file is refused, and what it names is untouched", func(t *testing.T) {
		files, home, outside := fresh(t)
		home.Folder(".config")
		link(t, outside.at("folder"), home.at(".config/git"))
		if _, err := files.Read(ctx, ".config/git/config", 1024); !is(err, contract.Link) {
			t.Errorf("read: got %v", err)
		}
		if err := files.Write(ctx, ".config/git/new", []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Link) {
			t.Errorf("write: got %v", err)
		}
		if err := files.Unpack(ctx, Zip(Entry{Name: "a", Body: "x"}), ".config/git/skill", contract.Bounds{}); !is(err, contract.Link) {
			t.Errorf("unpack: got %v", err)
		}
		untouched(t, outside)
	})
	t.Run("a dangling link is refused, and nothing is made through it", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, outside.at("made"), home.at("config"))
		if err := files.Write(ctx, "config", []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Link) {
			t.Errorf("got %v", err)
		}
		if _, _, isFile, _ := outside.Holds("made"); isFile {
			t.Error("a file was made through the link")
		}
	})
	t.Run("a file of two names is neither read nor written, and both are left on their bytes", func(t *testing.T) {
		files, home, outside := fresh(t)
		if err := os.Link(outside.at("target"), home.at("authorized_keys")); err != nil {
			t.Skipf("no hard link across these folders: %v", err)
		}
		if read, err := files.Read(ctx, "authorized_keys", 1024); !is(err, contract.TwoNames) || len(read.Bytes) != 0 {
			t.Errorf("read: got %q, %v", read.Bytes, err)
		}
		seen := contract.Seen{There: true, Sum: "theirs"}
		if err := files.Write(ctx, "authorized_keys", []byte("ours"), 0o600, seen); !is(err, contract.TwoNames) {
			t.Errorf("write: got %v", err)
		}
		if err := files.Remove(ctx, "authorized_keys", seen); !is(err, contract.TwoNames) {
			t.Errorf("remove: got %v", err)
		}
		if data, _, _, _ := home.Holds("authorized_keys"); string(data) != "theirs" {
			t.Errorf("got %q", data)
		}
		untouched(t, outside)
	})
	t.Run("a folder others can write is refused for a write and a removal", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Lay("shared/file", []byte("one"), 0o644)
		if err := os.Chmod(home.at("shared"), 0o777); err != nil {
			t.Fatal(err)
		}
		read, _ := files.Read(ctx, "shared/file", 1024)
		if err := files.Write(ctx, "shared/file", []byte("two"), 0o644, read.Seen); !is(err, contract.OpenFolder) {
			t.Errorf("write: got %v", err)
		}
		if err := files.Remove(ctx, "shared/file", read.Seen); !is(err, contract.OpenFolder) {
			t.Errorf("remove: got %v", err)
		}
	})
	t.Run("a pipe is no file, and nothing waits on it", func(t *testing.T) {
		files, home, _ := fresh(t)
		if err := syscall.Mkfifo(home.at("pipe"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := syscall.Mkfifo(home.at("folder"), 0o644); err != nil {
			t.Fatal(err)
		}
		done := make(chan [3]error, 1)
		go func() {
			_, read := files.Read(ctx, "pipe", 1024)
			written := files.Write(ctx, "pipe", []byte("x"), 0o644, contract.Seen{})
			_, through := files.Read(ctx, "folder/inside", 1024)
			done <- [3]error{read, written, through}
		}()
		select {
		case got := <-done:
			if !is(got[0], contract.NotAFile) || !is(got[1], contract.NotAFile) || !is(got[2], contract.NoFolder) {
				t.Errorf("got %v", got)
			}
		case <-time.After(5 * time.Second):
			t.Fatal("it waited on a pipe")
		}
	})
	t.Run("a root that is a link holds the folder it names", func(t *testing.T) {
		real, at := Disk(t.TempDir()), t.TempDir()
		real.Lay("config", []byte("mine"), 0o644)
		link(t, string(real), filepath.Join(at, "home"))
		files := open(t, filepath.Join(at, "home"))
		if read, err := files.Read(ctx, "config", 1024); err != nil || string(read.Bytes) != "mine" {
			t.Errorf("got %+v, %v", read, err)
		}
	})
	t.Run("a root swapped for a link after it was opened is never reached through", func(t *testing.T) {
		files, home, outside := fresh(t)
		if err := os.Rename(string(home), string(home)+".moved"); err != nil {
			t.Fatal(err)
		}
		link(t, string(outside), string(home))
		if read, err := files.Read(ctx, "target", 1024); !is(err, contract.Moved) {
			t.Errorf("read: got %q, %v", read.Bytes, err)
		}
		if err := files.Write(ctx, "made", []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Moved) {
			t.Errorf("write: got %v", err)
		}
		if err := files.Remove(ctx, "target", contract.Seen{There: true}); !is(err, contract.Moved) {
			t.Errorf("remove: got %v", err)
		}
		if err := files.Unpack(ctx, Zip(Entry{Name: "a", Body: "x"}), "skill", contract.Bounds{Most: 1 << 10, MostEach: 1 << 10, Entries: 4}); !is(err, contract.Moved) {
			t.Errorf("unpack: got %v", err)
		}
		untouched(t, outside)
		if names := outside.Names("."); !slices.Equal(names, []string{"folder", "target"}) {
			t.Errorf("the folder outside holds %v", names)
		}
	})
	t.Run("a root replaced by another folder of its name is not the folder that was opened", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Lay("config", []byte("mine"), 0o644)
		if err := os.Rename(string(home), string(home)+".moved"); err != nil {
			t.Fatal(err)
		}
		home.Lay("config", []byte("another's"), 0o644)
		if read, err := files.Read(ctx, "config", 1024); !is(err, contract.Moved) {
			t.Errorf("got %q, %v", read.Bytes, err)
		}
	})
	t.Run("a name that differs from a link out by its case alone never reaches through it", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, outside.at("folder"), home.at("Out"))
		for _, name := range []string{"out/config", "OUT/config", "oUt/config"} {
			if read, err := files.Read(ctx, name, 1024); !is(err, contract.Link) && !is(err, contract.NoFolder) {
				t.Errorf("read %s: got %q, %v", name, read.Bytes, err)
			}
			if err := files.Write(ctx, strings.Replace(name, "config", "made", 1), []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Link) && !is(err, contract.NoFolder) {
				t.Errorf("write %s: got %v", name, err)
			}
		}
		untouched(t, outside)
	})
	t.Run("a folder swapped for a link and back while it is read and written never lets one through", func(t *testing.T) {
		files, home, outside := fresh(t)
		home.Lay("folder/config", []byte("ours"), 0o644)
		stop, swapped := make(chan struct{}), make(chan int, 1)
		go func() {
			turns := 0
			defer func() { swapped <- turns }()
			for {
				select {
				case <-stop:
					return
				default:
				}
				if os.Rename(home.at("folder"), home.at("kept")) != nil || os.Symlink(outside.at("folder"), home.at("folder")) != nil {
					return
				}
				time.Sleep(50 * time.Microsecond)
				if os.Remove(home.at("folder")) != nil || os.Rename(home.at("kept"), home.at("folder")) != nil {
					return
				}
				turns++
			}
		}()
		for range 2000 {
			if read, err := files.Read(ctx, "folder/config", 1024); string(read.Bytes) == "theirs" {
				t.Fatalf("a read went through the link: %v", err)
			}
			_ = files.Write(ctx, "folder/made", []byte("ours"), 0o644, contract.Seen{})
		}
		close(stop)
		if turns := <-swapped; turns == 0 {
			t.Fatal("the folder was never swapped")
		}
		untouched(t, outside)
	})
	t.Run("a folder another holds keeps a write out until it is let go, and a done context ends the wait", func(t *testing.T) {
		files, home, _ := fresh(t)
		holder, err := os.Open(string(home))
		if err != nil {
			t.Fatal(err)
		}
		defer holder.Close()
		if err := syscall.Flock(int(holder.Fd()), syscall.LOCK_EX); err != nil {
			t.Fatal(err)
		}
		waited, cancel := context.WithTimeout(ctx, 200*time.Millisecond)
		defer cancel()
		if err := files.Write(waited, "config", []byte("ours"), 0o644, contract.Seen{}); !is(err, contract.Interrupted) {
			t.Errorf("held: got %v", err)
		}
		if _, _, isFile, _ := home.Holds("config"); isFile {
			t.Error("a write landed in a folder another holds")
		}
		ended := make(chan error, 1)
		go func() { ended <- files.Write(ctx, "config", []byte("ours"), 0o644, contract.Seen{}) }()
		time.Sleep(50 * time.Millisecond)
		if err := syscall.Flock(int(holder.Fd()), syscall.LOCK_UN); err != nil {
			t.Fatal(err)
		}
		select {
		case err := <-ended:
			if data, _, _, _ := home.Holds("config"); err != nil || string(data) != "ours" {
				t.Errorf("let go: got %q, %v", data, err)
			}
		case <-time.After(5 * time.Second):
			t.Fatal("the write never took the folder let go")
		}
	})
	t.Run("a link at a folder is neither listed nor discarded, and what it names is untouched", func(t *testing.T) {
		files, home, outside := fresh(t)
		home.Folder("agents")
		link(t, outside.at("folder"), home.at("agents/neo"))
		if _, err := files.List(ctx, "agents/neo"); !is(err, contract.Link) {
			t.Errorf("list: got %v", err)
		}
		if err := files.Discard(ctx, "agents/neo"); !is(err, contract.Link) {
			t.Errorf("discard: got %v", err)
		}
		if listed, err := files.List(ctx, "agents"); err != nil || !slices.Equal(listed, []contract.Listed{{Name: "neo", Kind: contract.KindLink}}) {
			t.Errorf("the link is listed as %v, %v", listed, err)
		}
		untouched(t, outside)
	})
	t.Run("a link on the way to a folder is refused for a list and a discard", func(t *testing.T) {
		files, home, outside := fresh(t)
		link(t, string(outside), home.at("agents"))
		if _, err := files.List(ctx, "agents/folder"); !is(err, contract.Link) {
			t.Errorf("list: got %v", err)
		}
		if err := files.Discard(ctx, "agents/folder"); !is(err, contract.Link) {
			t.Errorf("discard: got %v", err)
		}
		untouched(t, outside)
	})
	t.Run("a link under a discarded folder is taken itself, and what it names is untouched", func(t *testing.T) {
		files, home, outside := fresh(t)
		home.Lay("agents/neo/agent.yaml", []byte("x"), 0o644)
		link(t, outside.at("folder"), home.at("agents/neo/playbooks"))
		link(t, outside.at("target"), home.at("agents/neo/SOUL.md"))
		if err := files.Discard(ctx, "agents/neo"); err != nil {
			t.Fatal(err)
		}
		if names := home.Names("agents"); len(names) != 0 {
			t.Errorf("the folder holds %v", names)
		}
		untouched(t, outside)
	})
	t.Run("a folder in a folder others can write is not discarded", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Lay("shared/neo/agent.yaml", []byte("x"), 0o644)
		if err := os.Chmod(home.at("shared"), 0o777); err != nil {
			t.Fatal(err)
		}
		if err := files.Discard(ctx, "shared/neo"); !is(err, contract.OpenFolder) {
			t.Errorf("got %v", err)
		}
		if data, _, _, _ := home.Holds("shared/neo/agent.yaml"); string(data) != "x" {
			t.Errorf("got %q", data)
		}
	})
	t.Run("a pipe under a folder is listed as what it is, and nothing waits on it", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Folder("agents")
		if err := syscall.Mkfifo(home.at("agents/pipe"), 0o644); err != nil {
			t.Fatal(err)
		}
		done := make(chan error, 1)
		go func() {
			listed, err := files.List(ctx, "agents")
			if err == nil && !slices.Equal(listed, []contract.Listed{{Name: "pipe", Kind: contract.KindOther}}) {
				t.Errorf("listed %v", listed)
			}
			_, through := files.List(ctx, "agents/pipe")
			if !is(through, contract.NotAFile) {
				t.Errorf("a pipe listed as a folder: got %v", through)
			}
			done <- err
		}()
		select {
		case err := <-done:
			if err != nil {
				t.Error(err)
			}
		case <-time.After(5 * time.Second):
			t.Fatal("it waited on a pipe")
		}
	})
	t.Run("a folder is reached only by the name it has, never by a name of another case", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Lay("agents/Neo/agent.yaml", []byte("theirs"), 0o644)
		if _, err := files.List(ctx, "agents/neo"); !is(err, contract.NoFile) {
			t.Errorf("list: got %v", err)
		}
		if err := files.Discard(ctx, "agents/neo"); !is(err, contract.NoFile) {
			t.Errorf("discard: got %v", err)
		}
		if _, err := files.Read(ctx, "agents/neo/agent.yaml", 1024); !is(err, contract.NoFolder) {
			t.Errorf("read: got %v", err)
		}
		if data, _, _, _ := home.Holds("agents/Neo/agent.yaml"); string(data) != "theirs" {
			t.Errorf("got %q", data)
		}
	})
	t.Run("a write and a removal leave no lock and no file of their own behind", func(t *testing.T) {
		files, home, _ := fresh(t)
		home.Lay(".zshrc", []byte("export A=1\n"), 0o644)
		read, _ := files.Read(ctx, ".zshrc", 1024)
		if err := files.Write(ctx, ".zshrc", []byte("export A=2\n"), 0o644, read.Seen); err != nil {
			t.Fatal(err)
		}
		if err := files.Write(ctx, ".zshrc", []byte("stale"), 0o644, read.Seen); !is(err, contract.Changed) {
			t.Errorf("got %v", err)
		}
		if names := home.Names("."); !slices.Equal(names, []string{".zshrc"}) {
			t.Errorf("the home holds %v", names)
		}
	})
}
