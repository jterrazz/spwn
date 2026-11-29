package forget

import (
	"context"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	machinefilecalls "github.com/jterrazz/studio-station/apps/engine/machinefile/calls"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagemachinefile "github.com/jterrazz/studio-station/apps/engine/pages/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

type Deps struct{ ThisMachine page.Context }

type Input struct{ Name string }

func Command(d Deps, env kit.Env) *cobra.Command {
	return kit.Command(kit.Leaf[Input]{
		Use:     "forget <name>",
		Short:   "Stop reading the shared source here: its Machinefiles and packages are read no more, its repository is left as it is",
		Example: "  station machinefile forget studio --yes",
		Args:    cobra.ExactArgs(1),
		Bind: func(in *Input, args []string) error {
			in.Name = args[0]
			return nil
		},
		Asks:    true,
		Confirm: func(in *Input) string { return "Forget the shared source " + in.Name + "?" },
		Run: func(ctx context.Context, in *Input, io kit.IO) error {
			var out machinefilecalls.SourceForgotten
			err := io.Confirmed(func(answer string) error {
				var err error
				out, err = call.Invoke(ctx, env.Calls, machine.Ref{}, machinefilecalls.Forget, machinefilecalls.ForgetIn{Name: in.Name, Confirm: answer}, nil)
				return err
			})
			if err != nil {
				return err
			}
			source := pagemachinefile.Source{Name: out.Source.Name, URL: out.Source.URL, Folder: out.Source.Path}
			return io.Page(pagemachinefile.SourceForgotten(source, d.ThisMachine), out)
		},
	}, env)
}
