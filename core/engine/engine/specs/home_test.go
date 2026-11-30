package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
)

// value: what a part granted the files of the host reads of a machine's home: whether it holds a folder, and where a
// whole path below it stands from it.
type homeRead struct {
	Holds bool   `json:"holds"`
	Below string `json:"below"`
	Reads string `json:"reads"`
	Other bool   `json:"other"`
}

// value: the folder a proof lays in the home, and a file below it named by its whole path.
const (
	keptFolder = "kept"
	keptFile   = "kept/a"
)

var readHome = extension.Declaration[struct{}, homeRead]{Name: "homing.read", Summary: "Read the home of a machine.", Example: "homing read dev", Errors: []extension.Mode{host.Homeless}}

func homing(homeRoot string) extension.Extension {
	return extension.Extension{
		Name:    "homing",
		Summary: "A part of the proofs that reads the home of a machine.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.HostFiles},
		Calls: []extension.Call{extension.Bind(readHome, func(ctx context.Context, machine extension.Machine, _ struct{}) (homeRead, error) {
			home, err := machine.Home(ctx)
			if err != nil {
				return homeRead{}, err
			}
			holds, err := home.Holds(ctx, keptFolder)
			if err != nil {
				return homeRead{}, err
			}
			below, _, err := home.Within(ctx, filepath.Join(homeRoot, keptFile))
			if err != nil {
				return homeRead{}, err
			}
			reads, _, err := home.Read(ctx, keptFile)
			if err != nil {
				return homeRead{}, err
			}
			_, other, err := home.Read(ctx, keptFolder+"/b")
			return homeRead{Holds: holds, Below: below, Reads: string(reads), Other: other}, err
		})},
		Commands: []extension.Command{{Call: readHome.Name, On: extension.OnMachine, Refuses: []string{}}},
	}
}

// invariant: the engine hands the home of This Mac, the one its HOME names, and every other machine answers that it
// has no home to hand: a machine the engine reaches by its commands is never reached through the files of this one.
func TestTheHomeIsThisMacsAlone(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, keptFolder), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, keptFile), []byte("a"), 0o600); err != nil {
		t.Fatal(err)
	}
	spaces := engine.Spaces{
		Fleet: func(engine.Reach) (engine.Fleet, error) {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{extension.ThisMac, "dev"}, nil },
				Find: func(_ context.Context, name string) error {
					if name != extension.ThisMac && name != "dev" {
						return host.NoMachine.Of(name)
					}
					return nil
				},
			}, nil
		},
	}
	core, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": root}}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, homing(root))
	if err != nil {
		t.Fatal(err)
	}
	run := func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	if exit, answered, refused := run("homing", "read", "--on", extension.ThisMac); exit != 0 || answered != `{"holds":true,"below":"kept/a","reads":"a","other":false}` {
		t.Errorf("This Mac: exit %d, answered %q, refused %q, want its home, which holds kept and its file a alone", exit, answered, refused)
	}
	if exit, answered, refused := run("homing", "read", "--on", "dev"); exit == 0 || answered != "" || !strings.HasPrefix(refused, "extension.no-home: dev") {
		t.Errorf("dev: exit %d, answered %q, refused %q, want extension.no-home", exit, answered, refused)
	}
}
