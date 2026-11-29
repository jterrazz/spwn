package add

import (
	"context"

	"github.com/spf13/cobra"
	"github.com/spf13/pflag"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	machinefilecalls "github.com/jterrazz/studio-station/apps/engine/machinefile/calls"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagemachinefile "github.com/jterrazz/studio-station/apps/engine/pages/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

type Deps struct{ ThisMachine page.Context }

type Input struct{ Name, URL, Folder string }

func Command(d Deps, env kit.Env) *cobra.Command {
	return kit.Command(kit.Leaf[Input]{
		Use:     "add <name> <url>",
		Short:   "Read a shared source here: a git repository of Machinefiles and packages, asked at its url before it is kept",
		Example: "  station machinefile add studio https://example.com/studio.git\n  station machinefile add studio git@example.com:jane/studio.git --folder infra",
		Args:    cobra.ExactArgs(2),
		Declare: func(f *pflag.FlagSet, in *Input) {
			f.StringVar(&in.Folder, "folder", "", "the folder of the repository its machines, kits and packages are under; its root when left out")
		},
		Bind: func(in *Input, args []string) error {
			in.Name, in.URL = args[0], args[1]
			return nil
		},
		Run: func(ctx context.Context, in *Input, io kit.IO) error {
			out, err := call.Invoke(ctx, env.Calls, machine.Ref{}, machinefilecalls.Add, machinefilecalls.AddIn{Name: in.Name, URL: in.URL, Folder: in.Folder}, nil)
			if err != nil {
				return err
			}
			source := pagemachinefile.Source{Name: out.Source.Name, URL: out.Source.URL, Folder: out.Source.Path}
			return io.Page(pagemachinefile.SourceAdded(source, out.Already, d.ThisMachine), out)
		},
	}, env)
}
