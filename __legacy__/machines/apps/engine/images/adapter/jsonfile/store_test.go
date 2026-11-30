package jsonfile_test

import (
	"context"
	"errors"
	"io/fs"
	"path"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	corestore "github.com/jterrazz/studio-station/apps/engine/core/store"
	"github.com/jterrazz/studio-station/apps/engine/images"

	"github.com/jterrazz/studio-station/apps/engine/images/adapter/jsonfile"
	"github.com/jterrazz/studio-station/apps/engine/images/contract"
	"github.com/jterrazz/studio-station/apps/engine/images/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

// invariant: an image record's account cannot be lost to a station that
// knows none: one that names it is at a version such a station refuses, one
// at this version that names none is refused, and the version before names
// none whatever its file holds.
func TestAnImagesAccountIsNeverReadFromTheShapeThatNamesNone(t *testing.T) {
	dir := t.TempDir()
	files := local.New(nil, nil, nil, nil).FS
	s := jsonfile.New(files, dir)
	ctx := context.Background()
	rec := images.Record{Name: "linux", Version: "3", Distro: catalog.DistroUbuntu, User: "admin"}
	if err := s.Put(ctx, rec); err != nil {
		t.Fatal(err)
	}
	if data, _ := files.ReadFile(path.Join(dir, "linux", "3.json")); !strings.Contains(string(data), `"v": 2`) {
		t.Fatalf("a record that names its account is not written at version 2:\n%s", data)
	}
	if corestore.Current(jsonfile.Version, jsonfile.Before) == nil {
		t.Fatal("a station at the version before reads this version: it could rewrite a record without its account")
	}
	_ = files.WriteFile(path.Join(dir, "linux", "2.json"), []byte(`{"v":2,"Name":"linux","Version":"2","Distro":"ubuntu"}`), 0o600)
	if _, err := s.Get(ctx, "linux", "2"); err == nil || !strings.Contains(err.Error(), "names no user") {
		t.Fatalf("a record at this version that names no account = %v; want it refused, never read as the Mac's account", err)
	}
	_ = files.WriteFile(path.Join(dir, "linux", "1.json"), []byte(`{"v":1,"Name":"linux","Version":"1","Distro":"ubuntu","User":"admin"}`), 0o600)
	if got, err := s.Get(ctx, "linux", "1"); err != nil || got.User != "" {
		t.Fatalf("a record of the version before = %+v, %v; want it read, naming no account", got, err)
	}
}

func TestImageStore(t *testing.T) {
	contracttest.ImageStore(t, func(t *testing.T) contract.ImageStore {
		return jsonfile.New(local.New(nil, nil, nil, nil).FS, t.TempDir())
	})
}

func TestBuildMarks(t *testing.T) {
	contracttest.BuildMarks(t, func(t *testing.T) contract.BuildMarks {
		return jsonfile.NewMarks(local.New(nil, nil, nil, nil).FS, t.TempDir())
	})
}

type vanishing struct {
	jsonfile.Files
	gone string
}

func (v vanishing) ReadFile(name string) ([]byte, error) {
	if path.Base(name) == v.gone {
		return nil, fs.ErrNotExist
	}
	return v.Files.ReadFile(name)
}

func TestAMarkClearedWhileTheFolderIsReadIsNone(t *testing.T) {
	ctx, dir := context.Background(), t.TempDir()
	files := local.New(nil, nil, nil, nil).FS
	for _, image := range []string{"base-ubuntu", "studio-linux"} {
		if err := jsonfile.NewMarks(files, dir).Mark(ctx, images.Making{Image: image, Version: "1", Step: images.BuildSeal}); err != nil {
			t.Fatal(err)
		}
	}
	got, err := jsonfile.NewMarks(vanishing{Files: files, gone: "base-ubuntu.json"}, dir).Marked(ctx)
	if err != nil || len(got) != 1 || got[0].Image != "studio-linux" {
		t.Fatalf("Marked = %+v, %v; want the mark still there", got, err)
	}
}

func TestTheLastRecordDeletedTakesItsImageFolderWithIt(t *testing.T) {
	ctx, dir := context.Background(), t.TempDir()
	files := local.New(nil, nil, nil, nil).FS
	store := jsonfile.New(files, dir)
	for _, version := range []string{"1", "2"} {
		if err := store.Put(ctx, images.Record{Name: "base-ubuntu", Version: version}); err != nil {
			t.Fatal(err)
		}
	}
	if err := store.Delete(ctx, "base-ubuntu", "1"); err != nil {
		t.Fatal(err)
	}
	if _, err := files.ReadDir(path.Join(dir, "base-ubuntu")); err != nil {
		t.Fatalf("the folder went with one of two records: %v", err)
	}
	if err := store.Delete(ctx, "base-ubuntu", "2"); err != nil {
		t.Fatal(err)
	}
	if _, err := files.ReadDir(path.Join(dir, "base-ubuntu")); !errors.Is(err, fs.ErrNotExist) {
		t.Errorf("the image folder stays after its last record: %v", err)
	}
}
