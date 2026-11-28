package agent

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
	"time"

	"spwn.sh/packages/platform"
)

func linkedProject(t *testing.T) (agents, outside string) {
	t.Helper()
	dir := t.TempDir()
	t.Setenv("SPWN_HOME", filepath.Join(dir, "spwn-home"))
	t.Setenv("HOME", filepath.Join(dir, "home"))
	root, outside := filepath.Join(dir, "site"), filepath.Join(dir, "outside")
	agents = filepath.Join(root, "agents")
	for _, d := range []string{filepath.Join(agents, "neo"), outside} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(outside, "rc"), []byte("runtime: outside\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	was := platform.ProjectRoot()
	platform.SetProject(root, platform.Folders{Agents: "agents", Skills: "skills", Tools: "tools", Hooks: "hooks", Commands: "commands", Profiles: "profiles"})
	t.Cleanup(func() {
		platform.SetProject(was, platform.Folders{Agents: "agents", Skills: "skills", Tools: "tools", Hooks: "hooks", Commands: "commands", Profiles: "profiles"})
	})
	return agents, outside
}

func outsideUntouched(t *testing.T, outside string) {
	t.Helper()
	if data, _ := os.ReadFile(filepath.Join(outside, "rc")); string(data) != "runtime: outside\n" {
		t.Errorf("the outside file was written: %q", data)
	}
	entries, _ := os.ReadDir(outside)
	if len(entries) != 1 {
		t.Errorf("files were created outside: %v", entries)
	}
}

func TestAnAgentYAMLLinkedOutIsNeitherReadNorWrittenThrough(t *testing.T) {
	refusals := map[bool]string{}
	for _, exists := range []bool{true, false} {
		agents, outside := linkedProject(t)
		target := filepath.Join(outside, "rc")
		if !exists {
			target = filepath.Join(outside, "missing")
		}
		if err := os.Symlink(target, filepath.Join(agents, "neo", "agent.yaml")); err != nil {
			t.Fatal(err)
		}
		m, err := LoadManifestPath(AgentDir("neo"))
		if err == nil {
			t.Fatalf("an agent.yaml linked out was read: %+v", m)
		}
		refusals[exists] = strings.ReplaceAll(err.Error(), agents, "<agents>")
		if err := SaveManifest("neo", &Manifest{}); err == nil {
			t.Error("an agent.yaml linked out was written through")
		}
		outsideUntouched(t, outside)
	}
	if refusals[true] != refusals[false] {
		t.Errorf("the refusal tells what is outside: %q vs %q", refusals[true], refusals[false])
	}
}

func TestAJournalLinkedOutIsNotWrittenInto(t *testing.T) {
	agents, outside := linkedProject(t)
	if err := os.Symlink(outside, filepath.Join(agents, "neo", "journal")); err != nil {
		t.Fatal(err)
	}
	mind := filepath.Join(agents, "neo")
	if err := AppendJournal(mind, "w1", 0, time.Second); err == nil {
		t.Error("a journal entry was written through a link out")
	}
	if err := SaveSession(mind, &Session{ID: "s", AgentName: "neo", WorldID: "w1"}); err == nil {
		t.Error("a session was written through a link out")
	}
	outsideUntouched(t, outside)
}

func TestAnAgentYAMLThatIsAFIFODoesNotBlock(t *testing.T) {
	agents, _ := linkedProject(t)
	if err := syscall.Mkfifo(filepath.Join(agents, "neo", "agent.yaml"), 0o644); err != nil {
		t.Skipf("mkfifo: %v", err)
	}
	done := make(chan error, 1)
	go func() { _, err := LoadManifestPath(AgentDir("neo")); done <- err }()
	select {
	case err := <-done:
		if err == nil {
			t.Error("a FIFO agent.yaml was read as a manifest")
		}
	case <-time.After(10 * time.Second):
		t.Fatal("a FIFO agent.yaml blocked the read")
	}
}

func TestARenamedAgentsFolderBehindALinkIsNeitherWrittenNorRemovedThrough(t *testing.T) {
	_, outside := linkedProject(t)
	root := platform.ProjectRoot()
	if err := os.MkdirAll(filepath.Join(outside, "agents", "neo"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(outside, "agents", "neo", "SOUL.md"), []byte("outside\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(root, "vendor")); err != nil {
		t.Fatal(err)
	}
	platform.SetProject(root, platform.Folders{Agents: "vendor/agents", Skills: "skills", Tools: "tools", Hooks: "hooks", Commands: "commands", Profiles: "profiles"})
	if _, err := InitMind("trinity"); err == nil {
		t.Error("InitMind wrote through vendor, a link out of the project")
	}
	if _, err := Fork("neo", "smith", nil); err == nil {
		t.Error("Fork read and wrote through vendor, a link out of the project")
	}
	if err := ValidateMind("neo"); err == nil {
		t.Error("ValidateMind read through vendor, a link out of the project")
	}
	if agents, err := ListAgents(); err == nil && len(agents) != 0 {
		t.Errorf("ListAgents read through vendor: %+v", agents)
	}
	if err := DeleteAgent("neo"); err == nil {
		t.Error("DeleteAgent removed through vendor, a link out of the project")
	}
	entries, _ := os.ReadDir(filepath.Join(outside, "agents"))
	if data, _ := os.ReadFile(filepath.Join(outside, "agents", "neo", "SOUL.md")); string(data) != "outside\n" || len(entries) != 1 {
		t.Errorf("the outside agents folder was touched: %v, %q", entries, data)
	}
}

func TestAMindBehindALinkedAgentsFolderIsNotJournaledDreamedSleptOrExportedThrough(t *testing.T) {
	_, outside := linkedProject(t)
	root := platform.ProjectRoot()
	neo := filepath.Join(outside, "agents", "neo")
	for rel, data := range map[string]string{
		"SOUL.md": "outside\n",
		"journal/2026-01-01_000000.000000000_w1.md": "- **Exit Code:** 0\n",
		"journal/w1.json":  `{"id":"s","agent_name":"neo","world_id":"w1"}`,
		"playbooks/old.md": "old\n",
	} {
		if err := os.MkdirAll(filepath.Dir(filepath.Join(neo, rel)), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(neo, rel), []byte(data), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	long := time.Now().Add(-365 * 24 * time.Hour)
	for _, rel := range []string{"journal/2026-01-01_000000.000000000_w1.md", "journal/w1.json", "playbooks/old.md"} {
		if err := os.Chtimes(filepath.Join(neo, rel), long, long); err != nil {
			t.Fatal(err)
		}
	}
	tree := func() []string {
		var all []string
		_ = filepath.WalkDir(outside, func(p string, _ os.DirEntry, _ error) error { all = append(all, p); return nil })
		return all
	}
	before := tree()
	if err := os.Symlink(outside, filepath.Join(root, "vendor")); err != nil {
		t.Fatal(err)
	}
	platform.SetProject(root, platform.Folders{Agents: "vendor/agents", Skills: "skills", Tools: "tools", Hooks: "hooks", Commands: "commands", Profiles: "profiles"})
	mind := AgentDir("neo")
	if entries, err := ListJournal(mind, 0); err == nil && len(entries) != 0 {
		t.Errorf("ListJournal read through vendor: %+v", entries)
	}
	if sessions, err := ListSessions(mind); err == nil && len(sessions) != 0 {
		t.Errorf("ListSessions read through vendor: %+v", sessions)
	}
	if s, err := LoadSession(mind, "w1"); err == nil && s != nil {
		t.Errorf("LoadSession read through vendor: %+v", s)
	}
	if r, err := Dream("neo"); err == nil && !r.Skipped {
		t.Errorf("Dream read and wrote through vendor: %+v", r)
	}
	if r, err := Sleep("neo"); err == nil {
		t.Errorf("Sleep archived and pruned through vendor: %+v", r)
	}
	out := t.TempDir()
	if archive, err := ExportMind("neo", out, nil); err == nil {
		t.Errorf("ExportMind read through vendor: %s", archive)
	}
	if after := tree(); !slices.Equal(before, after) {
		t.Errorf("the outside Mind was touched: %v, then %v", before, after)
	}
	if data, _ := os.ReadFile(filepath.Join(neo, "playbooks", "old.md")); string(data) != "old\n" {
		t.Errorf("the outside playbook was moved or written: %q", data)
	}
}

func TestAnAgentInsideTheProjectIsSavedAndLoaded(t *testing.T) {
	linkedProject(t)
	if err := SaveManifest("neo", &Manifest{Description: "inside"}); err != nil {
		t.Fatal(err)
	}
	m, err := LoadManifestPath(AgentDir("neo"))
	if err != nil || m == nil || m.Description != "inside" {
		t.Fatalf("loaded %+v %v", m, err)
	}
	if err := AppendJournal(AgentDir("neo"), "w1", 0, time.Second); err != nil {
		t.Fatal(err)
	}
}
