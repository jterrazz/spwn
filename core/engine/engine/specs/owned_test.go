package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

type servedInput struct{}

type served struct {
	Output string `json:"output"`
}

var unshared = failure.Mode{Code: "server.unshared", Type: failure.Failed, When: "the port was not shared", Repair: "share it again"}

var (
	serving = extension.Declaration[servedInput, served]{Name: "server.share", Summary: "Share a port of the machine.", Example: "server share", Errors: []failure.Mode{unshared}}
	looking = extension.Declaration[servedInput, served]{Name: "server.look", Summary: "Read how the machine serves.", Example: "server look"}
)

// value: a part of the proofs that shares a port on the tailnet, and reads how it serves, each by a command it runs.
func server() extension.Extension {
	runs := func(words ...string) func(context.Context, extension.Machine, servedInput) (served, error) {
		return func(ctx context.Context, machine extension.Machine, _ servedInput) (served, error) {
			ran, err := machine.Run(ctx, words...)
			if err != nil {
				return served{}, unshared.Because(words[0], err)
			}
			return served{Output: ran.Output}, nil
		}
	}
	return extension.Extension{
		Name:    "server",
		Summary: "A part of the proofs that serves a port.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls:   []extension.Call{extension.Bind(serving, runs("tailscale", "serve", "--bg", "8080")), extension.Bind(looking, runs("tailscale", "status"))},
		Commands: []extension.Command{
			{Call: serving.Name, On: extension.OnMachine, Refuses: []string{"server.unshared"}},
			{Call: looking.Name, On: extension.OnMachine, Refuses: []string{}},
		},
	}
}

// invariant: a command the released Spwn owns the effect of is refused on a machine it holds, This Mac here, before it
// runs, whatever part asks it and however the part marks its call; any other command runs, and the same command runs
// on a machine it does not hold.
func TestThisMacRunsNoCommandTheReleasedSpwnOwns(t *testing.T) {
	var ran [][]string
	spaces := engine.Spaces{Fleet: func(engine.Reach) (engine.Fleet, error) {
		return engine.Fleet{
			Names: func(context.Context) ([]string, error) { return []string{extension.ThisMac, "dev"}, nil },
			Find: func(_ context.Context, name string) error {
				if name != extension.ThisMac && name != "dev" {
					return host.NoMachine.Of(name)
				}
				return nil
			},
			Run: func(_ context.Context, _ string, words []string) (string, int, error) {
				ran = append(ran, words)
				return "", 0, nil
			},
			Released: func(name string) bool { return name == extension.ThisMac },
			Refuses:  func(words []string) bool { return slices.Equal(words[:2], []string{"tailscale", "serve"}) },
		}, nil
	}}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, server())
	if err != nil {
		t.Fatal(err)
	}
	program := command.Program{Name: "spwn", Calls: core.Calls}
	exit, answered, refused := program.Told(context.Background(), []string{"server", "share"})
	if exit == 0 || answered != "" || refused != "server.unshared: tailscale: extension.released: tailscale serve --bg 8080" || len(ran) != 0 {
		t.Errorf("a share on This Mac: exit %d, answered %q, refused %q, ran %q; want refused before it ran", exit, answered, refused, ran)
	}
	for _, words := range [][]string{{"server", "look"}, {"server", "share", "--on", "dev"}} {
		if exit, _, refused := program.Told(context.Background(), words); exit != 0 || refused != "" {
			t.Errorf("%s: exit %d, refused %q, want it run", strings.Join(words, " "), exit, refused)
		}
	}
	if len(ran) != 2 {
		t.Errorf("ran %q, want the look on This Mac and the share on dev", ran)
	}
}
