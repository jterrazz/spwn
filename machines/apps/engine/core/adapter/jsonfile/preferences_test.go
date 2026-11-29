package jsonfile_test

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/adapter/jsonfile"
	"github.com/jterrazz/studio-station/apps/engine/core/contract"
	"github.com/jterrazz/studio-station/apps/engine/core/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/core/store"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/platform/local/localtest"
)

func disk() jsonfile.PreferenceFiles { return local.New(nil, nil, nil, nil).FS }

func TestPreferences(t *testing.T) {
	contracttest.Preferences(t, func(t *testing.T, groups []string) contract.Preferences {
		return jsonfile.NewPreferences(disk(), t.TempDir(), groups)
	})
}

func TestPreferencesFileReadsAsTodaysPreferences(t *testing.T) {
	dir := t.TempDir()
	p := jsonfile.NewPreferences(disk(), dir, []string{"name", "macs", "user_name"})
	if err := p.Write("user_name", "tester"); err != nil {
		t.Fatal(err)
	}
	if err := p.Write("name", "macbook"); err != nil {
		t.Fatal(err)
	}
	if err := p.Write("macs", map[string]struct{}{"macbook": {}}); err != nil {
		t.Fatal(err)
	}
	got, _ := os.ReadFile(filepath.Join(dir, "preferences.json"))
	want := "{\n  \"name\": \"macbook\",\n  \"macs\": {\n    \"macbook\": {}\n  },\n  \"user_name\": \"tester\"\n}\n"
	if string(got) != want {
		t.Errorf("preferences.json =\n%s\nwant\n%s", got, want)
	}
}

// invariant: a file that still holds a retired key is neither read nor
// written: every read and write names the key and what to change by hand,
// the file stays as its owner left it, and it reads again once he did.
func TestAFileThatStillHoldsARetiredKeyIsNeitherReadNorWritten(t *testing.T) {
	dir := t.TempDir()
	at := filepath.Join(dir, "preferences.json")
	held := "{\n  \"name\": \"macbook\",\n  \"vm_user\": \"tester\"\n}\n"
	if err := os.WriteFile(at, []byte(held), 0o600); err != nil {
		t.Fatal(err)
	}
	p := jsonfile.NewPreferences(disk(), dir, []string{"name"}).Retiring([]jsonfile.Retired{{Key: "vm_user", Do: "delete that line"}})
	var name string
	var retired *store.RetiredKeyError
	var unreadable *store.UnreadableError
	if err := p.Read("name", &name); !errors.As(err, &retired) || retired.Key != "vm_user" || retired.Do != "delete that line" || !errors.As(err, &unreadable) || unreadable.Path != at || name != "" {
		t.Fatalf("a read of a file holding a retired key = %q, %v; want it refused, naming the key and what to do", name, err)
	}
	if err := p.Write("name", "other"); !errors.As(err, &retired) {
		t.Fatalf("a write to a file holding a retired key = %v; want it refused", err)
	}
	if got, _ := os.ReadFile(at); string(got) != held {
		t.Fatalf("the file was rewritten:\n%s", got)
	}
	if err := os.WriteFile(at, []byte("{\n  \"name\": \"macbook\"\n}\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := p.Read("name", &name); err != nil || name != "macbook" {
		t.Fatalf("once the key is gone, the read = %q, %v; want macbook", name, err)
	}
}

func TestAKeyNoGroupNamesIsDroppedAtTheNextWrite(t *testing.T) {
	dir := t.TempDir()
	_ = os.WriteFile(filepath.Join(dir, "preferences.json"), []byte(`{"here":"x","stray":{"mode":"auto"}}`), 0o600)
	if err := jsonfile.NewPreferences(disk(), dir, []string{"here"}).Write("here", "y"); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(filepath.Join(dir, "preferences.json")); string(got) != "{\n  \"here\": \"y\"\n}\n" {
		t.Errorf("preferences.json = %s", got)
	}
}

func TestPreferencesOfANewerStationAreRefusedNeverRewritten(t *testing.T) {
	dir := t.TempDir()
	at := filepath.Join(dir, "preferences.json")
	_ = os.WriteFile(at, []byte(`{"v":2,"here":"x"}`), 0o600)
	p := jsonfile.NewPreferences(disk(), dir, []string{"here"})
	var newer *store.NewerError
	var here string
	if err := p.Read("here", &here); !errors.As(err, &newer) {
		t.Fatalf("Read = %v, want a newer version refused", err)
	}
	if err := p.Write("here", "y"); !errors.As(err, &newer) {
		t.Fatalf("Write = %v, want a newer version refused", err)
	}
	if got, _ := os.ReadFile(at); string(got) != `{"v":2,"here":"x"}` {
		t.Errorf("preferences.json = %s, want it left as it was", got)
	}
}

type openedFiles struct {
	jsonfile.PreferenceFiles
	reads int
}

func (o *openedFiles) ReadFile(p string) ([]byte, error) {
	o.reads++
	return o.PreferenceFiles.ReadFile(p)
}

func TestPreferencesThatAreALinkStayALinkAndKeepTheirMode(t *testing.T) {
	dir, dotfiles := t.TempDir(), t.TempDir()
	target, at := filepath.Join(dotfiles, "preferences.json"), filepath.Join(dir, "preferences.json")
	files := local.New(nil, nil, nil, nil).FS
	if err := os.WriteFile(target, []byte(`{"here":"x"}`), 0o400); err != nil {
		t.Fatal(err)
	}
	if err := files.Symlink(target, at); err != nil {
		t.Fatal(err)
	}
	if err := jsonfile.NewPreferences(files, dir, []string{"here"}).Write("here", "y"); err != nil {
		t.Fatal(err)
	}
	if to, err := files.Readlink(at); err != nil || to != target {
		t.Errorf("preferences.json reads as a link to %q (%v); want it still a link to %s", to, err, target)
	}
	got, _ := os.ReadFile(target)
	info, err := files.Stat(target)
	if err != nil || string(got) != "{\n  \"here\": \"y\"\n}\n" || info.Mode().Perm() != 0o400 {
		t.Errorf("the link's target holds %q with mode %v (%v); want the new document and its own mode, 0400", got, info, err)
	}
}

func TestAWriteLeavesNoFileBesideThePreferences(t *testing.T) {
	dir := t.TempDir()
	files := disk()
	if err := jsonfile.NewPreferences(files, dir, []string{"here"}).Write("here", "y"); err != nil {
		t.Fatal(err)
	}
	entries, _ := os.ReadDir(dir)
	info, err := files.Stat(filepath.Join(dir, "preferences.json"))
	if len(entries) != 1 || err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("after a write the folder holds %d entries (%v); want preferences.json alone, made 0600", len(entries), err)
	}
}

