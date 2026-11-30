package specs_test

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
)

// value: the one runner every story of the command line binds to, and the home it hands each run.
const (
	runner     = "cli.specification.ts"
	runnerHome = "HOME: '$WORKDIR/.home'"
)

// invariant: a story of the command line is run through the one runner, so each run gets the home it hands: no
// document names an `env` or a `serve` of its own, which would win over the runner's, and no file of the stories but the
// runner is code that could run the program. The runner itself runs no process: it is loaded by every worker, and the
// program is built once a run by the global setup the project declares.
func TestEveryStoryRunsThroughTheOneRunner(t *testing.T) {
	for _, finding := range bypassing(os.DirFS("stories")) {
		t.Error(finding)
	}
	extensions, err := filepath.Glob("../../../extensions/*/specs/stories")
	if err != nil || len(extensions) == 0 {
		t.Fatalf("no extension's stories found: %v", err)
	}
	for _, folder := range extensions {
		for _, finding := range strays(os.DirFS(folder)) {
			t.Error(folder + "/" + finding)
		}
	}
	sound := func() fstest.MapFS {
		return fstest.MapFS{
			runner:                    {Data: []byte("defaults: {\n    " + runnerHome + ",\n}\n")},
			"machinefile/a.spec.yaml": {Data: []byte("description: a\nruns:\n    - command: machines list\n      exit: 0\n")},
		}
	}
	for _, c := range []struct {
		does  string
		bends func(fstest.MapFS)
		want  []string
	}{
		{"the stories as they are", func(fstest.MapFS) {}, nil},
		{"a document with a home of its own", func(f fstest.MapFS) {
			f["machinefile/a.spec.yaml"] = &fstest.MapFile{Data: []byte("description: a\nenv:\n    - HOME=/home/ada\nruns:\n    - command: machines list\n      exit: 0\n")}
		}, []string{"machinefile/a.spec.yaml: names `env`, which wins over the runner's, so its runs escape the home the runner hands"}},
		{"a document that serves", func(f fstest.MapFS) {
			f["machinefile/a.spec.yaml"] = &fstest.MapFile{Data: []byte("description: a\nserve: [mcp]\nruns:\n    - command: machines list\n      exit: 0\n")}
		}, []string{"machinefile/a.spec.yaml: names `serve`, which wins over the runner's, so its runs escape the home the runner hands"}},
		{"code beside the runner", func(f fstest.MapFS) {
			f["machinefile/bypass.spec.ts"] = &fstest.MapFile{Data: []byte("await specification.cli('spwn');\n")}
		}, []string{"machinefile/bypass.spec.ts: is code beside the runner, and could run the program with no home of its own"}},
		{"a runner with no home", func(f fstest.MapFS) {
			f[runner] = &fstest.MapFile{Data: []byte("defaults: {}\n")}
		}, []string{runner + ": hands no run " + runnerHome}},
		{"a runner that builds the program", func(f fstest.MapFS) {
			f[runner] = &fstest.MapFile{Data: []byte("import { execFileSync } from 'node:child_process';\nexecFileSync('go', ['build']);\ndefaults: {\n    " + runnerHome + ",\n}\n")}
		}, []string{runner + ": runs a process in every worker, where two story files build the program at once; the global setup builds it once a run"}},
	} {
		tree := sound()
		c.bends(tree)
		if got := bypassing(tree); !slices.Equal(got, c.want) {
			t.Errorf("%s: %q, want %q", c.does, got, c.want)
		}
	}
}

func bypassing(stories fs.FS) []string {
	var v []string
	raw, err := fs.ReadFile(stories, runner)
	if err != nil || !strings.Contains(string(raw), runnerHome) {
		v = append(v, runner+": hands no run "+runnerHome)
	}
	if strings.Contains(string(raw), "node:child_process") {
		v = append(v, runner+": runs a process in every worker, where two story files build the program at once; the global setup builds it once a run")
	}
	return append(v, strays(stories)...)
}

// invariant: a folder of stories, the face's or an extension's, holds documents that name no `env` and no `serve` of
// their own, and no code but the one runner.
func strays(stories fs.FS) []string {
	var v []string
	_ = fs.WalkDir(stories, ".", func(file string, entry fs.DirEntry, err error) error {
		switch {
		case err != nil:
			return err
		case entry.IsDir() && entry.Name() == "__fixtures__":
			return fs.SkipDir
		case entry.IsDir() || file == runner:
		case strings.HasSuffix(file, ".spec.yaml"):
			raw, _ := fs.ReadFile(stories, file)
			lines := strings.Split(string(raw), "\n")
			for _, key := range []string{"env", "serve"} {
				if slices.ContainsFunc(lines, func(line string) bool { return strings.HasPrefix(line, key+":") }) {
					v = append(v, fmt.Sprintf("%s: names `%s`, which wins over the runner's, so its runs escape the home the runner hands", file, key))
				}
			}
		case slices.ContainsFunc([]string{".ts", ".mts", ".js", ".mjs"}, func(suffix string) bool { return strings.HasSuffix(file, suffix) }):
			v = append(v, file+": is code beside the runner, and could run the program with no home of its own")
		}
		return nil
	})
	return v
}
