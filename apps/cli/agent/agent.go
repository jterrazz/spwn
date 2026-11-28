package agent

import (
	"context"
	"errors"
	"fmt"

	"spwn.sh/apps/cli/ui"
	worldcmd "spwn.sh/apps/cli/world"

	"github.com/spf13/cobra"
	"spwn.sh/packages/agent"
	"spwn.sh/packages/architect"
)

var (
	spawnName     string
	spawnWorld    string
	spawnImport   string
	spawnBackend  string
	ephemeralTask string
)

func init() {
	Cmd.Flags().StringVarP(&spawnName, "name", "n", "", "Agent name (default: default)")
	Cmd.Flags().StringVarP(&spawnWorld, "world", "u", "", "Target world ID")
	Cmd.Flags().StringVar(&spawnImport, "import", "", "Import Mind from tar.gz before spawning")
	Cmd.Flags().StringVar(&spawnBackend, "backend", "", "Override the runtime backend for this session (e.g. claude-code, codex).")
	Cmd.Flags().StringVar(&ephemeralTask, "ephemeral", "", "Run as ephemeral agent - no Mind, no memory, just execute this task")

	Cmd.SetHelpFunc(agentHelp)
}

func importAgent(s *ui.Stepper, name, archive string) error {
	s.Blank()
	s.Start("Importing agent...")
	if err := agent.ImportMind(name, archive); err != nil {
		return s.FailHint("Import failed", err, importHint(err))
	}
	s.Done("Imported agent", name)
	return nil
}

// value: what to do about an import that failed with err, by its cause:
// an import makes a new agent, so a name taken is never the archive's
// fault and nothing of that agent was written over.

func importHint(err error) string {
	switch {
	case errors.Is(err, agent.ErrExists):
		return "An import never writes over an agent: pass another name with --name, or delete that agent first"
	case errors.Is(err, agent.ErrBadArchive):
		return "Check that the archive exists and is a valid tar.gz"
	}
	return ""
}

func agentHelp(cmd *cobra.Command, args []string) {
	if cmd.Name() != "agent" {
		ui.MinimalHelp(cmd, args)
		return
	}

	w := cmd.OutOrStdout()
	ui.RenderGroupedHelp(w,
		ui.Strong("⬡ agent")+" "+ui.Faint("- composed minds: SOUL.md at root + 2 Mind layers (playbooks/journal); skills and knowledge are world-scoped"),
		[]ui.HelpGroup{
			{Title: "Lifecycle", Commands: []ui.HelpEntry{
				{Name: "<name>", Desc: "Open an interactive session with <name> " + ui.Faint("(shortcut)")},
			}},
			{Title: "Conversation", Commands: []ui.HelpEntry{
				{Name: "talk <name> [msg]", Desc: "Open a session with a running agent " + ui.Faint("(sync)")},
			}},
			{Title: "Observe", Commands: []ui.HelpEntry{
				{Name: "logs <name>", Desc: "Show the event log for this agent"},
			}},
			{Title: "Mind", Commands: []ui.HelpEntry{
				{Name: "station agents", Desc: "List, create, edit, delete, fork, export, import, dream and sleep an agent"},
			}},
			{Title: "Examples", Commands: []ui.HelpEntry{
				{Name: "station agents create neo", Desc: ""},
				{Name: "spwn install python --agent neo", Desc: ""},
				{Name: "spwn install skill/paper-reading --agent neo", Desc: ""},
				{Name: "spwn agent neo", Desc: ""},
			}},
		},
		"spwn agent [command]",
		"",
	)
}

