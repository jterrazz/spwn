package appsremove

import (
	"context"
	"time"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/apps"
	appscalls "github.com/jterrazz/studio-station/apps/engine/apps/calls"
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pageapps "github.com/jterrazz/studio-station/apps/engine/pages/apps"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
)

type Deps struct {
	Names       func() []string
	ThisMachine page.Context
	Now         func() time.Time
	// value: the settings applied on the target that removing the apps
	// takes back, said in the question.
	Takes func(names []string) []string
}

func Command(d Deps, env kit.Env) *cobra.Command {
	return kit.Command(kit.Leaf[Input]{
		Use:     "remove <app...>",
		Short:   "Remove apps from here, through the method that installed them; the settings they carry are taken back, their data stays",
		Example: "  station apps remove lazygit\n  station apps remove bat --yes",
		Args:    cobra.MinimumNArgs(1),
		Bind:    bind,
		Asks:    true,
		Confirm: func(in *Input) string {
			var takes []string
			if d.Takes != nil {
				takes = d.Takes(in.Names)
			}
			return pageapps.RemoveConfirm(in.Names, takes).Question
		},
		Complete: func([]string, string) []string { return d.Names() },
		Run: func(ctx context.Context, in *Input, io kit.IO) error {
			var outcomes []apps.Outcome
			start := d.Now()
			err := io.Confirmed(func(answer string) (err error) {
				outcomes, err = call.Invoke(ctx, env.Calls, env.Target(), appscalls.Remove, appscalls.RemoveIn{Names: in.Names, Confirm: answer, Word: true}, nil)
				return err
			})
			if err != nil {
				return err
			}
			if err := io.Page(pageapps.Outcomes("remove", kit.Worded(outcomes), ran(env, d.Now().Sub(start)), d.ThisMachine), nil); err != nil {
				return err
			}
			return partial(outcomes, "re-run it: station apps remove ")
		},
	}, env)
}

func partial(outcomes []apps.Outcome, repair string) error {
	n, first := apps.FailedOf(outcomes)
	if n == 0 {
		return untaken(outcomes)
	}
	return kit.PartialFailure{Failed: n, Total: len(outcomes), Noun: "apps", FirstHint: repair + first}
}

// invariant: an app removed whose settings were not all taken back ends
// non-zero, the app still removed, naming the off that takes the first
// of them back once its file is mended, and what that off changes beside:
// it turns the setting Off here, which the removal never does.
func untaken(outcomes []apps.Outcome) error {
	failed, total, first := 0, 0, ""
	for _, o := range outcomes {
		if o.Result != catalog.StateOK {
			continue
		}
		for _, s := range o.Steps {
			total++
			if s.Result != catalog.StateBroken {
				continue
			}
			failed++
			if first == "" && s.Package != o.Name {
				first = s.Package
			}
		}
	}
	if failed == 0 {
		return nil
	}
	hint := "station settings"
	if first != "" {
		hint = "mend its file, then: station settings off " + first + ", which also turns it off here until station settings apply " + first
	}
	return kit.PartialFailure{Failed: failed, Total: total, Noun: "settings", Verb: "not taken back", FirstHint: hint}
}

func ran(env kit.Env, took time.Duration) pageapps.Run {
	run := pageapps.Run{Took: took}
	if env.Far() {
		run.On = env.Target().Name
	}
	return run
}
