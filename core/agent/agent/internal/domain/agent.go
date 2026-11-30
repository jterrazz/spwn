package domain

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/agent/agent/contract"
)

// value: where a project keeps its agents as the Library lays out a kind, one file each, `agents/<name>.yaml`, and the
// folder beside it that carries its files; the word its file opens with; the name its file takes inside an archive;
// and the files of its folder.
const (
	Folder   = "agents"
	Word     = "agent"
	Manifest = "agent.yaml"
	Soul     = "SOUL.md"
	Journal  = "journal"
	// value: what an archive of an agent's ends with.
	Suffix = ".tar.gz"
	// value: the longest name an agent takes.
	Longest = 63
)

// value: the tools that run an agent, the first the one a new agent runs in.
var Harnesses = []string{"claude-code", "codex"}

// value: the words under `agents` that are verbs, which no agent is named, so that a name is never read as one.
var Verbs = []string{"list", "show", "create", "edit", "delete", "fork", "export", "import", "dream", "sleep", "start", "stop", "talk", "logs"}

// invariant: a name an agent takes is read by its letters alone, before any file is opened: lowercase ASCII letters,
// digits and dashes, starting with a letter, at most Longest, and no verb. So no name holds a separator, a dot, a
// letter of another case or of another script, and a name is always one folder of the project's agents.
func Named(name string) bool {
	if name == "" || len(name) > Longest || name[0] < 'a' || name[0] > 'z' || slices.Contains(Verbs, name) {
		return false
	}
	for _, letter := range []byte(name) {
		if (letter < 'a' || letter > 'z') && (letter < '0' || letter > '9') && letter != '-' {
			return false
		}
	}
	return true
}

// value: the folder of an agent below the project, which carries its files; a name is Named first.
func At(name string) string { return Folder + "/" + name }

// value: the file of an agent below the project, which says what it is; a name is Named first.
func Entry(name string) string { return Folder + "/" + name + ".yaml" }

// value: the prompt of an agent below the project, the one file of its folder a harness is handed; a name is Named
// first.
func Prompt(name string) string { return At(name) + "/" + Soul }

// invariant: the agents a project keeps are the files of its agents' folder named `<name>.yaml`, by that name, in the
// order of their names; a hidden file is none.
func Entries(listed []string) []string {
	names := []string{}
	for _, file := range listed {
		if name, isEntry := strings.CutSuffix(file, ".yaml"); isEntry && !strings.HasPrefix(file, ".") {
			names = append(names, name)
		}
	}
	slices.Sort(names)
	return names
}

// invariant: an agent of the Library is named as the Library names a file, bare for the owner's, `@spwn/<name>` for
// one that ships, `@<source>/<name>` for a shared source's, and its own name is one an agent takes; anything else is
// refused before the Library is asked.
func Sourced(written string) (string, bool) {
	base := written
	if source, rest, found := strings.Cut(written, "/"); found {
		if len(source) < 2 || source[0] != '@' || !Named(source[1:]) {
			return "", false
		}
		base = rest
	}
	return base, Named(base)
}

// invariant: the Library answers an entry by its name in any kind, so an agent it offers is the one whose file is
// `agents/<name>.yaml`; its files are those of the folder beside it, by their path inside it, its folders the ones
// they lie in, and a new agent takes all of them but its journal.
func Offered(entry map[string][]byte, base string) ([]byte, []File, []string, bool) {
	said, found := entry[Entry(base)]
	if !found {
		return nil, nil, nil, false
	}
	var files []File
	var folders []string
	for name, bytes := range entry {
		inside, below := strings.CutPrefix(name, At(base)+"/")
		if !below || !Forked(inside) {
			continue
		}
		files = append(files, File{Name: inside, Bytes: bytes})
		for at := path.Dir(inside); at != "."; at = path.Dir(at) {
			if !slices.Contains(folders, at) {
				folders = append(folders, at)
			}
		}
	}
	slices.SortFunc(files, func(a, b File) int { return strings.Compare(a.Name, b.Name) })
	slices.Sort(folders)
	return said, files, folders, true
}

