package plan

import (
	"context"
	"strings"

	"github.com/spf13/cobra"
	"github.com/spf13/pflag"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	machinefilecalls "github.com/jterrazz/studio-station/apps/engine/machinefile/calls"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagemachinefile "github.com/jterrazz/studio-station/apps/engine/pages/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingscalls "github.com/jterrazz/studio-station/apps/engine/settings/calls"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

type Deps struct{ ThisMachine page.Context }

type Input struct {
	Machinefile string
	Phase       string
	Diff        bool
}

func Diffs(ctx context.Context, env kit.Env, p machinefile.Plan) string {
	// value: the diff of every file apply would write, from what the file
	// holds (`-`) to what apply writes (`+`): a setting's, `station settings
	// diff` drawn the other way, and each shell block of ~/.zshrc, in the
	// plan's order.
	// invariant: every file a line writes is in it: by its setting's diff
	// when that diff names it, else by the block its package states, drawn
	// as written into the file, else by a `#` line that names it, new or
	// there, and how much of it is written; a step whose script declares no
	// file says so on a `#` line too.
	var out strings.Builder
	shown := map[string]bool{}
	for _, l := range p.Lines {
		drawn := ""
		if l.Step.Kind == catalog.KindSetting && (l.Action == machinefile.Set || l.Seen.Condition == machinefile.Changed) {
			if d, err := call.Invoke(ctx, env.Calls, env.Target(), settingscalls.Diff, settingscalls.DiffIn{Name: l.Step.Package}, nil); err == nil {
				drawn = settings.ReversedDiff(d.Diff)
				out.WriteString(drawn)
			}
		}
		for _, w := range l.Writes {
			switch {
			case strings.Contains(drawn, "--- "+w.Path):
			case w.Text != "":
				out.WriteString(settings.UnifiedDiff("", w.Text, w.Path, "Machines' "+w.Path))
			case w.Setting != "":
				out.WriteString("# " + w.Setting + ", " + pagemachinefile.BroughtBy + l.Step.Package + ", writes " + strings.Join(w.Words(), ", ") + "\n")
			default:
				out.WriteString("# " + l.Step.Package + " writes " + strings.Join(w.Words(), ", ") + "\n")
			}
		}
		if l.Undeclared {
			out.WriteString("# " + l.Step.Package + " " + catalog.WritesUndeclared + "\n")
		}
		for _, b := range p.Blocks {
			if b.Package == l.Step.Package && !shown[b.ID] {
				shown[b.ID] = true
				out.WriteString(b.Diff)
			}
		}
	}
	for _, b := range p.Blocks {
		if !shown[b.ID] {
			out.WriteString(b.Diff)
		}
	}
	for _, w := range p.Skill {
		out.WriteString("# the spwn skill writes " + strings.Join(append(w.Words(), machinefile.OnlyWhereItDiffers), ", ") + "\n")
	}
	return out.String()
}

func Command(d Deps, env kit.Env) *cobra.Command {
	return kit.Command(kit.Leaf[Input]{
		Use:     "plan",
		Short:   "What station machinefile apply would do here: what it asks of you, installs and sets, and what is adopted",
		Example: "  station machinefile plan\n  station machinefile plan --diff\n  station machinefile plan --machinefile base-macos",
		Declare: func(f *pflag.FlagSet, in *Input) {
			f.StringVar(&in.Machinefile, "machinefile", "", "the Machinefile planned, by its name or its file (default: the one this machine carries)")
			f.StringVar(&in.Phase, "phase", "", "plan one phase: image (what a VM image bakes), boot (a VM's first start), apply (default)")
			f.BoolVar(&in.Diff, "diff", false, "what apply would change in each file it writes, from the file to Machines': each shell block of ~/.zshrc, each setting's file, and every other file a package writes, named")
		},
		Read:  func(*Input) bool { return true },
		Pages: true,
		Run: func(ctx context.Context, in *Input, io kit.IO) error {
			p, err := call.Invoke(ctx, env.Calls, env.Target(), machinefilecalls.Plan, machinefilecalls.PlanIn{Machinefile: in.Machinefile, Phase: catalog.Phase(in.Phase)}, nil)
			if err != nil {
				return err
			}
			if in.Diff && !io.JSON && !io.PageJSON {
				if text := Diffs(ctx, env, p); text != "" {
					return io.Raw([]byte(text))
				}
			}
			return io.Page(pagemachinefile.Plan(p, d.ThisMachine), pagemachinefile.PlanContract(machinefilecalls.Plan.Schema(), p))
		},
	}, env)
}
