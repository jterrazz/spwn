package specs_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

// value: what lies beside the project and must never change: a file and a folder of someone else's.
func theirs(t *testing.T) string {
	t.Helper()
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "theirs"), []byte("theirs"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(outside, "folder"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(outside, "folder", "agent.yaml"), []byte("theirs"), 0o644); err != nil {
		t.Fatal(err)
	}
	return outside
}

func untouched(t *testing.T, outside string) {
	t.Helper()
	for _, name := range []string{"theirs", "folder/agent.yaml"} {
		if data, err := os.ReadFile(filepath.Join(outside, name)); err != nil || string(data) != "theirs" {
			t.Errorf("%s is now %q, %v", name, data, err)
		}
	}
	entries, _ := os.ReadDir(outside)
	if len(entries) != 2 {
		t.Errorf("beside the project now holds %d names", len(entries))
	}
}

// invariant: a name that is not one an agent takes reaches no folder: it is refused by its letters alone, before
// anything is read or written, whichever call is asked, and the project is left as it was to the name.
func TestANameThatIsNotOneNameReachesNoFolder(t *testing.T) {
	for _, name := range []string{"..", ".", "../neo", "neo/..", "a/b", "/etc", "neo\\x", "neo.bak", ".neo", "Neo", "NEO", "nеo", "neo​", "ñeo", "neo\x00", "-neo", "9neo", "", "list", "delete", strings.Repeat("a", 64)} {
		p := newProject(t)
		p.agent("neo")
		before := p.tree()
		for _, args := range [][]string{
			{"agents", "show", name},
			{"agents", "create", name},
			{"agents", "edit", name, "--team", "core"},
			{"agents", "delete", name, "--confirm", name},
			{"agents", "fork", "neo", "--as", name},
			{"agents", "export", name},
		} {
			exit, _, refused := p.told(args...)
			if exit != 2 || !strings.HasPrefix(refused, "agent.bad-name") {
				t.Errorf("%q: %v: exit %d, %q", name, args, exit, refused)
			}
		}
		if after := p.tree(); !slices.Equal(before, after) {
			t.Errorf("%q: the project went from %v to %v", name, before, after)
		}
	}
}

// invariant: a folder of the agents whose name no agent takes is listed by its name alone, and no call reaches it.
func TestAFolderWhoseNameIsRefusedIsListedAndReachedByNoName(t *testing.T) {
	p := newProject(t)
	p.lay("agents/Neo.yaml", "kind: agent\nsummary: theirs\n")
	exit, answered, _ := p.told("agents", "list")
	if exit != 0 || answered != `{"agents":[{"name":"Neo","unreached":"a name no agent takes, which no command reaches"}]}`+"\n" {
		t.Errorf("listed %q", answered)
	}
	if exit, _, refused := p.told("agents", "delete", "Neo", "--confirm", "Neo"); exit != 2 || !strings.HasPrefix(refused, "agent.bad-name") {
		t.Errorf("deleted: %d %q", exit, refused)
	}
	if exit, _, refused := p.told("agents", "delete", "neo", "--confirm", "neo"); exit != 2 || refused != "agent.not-found: neo" {
		t.Errorf("reached by its other case: %d %q", exit, refused)
	}
	if p.holds("agents/Neo.yaml") != "kind: agent\nsummary: theirs\n" {
		t.Error("the file changed")
	}
}

// invariant: deleting an agent whose folder is a link removes nothing: neither the link nor what it names.
func TestDeletingAnAgentWhoseFolderIsALinkLeavesWhatItLinksTo(t *testing.T) {
	outside := theirs(t)
	p := newProject(t)
	p.lay("agents/neo.yaml", "kind: agent\nsummary: neo reviews\n")
	p.link(filepath.Join(outside, "folder"), "agents/neo")
	if exit, _, refused := p.told("agents", "delete", "neo", "--confirm", "neo"); exit != 2 || !strings.HasPrefix(refused, "agent.unsafe") {
		t.Errorf("got %d %q", exit, refused)
	}
	if !slices.Equal(p.tree(), []string{"agents", "agents/neo.yaml", "agents/neo@"}) {
		t.Errorf("the project holds %v", p.tree())
	}
	untouched(t, outside)
}

// invariant: deleting an agent takes its folder whole, a link inside it taken itself and never followed, and leaves
// every other agent as it was.
func TestDeletingAnAgentTakesItsFolderAndNothingThroughIt(t *testing.T) {
	outside := theirs(t)
	p := newProject(t)
	p.agent("neo")
	p.agent("neon")
	p.link(filepath.Join(outside, "folder"), "agents/neo/knowledge")
	p.link(filepath.Join(outside, "theirs"), "agents/neo/playbooks/theirs.md")
	if exit, answered, refused := p.told("agents", "delete", "neo", "--confirm", "neo"); exit != 0 || answered != `{"name":"neo"}`+"\n" {
		t.Fatalf("got %d %q %q", exit, answered, refused)
	}
	if want := []string{"agents", "agents/neon", "agents/neon.yaml", "agents/neon/SOUL.md", "agents/neon/journal", "agents/neon/journal/day.md", "agents/neon/playbooks", "agents/neon/playbooks/deploy.md"}; !slices.Equal(p.tree(), want) {
		t.Errorf("the project holds %v", p.tree())
	}
	untouched(t, outside)
}