// value: the files of an agent with its `agent.yaml` as said, in place of any it held, as an archive carries them.
func Declared(files []File, said []byte) []File {
	declared := []File{{Name: Manifest, Bytes: said}}
	for _, file := range files {
		if file.Name != Manifest {
			declared = append(declared, file)
		}
	}
	return declared
}

// value: what an agent's file holds: the word of its kind, as every file of the Library opens, and its one sentence,
// the Library's summary.
type Said struct {
	Kind        string `yaml:"kind"`
	Description string `yaml:"summary"`
	Team        string `yaml:"team,omitempty"`
	Harness     string `yaml:"harness,omitempty"`
}

// invariant: a new agent runs in the first harness, with one line of purpose to replace.
func Blank(name string) Said {
	return Said{Kind: Word, Description: "A blank agent; replace this line with what " + name + " is for.", Harness: Harnesses[0]}
}

// invariant: an edit changes the fields it names alone, a field named empty is cleared, and a harness named is a
// known one.
func (s Said) Edited(team, harness *string) (Said, error) {
	if team == nil && harness == nil {
		return Said{}, contract.NothingAsked.Of("")
	}
	if harness != nil && *harness != "" && !slices.Contains(Harnesses, *harness) {
		return Said{}, contract.UnknownHarness.Of(*harness)
	}
	if team != nil {
		s.Team = *team
	}
	if harness != nil {
		s.Harness = *harness
	}
	return s, nil
}

// value: one file of an agent's folder, by its path inside it.
type File struct {
	Name  string
	Bytes []byte
}

// value: the files of a new agent's folder, with its two layers still empty.
func Scaffold(name string) ([]File, []string) {
	soul := "# " + name + "\n\nWho " + name + " is: its purpose, its values, its voice.\n"
	return []File{{Name: Soul, Bytes: []byte(soul)}}, []string{"playbooks", Journal}
}

// invariant: an archive of an agent is a gzipped tar of its folders and its plain files alone, each under its path
// inside the agent, so it lands whole at any agent's folder.
func Archive(files []File, folders []string) []byte {
	var written bytes.Buffer
	zipped := gzip.NewWriter(&written)
	archive := tar.NewWriter(zipped)
	for _, folder := range folders {
		_ = archive.WriteHeader(&tar.Header{Name: folder + "/", Typeflag: tar.TypeDir, Mode: 0o755, Format: tar.FormatPAX})
	}
	for _, file := range files {
		_ = archive.WriteHeader(&tar.Header{Name: file.Name, Typeflag: tar.TypeReg, Mode: 0o644, Size: int64(len(file.Bytes)), Format: tar.FormatPAX})
		_, _ = archive.Write(file.Bytes)
	}
	_ = archive.Close()
	_ = zipped.Close()
	return written.Bytes()
}

// value: the name an archive gives the agent it holds when none is asked: its file's name without Suffix.
func ArchiveName(archive string) string {
	return strings.TrimSuffix(archive[strings.LastIndex(archive, "/")+1:], Suffix)
}

// value: the layers of a mind, its folders right under it, each with its files by their path inside it.
func Layers(folders []string, files []string) []contract.Layer {
	layers := []contract.Layer{}
	for _, folder := range folders {
		layer := contract.Layer{Name: folder, Files: []string{}}
		for _, file := range files {
			if inside, found := strings.CutPrefix(file, folder+"/"); found {
				layer.Files = append(layer.Files, inside)
			}
		}
		layers = append(layers, layer)
	}
	return layers
}

// invariant: a fork copies every layer but the journal, which stays the agent's own.
func Forked(file string) bool {
	return file != Journal && !strings.HasPrefix(file, Journal+"/")
}