func TestPreferencesAreReadAgainOnlyWhenTheFileChanged(t *testing.T) {
	dir := t.TempDir()
	at := filepath.Join(dir, "preferences.json")
	files := &openedFiles{PreferenceFiles: disk()}
	p := jsonfile.NewPreferences(files, dir, []string{"here"})
	var here string
	read := func() string {
		here = ""
		if err := p.Read("here", &here); err != nil {
			t.Fatal(err)
		}
		return here
	}

	for range 5 {
		if read() != "" {
			t.Fatalf("a file that is not there read as %q", here)
		}
	}
	if files.reads != 1 {
		t.Errorf("5 reads of an absent file opened it %d times; want once", files.reads)
	}

	_ = os.WriteFile(at, []byte(`{"here":"x"}`), 0o600)
	for range 5 {
		if read() != "x" {
			t.Fatalf("a file another process made read as %q; want x", here)
		}
	}
	if files.reads != 2 {
		t.Errorf("5 reads of a file that appeared opened it %d times in all; want 2, once for it", files.reads)
	}

	_ = os.WriteFile(at, []byte(`{"here":"yy"}`), 0o600)
	if read() != "yy" || files.reads != 3 {
		t.Errorf("after another process wrote it, read %q in %d opens; want yy in 3", here, files.reads)
	}

	if err := p.Write("here", "zz"); err != nil {
		t.Fatal(err)
	}
	if read() != "zz" {
		t.Errorf("after this store wrote it, read %q; want zz", here)
	}
}

func TestAWriteOfAnotherStoreOfTheProcessIsSeenWhateverTheDisksStamp(t *testing.T) {
	files := localtest.NewFS()
	groups := []string{"here"}
	mine := jsonfile.NewPreferences(files, "/prefs", groups)
	theirs := jsonfile.NewPreferences(files, "/prefs", groups)
	var here string
	for _, word := range []string{"a", "b", "c"} {
		if err := theirs.Write("here", word); err != nil {
			t.Fatal(err)
		}
		if err := mine.Read("here", &here); err != nil || here != word {
			t.Fatalf("after another store wrote %q, read %q (%v): a disk that keeps one stamp and size hid the write", word, here, err)
		}
	}
}
