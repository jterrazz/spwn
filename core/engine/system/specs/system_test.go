package specs_test

import (
	"context"
	"errors"
	"testing"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
)

// invariant: the files of a machine that is only read are read as the files under them, and every write, removal
// and archive is refused in the words of the door, naming the machine, with nothing changed under them.
func TestTheFilesOfAMachineOnlyReadRefuseEveryWrite(t *testing.T) {
	ctx := context.Background()
	under := fake.NewFiles()
	under.Lay(".gitconfig", []byte("[user]\n"), 0o644)
	files := system.ReadOnly(under, "dev")
	read, err := files.Read(ctx, ".gitconfig", 1024)
	if err != nil || string(read.Bytes) != "[user]\n" {
		t.Fatalf("got %+v, %v", read, err)
	}
	for does, err := range map[string]error{
		"write":   files.Write(ctx, ".gitconfig", []byte("x"), 0o644, read.Seen),
		"remove":  files.Remove(ctx, ".gitconfig", read.Seen),
		"unpack":  files.Unpack(ctx, nil, "skills", contract.Bounds{}),
		"discard": files.Discard(ctx, "skills"),
	} {
		var known *failure.Error
		if !errors.As(err, &known) || known.Mode.Code != contract.ReadOnly.Code || known.Subject != "dev" {
			t.Errorf("%s: got %v", does, err)
		}
	}
	if data, _, _, _ := under.Holds(".gitconfig"); string(data) != "[user]\n" {
		t.Errorf("got %q", data)
	}
}
