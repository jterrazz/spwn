package calls_test

import (
	"context"
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/agents"
	"github.com/jterrazz/studio-station/apps/engine/agents/calls"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
)

type reached struct {
	// value: the methods of the Minds a call reached, each with the name it
	// gave; every one answers as if the agent were there.
	methods []string
}

func (r *reached) note(method, name string) { r.methods = append(r.methods, method+" "+name) }

func (r *reached) List(context.Context, string) ([]agents.Agent, error) { return nil, nil }

func (r *reached) Mind(_ context.Context, _, name string) (agents.Mind, error) {
	r.note("Mind", name)
	return agents.Mind{Agent: agents.Agent{Name: name}}, nil
}

func (r *reached) Create(_ context.Context, _, name string, _ agents.Edit) (agents.Mind, error) {
	r.note("Create", name)
	return agents.Mind{}, nil
}

func (r *reached) Edit(_ context.Context, _, name string, _ agents.Edit) (agents.Agent, error) {
	r.note("Edit", name)
	return agents.Agent{}, nil
}

func (r *reached) Delete(_ context.Context, _, name string) error {
	r.note("Delete", name)
	return nil
}

func (r *reached) Fork(_ context.Context, _, from, to string) (agents.Forked, error) {
	r.note("Fork", from+" "+to)
	return agents.Forked{}, nil
}

func (r *reached) Export(_ context.Context, _, name, _ string) (agents.Exported, error) {
	r.note("Export", name)
	return agents.Exported{}, nil
}

func (r *reached) Import(_ context.Context, _, _, as string) (agents.Mind, error) {
	r.note("Import", as)
	return agents.Mind{}, nil
}

func (r *reached) Dream(_ context.Context, _, name string) (agents.Dreamed, error) {
	r.note("Dream", name)
	return agents.Dreamed{}, nil
}

func (r *reached) Sleep(_ context.Context, _, name string) (agents.Slept, error) {
	r.note("Sleep", name)
	return agents.Slept{}, nil
}

func TestACallRefusesANameThatIsNotOneNameBeforeTheMindsAreAsked(t *testing.T) {
	ctx := context.Background()
	team := "web"
	one := func(_ any, err error) error { return err }
	verbs := map[string]func(d calls.Deps, project, name string) error{
		"show": func(d calls.Deps, project, name string) error {
			return one(calls.Show.Run(ctx, d, calls.ShowIn{Project: project, Agent: name}, nil))
		},
		"edit": func(d calls.Deps, project, name string) error {
			return one(calls.Edit.Run(ctx, d, calls.EditIn{Project: project, Agent: name, Team: &team}, nil))
		},
		"delete": func(d calls.Deps, project, name string) error {
			return one(calls.Delete.Run(ctx, d, calls.DeleteIn{Project: project, Agent: name, Confirm: name}, nil))
		},
		"fork": func(d calls.Deps, project, name string) error {
			return one(calls.Fork.Run(ctx, d, calls.ForkIn{Project: project, Agent: name, As: "smith"}, nil))
		},
		"export": func(d calls.Deps, project, name string) error {
			return one(calls.Export.Run(ctx, d, calls.ExportIn{Project: project, Agent: name, To: "/backups"}, nil))
		},
		"dream": func(d calls.Deps, project, name string) error {
			return one(calls.Dream.Run(ctx, d, calls.DreamIn{Project: project, Agent: name}, nil))
		},
		"sleep": func(d calls.Deps, project, name string) error {
			return one(calls.Sleep.Run(ctx, d, calls.SleepIn{Project: project, Agent: name}, nil))
		},
		"create": func(d calls.Deps, project, name string) error {
			return one(calls.Create.Run(ctx, d, calls.CreateIn{Project: project, Agent: name}, nil))
		},
		"fork as": func(d calls.Deps, project, name string) error {
			return one(calls.Fork.Run(ctx, d, calls.ForkIn{Project: project, Agent: "neo", As: name}, nil))
		},
		"import as": func(d calls.Deps, project, name string) error {
			return one(calls.Import.Run(ctx, d, calls.ImportIn{Project: project, Archive: "/backups/neo.tar.gz", As: name}, nil))
		},
	}
	names := []string{"..", "../..", "../skills", "../../spwn.yaml", "a/b", `a\b`, "neo/../../skills", ".", "", "/Users/neo", "ne\x00o", "neo:latest"}
	for where, project := range map[string]string{"in a project": "/site", "outside a project": ""} {
		for verb, run := range verbs {
			for _, name := range names {
				if verb == "import as" && name == "" {
					// value: an import asked no name takes its archive's.
					continue
				}
				minds := &reached{}
				err := run(calls.Deps{Minds: minds}, project, name)
				var refused *fail.Error
				if !errors.As(err, &refused) || refused.Code != calls.BadName || refused.Type != fail.Refused || fail.ExitOf(err) != fail.ExitUsage {
					t.Errorf("%s, %s %q = %v; want it refused as %s, exit %d", where, verb, name, err, calls.BadName, fail.ExitUsage)
				}
				if len(minds.methods) != 0 {
					t.Errorf("%s, %s %q reached the Minds: %v", where, verb, name, minds.methods)
				}
			}
		}
	}
}

func TestACallReachesAnAgentMadeUnderAnotherRule(t *testing.T) {
	// invariant: an agent a folder holds is shown and deleted whatever its
	// name, as long as it is one name: the rule a new name passes is asked
	// of a new agent alone.
	ctx := context.Background()
	for _, name := range []string{"neo", "Neo_2.old", "create", "-x"} {
		minds := &reached{}
		d := calls.Deps{Minds: minds}
		if _, err := calls.Show.Run(ctx, d, calls.ShowIn{Agent: name}, nil); err != nil {
			t.Errorf("show %q = %v; want its Mind", name, err)
		}
		if _, err := calls.Delete.Run(ctx, d, calls.DeleteIn{Agent: name, Confirm: name}, nil); err != nil {
			t.Errorf("delete %q = %v; want it deleted", name, err)
		}
		if want := []string{"Mind " + name, "Mind " + name, "Delete " + name}; len(minds.methods) != len(want) || minds.methods[0] != want[0] || minds.methods[2] != want[2] {
			t.Errorf("show and delete of %q reached %v; want %v", name, minds.methods, want)
		}
	}
}