// invariant: an agents folder that is a link is never written, listed or removed through.
func TestAnAgentsFolderBehindALinkIsNeitherWrittenNorRemovedThrough(t *testing.T) {
	outside := theirs(t)
	p := newProject(t)
	p.link(outside, "agents")
	for _, args := range [][]string{
		{"agents", "list"},
		{"agents", "create", "folder"},
		{"agents", "edit", "folder", "--team", "core"},
		{"agents", "delete", "folder", "--confirm", "folder"},
		{"agents", "export", "folder"},
		{"agents", "fork", "folder", "--as", "copy"},
	} {
		if exit, _, refused := p.told(args...); exit != 2 || !strings.HasPrefix(refused, "agent.unsafe") {
			t.Errorf("%v: got %d %q", args, exit, refused)
		}
	}
	untouched(t, outside)
}

// invariant: an edit never writes a file it does not own alone: an agent.yaml that is a second name of a file
// outside the project is refused, and both names keep their bytes.
func TestAnEditNeverWritesAFileOfTwoNames(t *testing.T) {
	outside := theirs(t)
	p := newProject(t)
	p.folder("agents")
	if err := os.WriteFile(filepath.Join(outside, "theirs"), []byte("description: theirs\nharness: codex\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Link(filepath.Join(outside, "theirs"), p.at("agents/neo.yaml")); err != nil {
		t.Fatal(err)
	}
	if exit, _, refused := p.told("agents", "edit", "neo", "--team", "core"); exit != 2 || !strings.HasPrefix(refused, "agent.unsafe") {
		t.Errorf("got %d %q", exit, refused)
	}
	if data, _ := os.ReadFile(filepath.Join(outside, "theirs")); string(data) != "description: theirs\nharness: codex\n" {
		t.Errorf("theirs is now %q", data)
	}
}

// invariant: an export never writes over a file that is there, nor through a link at its name, and leaves both as
// they were; an export to a folder of another is written there alone.
func TestAnExportNeverWritesOverNorThrough(t *testing.T) {
	outside := theirs(t)
	p := newProject(t)
	p.agent("neo")
	p.lay("neo.tar.gz", "mine")
	if exit, _, refused := p.told("agents", "export", "neo"); exit != 2 || !strings.HasPrefix(refused, "agent.archive-exists") {
		t.Errorf("over: got %d %q", exit, refused)
	}
	if p.holds("neo.tar.gz") != "mine" {
		t.Error("the file there was written over")
	}
	if err := os.Symlink(filepath.Join(outside, "theirs"), filepath.Join(outside, "neo.tar.gz")); err != nil {
		t.Fatal(err)
	}
	if exit, _, refused := p.told("agents", "export", "neo", "--to", outside); exit != 2 || !strings.HasPrefix(refused, "agent.unsafe") {
		t.Errorf("through: got %d %q", exit, refused)
	}
	if err := os.Remove(filepath.Join(outside, "neo.tar.gz")); err != nil {
		t.Fatal(err)
	}
	untouched(t, outside)
}

// invariant: an import of an archive that holds a link, a hard link, a device, a pipe, an absolute name or a name
// that climbs out is refused whole: no agent lands, its name stays free, and nothing outside the project changes.
func TestAnImportOfAHostileArchiveLandsNothing(t *testing.T) {
	outside := theirs(t)
	for does, hostile := range map[string][]byte{
		"holds a link":                 archive(append(agentEntries("neo"), contracttest.Entry{Name: "knowledge", Link: filepath.Join(outside, "folder")})...),
		"holds a link to a file":       archive(append(agentEntries("neo"), contracttest.Entry{Name: "playbooks/x.md", Link: filepath.Join(outside, "theirs")})...),
		"holds a second name":          archive(append(agentEntries("neo"), contracttest.Entry{Name: "again.md", Hard: "SOUL.md"})...),
		"holds an absolute name":       archive(append(agentEntries("neo"), contracttest.Entry{Name: filepath.Join(outside, "dropped"), Body: "x"})...),
		"climbs out":                   archive(append(agentEntries("neo"), contracttest.Entry{Name: "../../dropped", Body: "x"})...),
		"climbs out from inside":       archive(append(agentEntries("neo"), contracttest.Entry{Name: "playbooks/../../../dropped", Body: "x"})...),
		"holds a device":               device(agentEntries("neo"), '3'),
		"holds a pipe":                 device(agentEntries("neo"), '6'),
		"is a zip with a link":         contracttest.Zip(append(agentEntries("neo"), contracttest.Entry{Name: "knowledge", Link: outside})...),
		"is no archive":                []byte("not an archive at all"),
		"is past its bound in entries": many(10_001),
	} {
		p := newProject(t)
		p.folder("agents")
		p.lay("neo.tar.gz", string(hostile))
		if exit, _, refused := p.told("agents", "import", "neo.tar.gz"); exit != 2 || !strings.HasPrefix(refused, "agent.bad-archive") {
			t.Errorf("%s: got %d %q", does, exit, refused)
		}
		if !slices.Equal(p.tree(), []string{"agents", "neo.tar.gz"}) {
			t.Errorf("%s: the project holds %v", does, p.tree())
		}
		untouched(t, outside)
	}
}

// invariant: an import onto a name already there is refused, and what holds the name is left as it is.
func TestAnImportOntoANameAlreadyThereLeavesWhatHoldsIt(t *testing.T) {
	p := newProject(t)
	p.lay("agents/neo/notes", "mine")
	p.lay("neo.tar.gz", string(archive(agentEntries("neo")...)))
	if exit, _, refused := p.told("agents", "import", "neo.tar.gz"); exit != 2 || refused != "agent.exists: neo" {
		t.Errorf("got %d %q", exit, refused)
	}
	if !slices.Equal(p.tree(), []string{"agents", "agents/neo", "agents/neo/notes", "neo.tar.gz"}) || p.holds("agents/neo/notes") != "mine" {
		t.Errorf("the project holds %v", p.tree())
	}
}

// invariant: an export, then an import of what it wrote under another name, is the agent again, byte for byte.
func TestAnExportedAgentImportsBackByteForByte(t *testing.T) {
	p := newProject(t)
	p.agent("neo")
	if exit, _, refused := p.told("agents", "export", "neo"); exit != 0 {
		t.Fatalf("export: %d %q", exit, refused)
	}
	if exit, _, refused := p.told("agents", "import", "neo.tar.gz", "--as", "neo-2"); exit != 0 {
		t.Fatalf("import: %d %q", exit, refused)
	}
	for _, name := range []string{".yaml", "/SOUL.md", "/playbooks/deploy.md", "/journal/day.md"} {
		if p.holds("agents/neo-2"+name) != p.holds("agents/neo"+name) {
			t.Errorf("%s: %q, want %q", name, p.holds("agents/neo-2"+name), p.holds("agents/neo"+name))
		}
	}
	if p.holds("agents/neo-2/agent.yaml") != "<absent>" {
		t.Error("the archive's agent.yaml stayed in the folder")
	}
}

// invariant: two imports of one name at once leave one whole agent, and the one that loses removes nothing.
func TestTwoImportsOfOneNameAtOnceLeaveOneWholeAgent(t *testing.T) {
	p := newProject(t)
	p.folder("agents")
	p.lay("one.tar.gz", string(archive(agentEntries("one")...)))
	p.lay("two.tar.gz", string(archive(agentEntries("two")...)))
	var wait sync.WaitGroup
	exits := make([]int, 2)
	for i, from := range []string{"one.tar.gz", "two.tar.gz"} {
		wait.Add(1)
		go func() {
			defer wait.Done()
			exit, _, _ := command.Program{Name: "spwn", Calls: agent.Compose(&call.Router{}, p.root, contracttest.Door, shelf, yours)}.Told(context.Background(), []string{"agents", "import", from, "--as", "neo"})
			exits[i] = int(exit)
		}()
	}
	wait.Wait()
	if slices.Sort(exits); !slices.Equal(exits, []int{0, 2}) {
		t.Fatalf("the two imports ended %v", exits)
	}
	said := p.holds("agents/neo.yaml")
	if said != "kind: agent\nsummary: one reviews\nharness: claude-code\n" && said != "kind: agent\nsummary: two reviews\nharness: claude-code\n" {
		t.Fatalf("the agent says %q", said)
	}
	if want := []string{"agents", "agents/neo", "agents/neo.yaml", "agents/neo/SOUL.md", "agents/neo/playbooks", "agents/neo/playbooks/deploy.md", "one.tar.gz", "two.tar.gz"}; !slices.Equal(p.tree(), want) {
		t.Fatalf("the project holds %v", p.tree())
	}
}

// value: a gzipped tar of an agent's entries with one more of a type no agent holds: a character device or a pipe.
func device(entries []contracttest.Entry, flag byte) []byte {
	var written bytes.Buffer
	zipped := gzip.NewWriter(&written)
	writer := tar.NewWriter(zipped)
	for _, entry := range entries {
		header := &tar.Header{Name: entry.Name, Mode: 0o644, Typeflag: tar.TypeReg, Size: int64(len(entry.Body))}
		if strings.HasSuffix(entry.Name, "/") {
			header.Typeflag, header.Mode = tar.TypeDir, 0o755
		}
		_ = writer.WriteHeader(header)
		_, _ = writer.Write([]byte(entry.Body))
	}
	_ = writer.WriteHeader(&tar.Header{Name: "knowledge/null", Mode: 0o666, Typeflag: flag, Devmajor: 1, Devminor: 3})
	_ = writer.Close()
	_ = zipped.Close()
	return written.Bytes()
}

// value: an archive past the count of entries an agent's import takes.
func many(count int) []byte {
	entries := make([]contracttest.Entry, 0, count)
	for i := range count {
		entries = append(entries, contracttest.Entry{Name: "playbooks/" + strconv.Itoa(i), Body: "x"})
	}
	return archive(entries...)
}
