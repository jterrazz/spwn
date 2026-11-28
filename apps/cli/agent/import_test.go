package agent

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/apps/cli/ui"
	"spwn.sh/packages/agent"
	"spwn.sh/packages/platform"
)

func TestImportOntoANameAnAgentHasIsRefusedAndWritesOverNothing(t *testing.T) {
	base := t.TempDir()
	t.Setenv("HOME", filepath.Join(base, "home"))
	t.Setenv("SPWN_HOME", filepath.Join(base, "spwn-home"))
	was, folders := platform.ProjectRoot(), platform.ProjectFolders()
	platform.SetProject("", platform.Folders{})
	t.Cleanup(func() { platform.SetProject(was, folders) })

	dir, err := agent.InitMind("neo")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(dir, base+string(filepath.Separator)) {
		t.Fatalf("the agent is at %q, not under %q", dir, base)
	}
	soul := filepath.Join(dir, platform.SoulFileName)
	if err := os.WriteFile(soul, []byte("archived\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(base, "out")
	if err := os.MkdirAll(out, 0o755); err != nil {
		t.Fatal(err)
	}
	archive, err := agent.ExportMind("neo", out, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(soul, []byte("the owner's own, written since\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	err = importAgent(ui.New(), "neo", archive)
	if !errors.Is(err, agent.ErrExists) || !strings.Contains(err.Error(), `agent "neo" already exists`) {
		t.Errorf("spwn agent --name neo --import = %v; want the name refused as taken", err)
	}
	if hint := importHint(err); !strings.Contains(hint, "never writes over an agent") {
		t.Errorf("the hint = %q; want it to say an import writes over nothing, not to check the archive", hint)
	}
	if body, err := os.ReadFile(soul); err != nil || string(body) != "the owner's own, written since\n" {
		t.Errorf("%s = %q, %v; want what the owner wrote since the export", platform.SoulFileName, body, err)
	}
}
