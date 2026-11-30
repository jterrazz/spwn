package specs_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/fake"
)

// value: the folders a proof finds git in, never the PATH of the process that runs it.
const found = "/usr/local/bin:/usr/bin:/bin"

// invariant: an address git would reach by anything but https or ssh is refused before git runs: a transport run as
// a program, a local file, a path, an option.
func TestGitReachesAnAddressOverHttpsOrSshAlone(t *testing.T) {
	runner := &fake.Runner{Programs: map[string]fake.Program{}}
	git := system.Git(runner, found, t.TempDir(), "/copies")
	copy := filepath.Join(t.TempDir(), "copy")
	for _, address := range []string{"ext::sh -c touch% /tmp/owned", "file:///srv/tools.git", "/srv/tools.git", "./tools", "--upload-pack=touch /tmp/owned", "fd::17", "git://github.com/acme/tools.git", "http://github.com/acme/tools.git"} {
		if err := git.Clone(context.Background(), address, copy); err == nil {
			t.Errorf("clone %s was run", address)
		}
		if _, err := git.Fetch(context.Background(), address, copy); err == nil {
			t.Errorf("fetch %s was run", address)
		}
	}
	if asked := runner.Asked(); len(asked) > 0 {
		t.Errorf("git was run for a refused address: %v", fake.Words(asked))
	}
}

// invariant: every run of git is one fixed command, never a shell, its words led by the ones that turn hooks off and
// allow https and ssh alone, in an environment it is handed whole that reads none of the owner's configuration and
// never asks.
func TestGitRunsAsOneFixedCommandWithNoneOfTheOwnersConfiguration(t *testing.T) {
	runner := &fake.Runner{Programs: map[string]fake.Program{}}
	home := t.TempDir()
	_ = system.Git(runner, found, home, "/copies").Clone(context.Background(), "https://github.com/acme/tools.git", "/copies/tools")
	asked := runner.Asked()
	if len(asked) != 1 {
		t.Fatalf("asked %v, want one clone", fake.Words(asked))
	}
	want := []string{"-c", "core.hooksPath=/dev/null", "-c", "protocol.allow=never", "-c", "protocol.https.allow=always", "-c", "protocol.ssh.allow=always", "clone", "--quiet", "--no-checkout", "--no-tags", "--", "https://github.com/acme/tools.git", "/copies/tools"}
	if asked[0].Program != "git" || !slices.Equal(asked[0].Args, want) {
		t.Errorf("ran %s %q, want git %q", asked[0].Program, asked[0].Args, want)
	}
	env := []string{"GIT_CONFIG_NOSYSTEM=1", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_ALLOW_PROTOCOL=https:ssh", "GIT_TERMINAL_PROMPT=0", "GIT_ASKPASS=/usr/bin/false", "SSH_ASKPASS=/usr/bin/false", "GIT_SSH_COMMAND=ssh -o BatchMode=yes", "PATH=" + found, "HOME=" + home, "GIT_CEILING_DIRECTORIES=/copies"}
	if !slices.Equal(asked[0].Env, env) {
		t.Errorf("its environment is %q, want %q", asked[0].Env, env)
	}
}

// invariant: a hook a hostile copy holds never runs, nor one the owner's global configuration names: a checkout of a
// copy whose `post-checkout` hook writes a file leaves no such file.
func TestAHookOfAHostileCopyNeverRuns(t *testing.T) {
	programs := system.Programs()
	home, copy, marker := t.TempDir(), t.TempDir(), filepath.Join(t.TempDir(), "hooked")
	plain := func(args ...string) string {
		t.Helper()
		ran, err := programs.Run(context.Background(), contract.Command{Program: "git", Args: append([]string{"-C", copy}, args...), Env: []string{"PATH=" + found, "HOME=" + home, "GIT_CONFIG_NOSYSTEM=1", "GIT_AUTHOR_NAME=a", "GIT_AUTHOR_EMAIL=a@a", "GIT_COMMITTER_NAME=a", "GIT_COMMITTER_EMAIL=a@a"}})
		if err != nil || ran.Exit != 0 {
			t.Fatalf("git %v: %v %s %s", args, err, ran.Output, ran.Errors)
		}
		return strings.TrimSpace(ran.Output)
	}
	plain("init", "--quiet")
	if err := os.WriteFile(filepath.Join(copy, "plugins.yaml"), []byte("kind: plugin\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	plain("add", "plugins.yaml")
	plain("commit", "--quiet", "--no-verify", "-m", "one")
	commit := plain("rev-parse", "HEAD")
	hook := "#!/bin/sh\ntouch " + marker + "\n"
	if err := os.WriteFile(filepath.Join(copy, ".git", "hooks", "post-checkout"), []byte(hook), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(home, ".gitconfig"), []byte("[core]\n\thooksPath = "+filepath.Join(copy, ".git", "hooks")+"\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := system.Git(programs, found, home, filepath.Dir(copy)).Checkout(context.Background(), copy, commit); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(marker); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the hook of the copy ran: %v", err)
	}
}

// invariant: git never climbs into the folder of the copies to find a repository: a copy that holds none, under a
// folder that is one, is a failure, and never answers the repository above it.
func TestGitNeverClimbsOutOfACopy(t *testing.T) {
	programs := system.Programs()
	home, above := t.TempDir(), t.TempDir()
	plain := func(args ...string) {
		t.Helper()
		ran, err := programs.Run(context.Background(), contract.Command{Program: "git", Args: append([]string{"-C", above}, args...), Env: []string{"PATH=" + found, "HOME=" + home, "GIT_CONFIG_NOSYSTEM=1", "GIT_AUTHOR_NAME=a", "GIT_AUTHOR_EMAIL=a@a", "GIT_COMMITTER_NAME=a", "GIT_COMMITTER_EMAIL=a@a"}})
		if err != nil || ran.Exit != 0 {
			t.Fatalf("git %v: %v %s %s", args, err, ran.Output, ran.Errors)
		}
	}
	plain("init", "--quiet")
	plain("commit", "--quiet", "--allow-empty", "--no-verify", "-m", "above")
	copies := filepath.Join(above, "sources")
	copy := filepath.Join(copies, "acme")
	if err := os.MkdirAll(copy, 0o755); err != nil {
		t.Fatal(err)
	}
	git := system.Git(programs, found, home, copies)
	if head, err := git.Head(context.Background(), copy); err == nil {
		t.Errorf("a copy that holds no repository answered the one above it: %s", head)
	}
}