// Cmd is the agent command. In the new grammar:
//   - `spwn agent` with no args and no flags -> help
//   - `spwn agent <name>` -> open an interactive session with <name>
//     (boots the world transparently if needed, then attaches a TTY
//     to the runtime inside the container)
//   - `spwn agent --flags ...` -> legacy imperative spawn
//
// Subcommands (new, ls, inspect, ...) resolve first.
var Cmd = &cobra.Command{
	Use:   "agent [name]",
	Short: "Spawn an agent into a world, or open a session with one",
	Long: `Spawn an agent into an existing world.

An agent is backed by a Mind - a persistent directory holding its SOUL.md
(purpose, voice, principles), playbooks/, and journal/. The agent survives
after the world is destroyed. Skills are build-time dependencies injected
into /world/skills/; knowledge lives at /world/knowledge/ inside each
world when the manifest opts in via worlds.<name>.knowledge; the path
resolves relative to the project root and is shared across every agent
in that world.`,
	Args: cobra.ArbitraryArgs,
	Example: `  station agents create neo          Create a blank agent
  spwn agent neo                     Open an interactive session with neo
  spwn agent -n neo -u w-abc123      Legacy: spawn named agent into world
  spwn agent --ephemeral "run tests"  Fire-and-forget ephemeral task`,
	RunE: func(cmd *cobra.Command, args []string) error {
		if len(args) == 1 && !cmd.Flags().Changed("name") && !cmd.Flags().Changed("world") &&
			!cmd.Flags().Changed("ephemeral") && !cmd.Flags().Changed("import") {
			return runInteractiveSession(cmd, args[0])
		}
		if !cmd.Flags().Changed("name") && !cmd.Flags().Changed("world") &&
			!cmd.Flags().Changed("ephemeral") && !cmd.Flags().Changed("import") {
			return cmd.Help()
		}

		ctx := context.Background()
		s := ui.New()

		if ephemeralTask != "" {
			worldID := spawnWorld
			if worldID == "" {
				s.Blank()
				return s.FailHint("Ephemeral requires --world", fmt.Errorf("no world specified"),
					"Run \"spwn world list\" to see active worlds")
			}
			arc, err := architect.NewFromEnv()
			if err != nil {
				s.Blank()
				return s.FailHint("Docker", err, "Start Docker Desktop or OrbStack, then try again")
			}
			s.Blank()
			s.Done("Ephemeral dispatched", fmt.Sprintf("%q → %s", ephemeralTask, worldID))
			s.Blank()
			return arc.SpawnNPC(ctx, worldID, ephemeralTask)
		}

		agentName := "default"
		if spawnName != "" {
			agentName = spawnName
		}

		if spawnImport != "" {
			if err := importAgent(s, agentName, spawnImport); err != nil {
				return err
			}
		}

		arc, err := architect.NewFromEnv()
		if err != nil {
			s.Blank()
			return s.FailHint("Docker", err, "Start Docker Desktop or OrbStack, then try again")
		}

		worldID := spawnWorld
		if worldID == "" {
			worlds, err := arc.List(ctx)
			if err != nil {
				s.Blank()
				return s.FailHint("Cannot list worlds", err, "")
			}
			if len(worlds) == 0 {
				s.Blank()
				return s.FailHint("No active worlds", fmt.Errorf("nothing to spawn into"),
					"Run \"spwn up -w .\" to create a world first")
			}
			if len(worlds) > 1 {
				s.Blank()
				s.Fail("Multiple worlds", fmt.Errorf("specify one with --world"))
				for _, u := range worlds {
					s.Info("", fmt.Sprintf("%-20s (%s)", u.ID, u.Status))
				}
				return &ui.DisplayedError{Err: fmt.Errorf("multiple worlds")}
			}
			worldID = worlds[0].ID
		}

		s.Blank()
		s.Done("Spawning agent into", worldID)
		s.Blank()

		if err := arc.SpawnAgent(ctx, worldID, agentName); err != nil {
			return fmt.Errorf("agent spawn failed: %w", err)
		}

		return nil
	},
}

func runInteractiveSession(cmd *cobra.Command, agentName string) error {
	if err := agent.ValidateMind(agentName); err != nil {
		return fmt.Errorf("agent %q not found\n\n  Create one with: station agents create %s", agentName, agentName)
	}
	worldName, err := findWorldForAgent(agentName)
	if err != nil {
		return err
	}
	worldcmd.SetSpawnBackend(spawnBackend)

	if err := worldcmd.UpCmd.RunE(cmd, []string{worldName}); err != nil {
		return err
	}

	SuppressTalkHeader()

	return talkCmd.RunE(cmd, []string{agentName})
}
