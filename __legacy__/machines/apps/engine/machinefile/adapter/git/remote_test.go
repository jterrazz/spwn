package git_test

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/adapter/git"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/platform/local/localtest"
)

func asked() []string { return quiet("ls-remote", "--quiet", "--", url, "HEAD") }

func remote(run local.Runner, cache string) git.Remote {
	return git.NewRemote(run, local.New(nil, nil, nil, nil).FS, cache)
}

func TestTheRemoteKeepsTheContract(t *testing.T) {
	contracttest.Remote(t, func(t *testing.T, state contracttest.RemoteState) contract.Remote {
		run := localtest.NewRunner(t)
		answers := map[contracttest.RemoteState]local.Output{
			contracttest.RemoteAnswers: {Stdout: pinned + "\tHEAD\n"},
			contracttest.RemoteGone:    {ExitCode: 128, Stderr: "fatal: repository 'https://example.com/studio.git/' not found\n"},
			contracttest.RemoteSignIn:  {ExitCode: 128, Stderr: "fatal: could not read Username for 'https://example.com': terminal prompts disabled\n"},
		}
		run.On("git", asked()...).Reply(answers[state])
		return remote(run, t.TempDir())
	})
}

func TestARepositoryIsAskedWithGitsOwnPromptOffAndNothingIsWritten(t *testing.T) {
	cache := t.TempDir()
	run := localtest.NewRunner(t)
	run.On("git", asked()...).Reply(local.Output{Stdout: pinned + "\tHEAD\n"})
	if err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url}); err != nil {
		t.Fatal(err)
	}
	if len(run.Calls) != 1 || !slices.Contains(run.Calls[0].Env, "GIT_TERMINAL_PROMPT=0") {
		t.Errorf("git ran as %+v; want one ls-remote with GIT_TERMINAL_PROMPT=0", run.Calls)
	}
	if left, _ := os.ReadDir(cache); len(left) != 0 {
		t.Errorf("asking a repository left %d entries in the cache; want nothing written", len(left))
	}
}

func TestEverySignInGitAsksIsSaidAsOneAndNeverRepeated(t *testing.T) {
	for _, stderr := range []string{
		"fatal: could not read Password for 'https://jane@example.com': terminal prompts disabled",
		"remote: Invalid username or token.\nfatal: Authentication failed for 'https://example.com/studio.git/'",
		"git@example.com: Permission denied (publickey).\nfatal: Could not read from remote repository.",
	} {
		run := localtest.NewRunner(t)
		run.On("git", asked()...).Reply(local.Output{ExitCode: 128, Stderr: stderr})
		err := remote(run, t.TempDir()).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url})
		var asks *contract.SignInError
		if !errors.As(err, &asks) {
			t.Errorf("%q read as %v; want a SignInError", stderr, err)
			continue
		}
		if strings.Contains(err.Error(), "jane") || strings.Contains(err.Error(), "token") {
			t.Errorf("the sign-in refusal repeats git's words: %v", err)
		}
	}
}

func TestABranchWithNoCommitCannotBeRead(t *testing.T) {
	run := localtest.NewRunner(t)
	run.On("git", asked()...).Reply(local.Output{})
	err := remote(run, t.TempDir()).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url})
	var gone *contract.UnavailableError
	if !errors.As(err, &gone) || !strings.Contains(err.Error(), "holds no commit") {
		t.Errorf("an empty repository read as %v; want an UnavailableError saying its branch holds no commit", err)
	}
}

func TestACloneOfAnotherURLIsRefusedBeforeTheURLIsAsked(t *testing.T) {
	cache := t.TempDir()
	dir := filepath.Join(cache, "sources", "studio")
	clone(t, dir, nil)
	run := localtest.NewRunner(t)
	origin := run.On("git", in(dir, "remote", "get-url", "origin")...).Reply(local.Output{Stdout: "https://example.com/another.git\n"})
	err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url})
	var gone *contract.UnavailableError
	if !errors.As(err, &gone) || !strings.Contains(err.Error(), "the clone standing at "+dir+" was made from a url that differs from the one given, even if both name one repository") {
		t.Errorf("reach over a clone of another url: %v; want it refused with the clone's folder", err)
	}
	if strings.Contains(err.Error(), "another.git") {
		t.Errorf("the refusal repeats the clone's url, which may carry a sign-in: %v", err)
	}
	if strings.Contains(err.Error(), "delete") || !strings.Contains(err.Error(), "under another name") || !strings.Contains(err.Error(), "move that folder away") {
		t.Errorf("the refusal says %q; want what stands there and the two ways out, and no word to delete it", err)
	}
	if origin.Seen != 1 || len(run.Calls) != 1 {
		t.Errorf("git ran %d times; want the clone's url read and nothing asked", len(run.Calls))
	}
}

