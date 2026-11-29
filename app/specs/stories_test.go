package specs_test

import (
	"bytes"
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"go.yaml.in/yaml/v3"

	"spwn.sh/core/machine/machine/specs/standin"
)

// value: where the stories of the command line are.
const stories = "../cli/specs/stories"

// value: the keys of a document of `@jterrazz/test` this runner reads: a document with any other key is refused,
// never half run.
type story struct {
	Description string `yaml:"description"`
	Runs        []struct {
		Command string `yaml:"command"`
		Exit    int    `yaml:"exit"`
		Stdout  string `yaml:"stdout"`
		Stderr  string `yaml:"stderr"`
	} `yaml:"runs"`
}

// invariant: every story of the command line is run against the built program, on a host whose one machine, `dev`,
// is running, with a home of its own and an empty project: each run's exit status and both its streams are compared
// whole. A story is told the day it is written, so a command whose story is red fails the gate.
func TestEveryStoryOfTheCommandLine(t *testing.T) {
	var documents []string
	_ = filepath.WalkDir(stories, func(file string, entry fs.DirEntry, err error) error {
		if err == nil && strings.HasSuffix(file, ".spec.yaml") {
			documents = append(documents, file)
		}
		return err
	})
	if len(documents) == 0 {
		t.Fatalf("%s holds no story", stories)
	}
	binary := build(t, root)
	for _, document := range documents {
		raw, err := os.ReadFile(document)
		if err != nil {
			t.Fatal(err)
		}
		var told story
		decoder := yaml.NewDecoder(bytes.NewReader(raw))
		decoder.KnownFields(true)
		if err := decoder.Decode(&told); err != nil {
			t.Fatalf("%s: is no story this runner reads: %v", document, err)
		}
		t.Run(told.Description, func(t *testing.T) {
			home := t.TempDir()
			hypervisor := standin.Hypervisor(t, map[string]string{"dev": "running"}, nil)
			for _, r := range told.Runs {
				var stdout, stderr bytes.Buffer
				run := exec.Command(binary, strings.Fields(r.Command)...)
				run.Dir, run.Stdout, run.Stderr = t.TempDir(), &stdout, &stderr
				run.Env = []string{"PATH=" + os.Getenv("PATH"), "HOME=" + home, "XDG_CONFIG_HOME=" + home + "/config", "XDG_DATA_HOME=" + home + "/data",
					"XDG_STATE_HOME=" + home + "/state", "XDG_CACHE_HOME=" + home + "/cache", "SPWN_ENGINE_HYPERVISOR=" + hypervisor}
				exit := 0
				var exited *exec.ExitError
				if err := run.Run(); errors.As(err, &exited) {
					exit = exited.ExitCode()
				} else if err != nil {
					t.Fatal(err)
				}
				if exit != r.Exit || stdout.String() != r.Stdout || stderr.String() != r.Stderr {
					t.Errorf("%s: %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", document, r.Command, exit, r.Exit, stdout.String(), r.Stdout, stderr.String(), r.Stderr)
				}
			}
		})
	}
}
