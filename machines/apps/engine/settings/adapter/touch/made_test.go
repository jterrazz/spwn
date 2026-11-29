package touch_test

import (
	"context"
	"errors"
	"io/fs"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/touch"
)

const (
	hush   = "/home/u/.hushlogin"
	record = "/state/touched"
)

func quiet() catalog.Setting {
	return catalog.Setting{Name: "quiet-login", Effect: catalog.Touch{Path: "~/.hushlogin"}}
}

// value: a disk whose Stat of one file is refused for a cause other than
// the file not being there.
type unreadable struct {
	*memory
	file string
}

var errDenied = errors.New("permission denied")

func (u unreadable) Stat(p string) (fs.FileInfo, error) {
	if p == u.file {
		return nil, &fs.PathError{Op: "stat", Path: p, Err: errDenied}
	}
	return u.memory.Stat(p)
}

func TestAFileThatCannotBeReadIsNeverEmptied(t *testing.T) {
	disk := newMemory()
	disk.files[hush] = []byte("mine\n")

	change, err := touch.New(unreadable{disk, hush}, "/home/u", record).Apply(context.Background(), quiet(), nil, settings.Write{})

	if !errors.Is(err, errDenied) || len(change.Steps) != 0 {
		t.Errorf("Apply = %+v, %v; want the refusal and no step", change, err)
	}
	if got := string(disk.files[hush]); got != "mine\n" {
		t.Errorf("the file holds %q, want it as it was", got)
	}
}

func TestOffKeepsAFileTheSettingFoundThere(t *testing.T) {
	ctx := context.Background()
	disk := newMemory()
	disk.files[hush] = nil
	a := touch.New(disk, "/home/u", record)

	if _, err := a.Apply(ctx, quiet(), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	change, err := a.Undo(ctx, quiet())
	if err != nil || len(change.Steps) != 1 || change.Steps[0].Detail != "yours, kept" {
		t.Errorf("Undo = %+v, %v; want the file said yours, kept", change, err)
	}
	if _, there := disk.files[hush]; !there {
		t.Error("off removed a file the setting did not make")
	}
}

func TestOffRemovesTheFileTheSettingMadeWhileItIsStillEmpty(t *testing.T) {
	ctx := context.Background()
	disk := newMemory()
	a := touch.New(disk, "/home/u", record)
	if _, err := a.Apply(ctx, quiet(), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}

	disk.files[hush] = []byte("a line of mine\n")
	change, err := a.Undo(ctx, quiet())
	if err != nil || len(change.Steps) != 1 || change.Steps[0].Detail != "yours now, kept" {
		t.Errorf("Undo of a file written since = %+v, %v; want it kept", change, err)
	}
	if got := string(disk.files[hush]); got != "a line of mine\n" {
		t.Errorf("the file holds %q, want the owner's line", got)
	}

	disk.files[hush] = nil
	if _, err = a.Apply(ctx, quiet(), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	delete(disk.files, hush)
	if _, err = a.Apply(ctx, quiet(), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	change, err = a.Undo(ctx, quiet())
	if err != nil || len(change.Steps) != 1 || change.Steps[0].Detail != "removed" {
		t.Errorf("Undo = %+v, %v; want the file removed", change, err)
	}
	if _, there := disk.files[hush]; there {
		t.Error("off left the empty file the setting made")
	}
}