func TestTheClonesURLIsReadWithNoRuleOfTheOwnersGitRewritingIt(t *testing.T) {
	cache := t.TempDir()
	dir := filepath.Join(cache, "sources", "studio")
	clone(t, dir, nil)
	run := localtest.NewRunner(t)
	run.On("git", in(dir, "remote", "get-url", "origin")...).Reply(local.Output{Stdout: url + "\n"})
	run.On("git", asked()...).Reply(local.Output{Stdout: pinned + "\tHEAD\n"})
	if err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url}); err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1"} {
		if !slices.Contains(run.Calls[0].Env, want) {
			t.Errorf("the clone's url was read under %v; want %s, so a url.<base>.insteadOf of the owner's is not applied to it", run.Calls[0].Env, want)
		}
	}
}

func TestACloneOfTheSameRepositoryWrittenAnotherWayIsTheSame(t *testing.T) {
	for _, c := range []struct{ stored, typed string }{
		{"https://example.com/studio", "https://example.com/studio.git"},
		{"https://example.com/studio.git", "https://example.com/studio.git/"},
		{"https://example.com/studio/", "https://example.com/studio"},
	} {
		cache := t.TempDir()
		dir := filepath.Join(cache, "sources", "studio")
		clone(t, dir, nil)
		run := localtest.NewRunner(t)
		run.On("git", in(dir, "remote", "get-url", "origin")...).Reply(local.Output{Stdout: c.stored + "\n"})
		run.On("git", quiet("ls-remote", "--quiet", "--", c.typed, "HEAD")...).Reply(local.Output{Stdout: pinned + "\tHEAD\n"})
		if err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: c.typed}); err != nil {
			t.Errorf("a clone of %s asked as %s: %v; want the same repository", c.stored, c.typed, err)
		}
	}
}

func TestAnotherRepositoryIsNeverTheSameForLookingAlike(t *testing.T) {
	for _, stored := range []string{"https://example.com/Studio.git", "https://example.com/studio.git.git", "http://example.com/studio.git", "git@example.com:studio.git"} {
		cache := t.TempDir()
		dir := filepath.Join(cache, "sources", "studio")
		clone(t, dir, nil)
		run := localtest.NewRunner(t)
		run.On("git", in(dir, "remote", "get-url", "origin")...).Reply(local.Output{Stdout: stored + "\n"})
		var gone *contract.UnavailableError
		err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url})
		if !errors.As(err, &gone) {
			t.Fatalf("a clone of %s asked as %s: %v; want a url that differs", stored, url, err)
		}
		if strings.Contains(err.Error(), "another repository") || !strings.Contains(err.Error(), "a url that differs from the one given") {
			t.Errorf("a clone of %s asked as %s is refused as %q; want only that the urls differ, never that the repository is another", stored, url, err)
		}
	}
}

func TestACloneWithNoOriginSaysSoAndNotThatItIsAnothers(t *testing.T) {
	cache := t.TempDir()
	dir := filepath.Join(cache, "sources", "studio")
	clone(t, dir, nil)
	run := localtest.NewRunner(t)
	run.On("git", in(dir, "remote", "get-url", "origin")...).Reply(local.Output{ExitCode: 2, Stderr: "error: No such remote 'origin'\n"})
	err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url})
	var gone *contract.UnavailableError
	if !errors.As(err, &gone) || !strings.Contains(err.Error(), "the folder "+dir+" holds a clone that names no origin") {
		t.Errorf("reach over a clone with no origin: %v; want it said as a clone that names no origin", err)
	}
	if strings.Contains(err.Error(), "another repository") || strings.Contains(err.Error(), "delete") {
		t.Errorf("the refusal says %q; want neither that it is another repository's nor a word to delete it", err)
	}
	if len(run.Calls) != 1 {
		t.Errorf("git ran %d times; want the url not asked", len(run.Calls))
	}
}

func TestACloneOfTheSameURLIsLeftAndTheURLAsked(t *testing.T) {
	cache := t.TempDir()
	dir := filepath.Join(cache, "sources", "studio")
	clone(t, dir, nil)
	run := localtest.NewRunner(t)
	run.On("git", in(dir, "remote", "get-url", "origin")...).Reply(local.Output{Stdout: url + "\n"})
	run.On("git", asked()...).Reply(local.Output{Stdout: pinned + "\tHEAD\n"})
	if err := remote(run, cache).Reach(t.Context(), contract.SharedSource{Name: "studio", URL: url}); err != nil {
		t.Errorf("reach over a clone of the same url: %v", err)
	}
}
