package git_test

import (
	"context"
	"maps"
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/git"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract/contracttest"
)

// value: a runner that answers `git config` as git does over
// `~/.gitconfig` (keys), the file its `[include]` names, which comes before
// its own keys (included), and the files of its `[includeIf]`s by path,
// which a read outside their repositories never sees (conditional).
type config struct {
	local.Runner
	keys        map[string]string
	included    map[string]string
	conditional map[string]map[string]string
	refused     string
	// value: the writes git refuses, by what follows `config --global`.
	refuse func(rest []string) bool
	writes int
}

func answer(v string, ok bool) (local.Output, error) {
	if !ok {
		return local.Output{ExitCode: 1}, nil
	}
	return local.Output{Stdout: v + "\n"}, nil
}

func (c *config) Output(_ context.Context, cmd local.Cmd) (local.Output, error) {
	args := cmd.Args
	if cmd.Name == "git" && len(args) == 5 && args[0] == "config" && args[1] == "--file" && args[3] == "--includes" {
		v, ok := c.conditional[args[2]][args[4]]
		return answer(v, ok)
	}
	if cmd.Name != "git" || len(args) < 3 || args[0] != "config" || args[1] != "--global" {
		return local.Output{ExitCode: 97, Stderr: "unexpected invocation"}, nil
	}
	if slices.Equal(args[2:], []string{"--includes", "--null", "--show-origin", "--type=path", "--get-regexp", `^includeif\..*\.path$`}) {
		var out strings.Builder
		for _, p := range slices.Sorted(maps.Keys(c.conditional)) {
			out.WriteString("file:/home/u/.gitconfig\x00includeif.gitdir:~/work/.path\n" + p + "\x00")
		}
		return answer(out.String(), len(c.conditional) > 0)
	}
	switch rest := args[2:]; {
	case len(rest) == 2 && rest[0] == "--includes":
		v, ok := c.keys[rest[1]]
		if !ok {
			v, ok = c.included[rest[1]]
		}
		return answer(v, ok)
	case len(rest) == 1:
		v, ok := c.keys[rest[0]]
		return answer(v, ok)
	case len(rest) == 2 && c.refuse != nil && c.refuse(rest):
		return local.Output{ExitCode: 255, Stderr: "error: could not lock config file"}, nil
	case len(rest) == 2 && rest[0] == "--unset":
		delete(c.keys, rest[1])
		c.writes++
	case len(rest) == 2 && rest[0] == c.refused:
		return local.Output{ExitCode: 255, Stderr: "error: could not lock config file"}, nil
	case len(rest) == 2:
		c.keys[rest[0]] = rest[1]
		c.writes++
	}
	return local.Output{}, nil
}

var identity = catalog.Setting{Name: "git-identity", Effect: catalog.ProcGitIdentity}

func TestApplier(t *testing.T) {
	contracttest.Applier(t, func(*testing.T) contracttest.Opened {
		c := &config{keys: map[string]string{}}
		return contracttest.Opened{
			Applier: git.NewIdentity(c),
			Package: identity,
			Values:  map[string]string{"name": "Jane Doe", "email": "jane@example.com"},
			Edit:    func(*testing.T) { c.keys["user.email"] = "mine@example.com" },
		}
	})
}

func TestApplyingTwiceWritesNothingTheSecondTime(t *testing.T) {
	c := &config{keys: map[string]string{}}
	applier := git.NewIdentity(c)
	values := map[string]string{"name": "Jane Doe", "email": "jane@example.com"}
	if _, err := applier.Apply(context.Background(), identity, values, settings.Write{}); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	written := c.writes
	change, err := applier.Apply(context.Background(), identity, values, settings.Write{})
	if err != nil || c.writes != written {
		t.Fatalf("second Apply wrote %d more, err %v", c.writes-written, err)
	}
	if got := change.Steps[0].Detail; !strings.HasPrefix(got, "already") {
		t.Fatalf("second Apply said %q; want it already there", got)
	}
}

func TestTheStepsNameTheKeysAndNeverTheirValues(t *testing.T) {
	c := &config{keys: map[string]string{}}
	applier := git.NewIdentity(c)
	values := map[string]string{"name": "Jane Doe", "email": "jane@example.com"}
	for _, pass := range []string{"first", "second"} {
		change, err := applier.Apply(context.Background(), identity, values, settings.Write{})
		if err != nil {
			t.Fatalf("%s Apply: %v", pass, err)
		}
		for _, s := range change.Steps {
			if strings.Contains(s.Detail, "Jane") || strings.Contains(s.Detail, "jane@") {
				t.Fatalf("%s Apply's step says %q; want the keys, never the values", pass, s.Detail)
			}
		}
	}
}

func TestAWriteThatFailsPartWayLeavesTheIdentityAsItWas(t *testing.T) {
	for _, earlier := range []map[string]string{nil, {"name": "Old Name", "email": "old@example.com"}} {
		for _, refused := range []string{"user.email", "station.identity"} {
			c := &config{keys: map[string]string{"core.editor": "vim"}}
			applier := git.NewIdentity(c)
			if earlier != nil {
				if _, err := applier.Apply(context.Background(), identity, earlier, settings.Write{}); err != nil {
					t.Fatalf("earlier Apply: %v", err)
				}
			}
			want := maps.Clone(c.keys)
			c.refused = refused
			if _, err := applier.Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err == nil {
				t.Fatalf("a refused %s write over %v: Apply passed, want its error", refused, earlier)
			}
			if !maps.Equal(c.keys, want) {
				t.Fatalf("a refused %s write over %v left %v, want %v", refused, earlier, c.keys, want)
			}
		}
	}
}

func undoSays(t *testing.T, applier *git.Identity) string {
	t.Helper()
	change, err := applier.Undo(context.Background(), identity)
	if err != nil || len(change.Steps) != 1 {
		t.Fatalf("Undo = %+v, %v; want one step", change.Steps, err)
	}
	return change.Steps[0].Detail
}

func TestAKeyAFailedApplyCouldNotPutBackIsNamedRecordedAndTakenBackByUndo(t *testing.T) {
	c := &config{keys: map[string]string{"core.editor": "vim"}}
	applier := git.NewIdentity(c)
	c.refuse = func(rest []string) bool {
		return rest[0] == "user.email" || slices.Equal(rest, []string{"--unset", "user.name"})
	}
	_, err := applier.Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{})
	if err == nil || !strings.Contains(err.Error(), "user.email was not written") || !strings.Contains(err.Error(), "user.name holds the new value, recorded as Machines'") {
		t.Fatalf("Apply = %v; want it to name the key not written and the key left changed, with its state", err)
	}
	if c.keys["user.name"] != "Jane Doe" || c.keys["user.email"] != "" {
		t.Fatalf("the refusals left %v; want the name written and no email", c.keys)
	}
	c.refuse = nil
	if said := undoSays(t, applier); said != "identity removed" {
		t.Fatalf("Undo said %q of a name Machines wrote; want it taken back", said)
	}
	if !maps.Equal(c.keys, map[string]string{"core.editor": "vim"}) {
		t.Fatalf("Undo left %v; want the person's own key alone", c.keys)
	}
}

func TestAnApplyKilledAfterItsFirstKeyIsFinishedByTheNextAndTakenBackWhole(t *testing.T) {
	want := map[string]string{"name": "Jane Doe", "email": "jane@example.com"}
	c := &config{keys: map[string]string{"core.editor": "vim"}}
	applier := git.NewIdentity(c)
	if _, err := applier.Apply(context.Background(), identity, want, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	// value: the state a kill leaves between the first key and the second:
	// the record of both, the name written, no email yet.
	delete(c.keys, "user.email")

	if _, err := applier.Apply(context.Background(), identity, want, settings.Write{}); err != nil {
		t.Fatalf("the next Apply: %v", err)
	}
	if c.keys["user.name"] != "Jane Doe" || c.keys["user.email"] != "jane@example.com" {
		t.Fatalf("the next Apply left %v; want both keys", c.keys)
	}
	if said := undoSays(t, applier); said != "identity removed" {
		t.Fatalf("Undo said %q", said)
	}
	if !maps.Equal(c.keys, map[string]string{"core.editor": "vim"}) {
		t.Fatalf("Undo left %v; want the person's own key alone", c.keys)
	}
}

func TestAKeyLeftChangedWithNoRecordOfItIsNeverCalledYours(t *testing.T) {
	c := &config{keys: map[string]string{}}
	applier := git.NewIdentity(c)
	records := 0
	c.refuse = func(rest []string) bool {
		if rest[0] == "station.identity" {
			records++
			return records > 1
		}
		return rest[0] == "user.email" || rest[0] == "--unset"
	}
	_, err := applier.Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{})
	if err == nil || !strings.Contains(err.Error(), "user.name holds the new value and its record could not be written: unset it with `git config --global --unset user.name`") {
		t.Fatalf("Apply = %v; want it to name the key left changed and how to take it back", err)
	}
	c.refuse = nil
	if said := undoSays(t, applier); strings.Contains(said, "yours") {
		t.Fatalf("Undo said %q of a name Machines wrote", said)
	}
	if c.keys["user.name"] != "Jane Doe" {
		t.Fatalf("Undo took %v; want a key its record does not match left", c.keys)
	}
}

func TestAnUndoThatFailsPartWayNamesWhatIsLeftAndTheNextOneTakesIt(t *testing.T) {
	c := &config{keys: map[string]string{}}
	applier := git.NewIdentity(c)
	if _, err := applier.Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	c.refuse = func(rest []string) bool { return slices.Equal(rest, []string{"--unset", "user.email"}) }
	_, err := applier.Undo(context.Background(), identity)
	if err == nil || !strings.Contains(err.Error(), "user.email was not unset: it is still set, recorded as Machines'") {
		t.Fatalf("Undo = %v; want it to name the key left and its state", err)
	}
	if c.keys["user.name"] != "" || c.keys["user.email"] != "jane@example.com" {
		t.Fatalf("the refused unset left %v; want the email alone", c.keys)
	}
	c.refuse = nil
	if said := undoSays(t, applier); said != "identity removed" {
		t.Fatalf("the next Undo said %q of an email Machines wrote; want it taken back", said)
	}
	if len(c.keys) != 0 {
		t.Fatalf("the next Undo left %v; want nothing", c.keys)
	}
}

func TestAnIdentityMachinesDidNotWriteIsKeptByUndo(t *testing.T) {
	c := &config{keys: map[string]string{"user.name": "Jane Doe", "user.email": "jane@example.com"}}
	applier := git.NewIdentity(c)
	if _, err := applier.Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	if c.writes != 0 {
		t.Fatalf("Apply over the same identity wrote %d keys, want none", c.writes)
	}
	if _, err := applier.Undo(context.Background(), identity); err != nil {
		t.Fatalf("Undo: %v", err)
	}
	if c.keys["user.name"] != "Jane Doe" || c.keys["user.email"] != "jane@example.com" {
		t.Fatalf("Undo took an identity Machines never wrote: %v", c.keys)
	}
}

func TestAnotherIdentityMachinesDidNotWriteIsRefusedByItsKey(t *testing.T) {
	for key, keys := range map[string]map[string]string{
		"user.name":  {"user.name": "Someone Else"},
		"user.email": {"user.name": "Jane Doe", "user.email": "mine@example.com"},
	} {
		t.Run(key, func(t *testing.T) {
			c := &config{keys: keys}
			_, err := git.NewIdentity(c).Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{})
			if err == nil || !strings.HasPrefix(err.Error(), key+" is already set") || strings.Contains(err.Error(), "@example.com") || strings.Contains(err.Error(), "Someone") {
				t.Fatalf("Apply said %v; want a refusal naming %s and never its value", err, key)
			}
			if c.writes != 0 {
				t.Fatalf("a refused identity still wrote %d keys", c.writes)
			}
		})
	}
}

func TestTheValuesGivenAreHeldOnlyWhenGitHoldsThem(t *testing.T) {
	// invariant: Given and Apply answer by one comparison: what Given says
	// is left is, word for word, what Apply refuses with, and neither
	// writes; what Given says would be written, Apply writes.
	jane := map[string]string{"name": "Jane Doe", "email": "jane@example.com"}
	ctx := context.Background()
	for name, c := range map[string]struct {
		keys map[string]string
		held bool
		left string
	}{
		"git holds what is given":       {map[string]string{"user.name": "Jane Doe", "user.email": "jane@example.com"}, true, ""},
		"git holds nothing":             {map[string]string{}, false, ""},
		"git holds another identity":    {map[string]string{"user.name": "Ada Byron", "user.email": "ada@example.org"}, false, "user.name is already set for every repository to another value than the one given, and not by Machines: it is left as it is; unset it with `git config --global --unset user.name`, or drop the git-identity setting"},
		"git holds another email alone": {map[string]string{"user.name": "Jane Doe", "user.email": "mine@example.com"}, false, "user.email is already set for every repository to another value than the one given, and not by Machines: it is left as it is; unset it with `git config --global --unset user.email`, or drop the git-identity setting"},
	} {
		t.Run(name, func(t *testing.T) {
			c2 := &config{keys: maps.Clone(c.keys)}
			applier := git.NewIdentity(c2)
			got, err := applier.Given(ctx, identity, jane)
			if err != nil || got.Held != c.held || got.Left != c.left {
				t.Fatalf("Given = %+v, %v; want held %v, left %q", got, err, c.held, c.left)
			}
			if c2.writes != 0 {
				t.Fatalf("Given wrote %d keys", c2.writes)
			}
			if now, _ := applier.Observe(ctx, identity); c.left != "" && !now.Present() {
				t.Fatalf("Observe = %+v; the case wants an identity git holds", now)
			}
			_, err = applier.Apply(ctx, identity, jane, settings.Write{})
			switch {
			case c.left != "" && (err == nil || err.Error() != c.left || c2.writes != 0):
				t.Fatalf("Apply said %v after %d writes; want Given's own sentence and no write", err, c2.writes)
			case c.left == "" && err != nil:
				t.Fatalf("Apply: %v", err)
			case c.left == "" && c.held != (c2.writes == 0):
				t.Fatalf("Apply wrote %d keys with held %v", c2.writes, c.held)
			}
		})
	}
}

func TestAnIdentityMachinesWroteIsNotHeldOnceOtherValuesAreGiven(t *testing.T) {
	c := &config{keys: map[string]string{}}
	applier := git.NewIdentity(c)
	ctx := context.Background()
	if _, err := applier.Apply(ctx, identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	got, err := applier.Given(ctx, identity, map[string]string{"name": "Jane Doe", "email": "jane@work.example"})
	if err != nil || got.Held || got.Left != "" {
		t.Fatalf("Given = %+v, %v; want an identity Machines wrote neither held nor left: apply writes the new one", got, err)
	}
}

func TestABadValueGivenIsSaidLeftInApplysWords(t *testing.T) {
	c := &config{keys: map[string]string{"user.name": "Jane Doe", "user.email": "jane@example.com"}}
	got, err := git.NewIdentity(c).Given(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": " "})
	if err != nil || got.Held || got.Left != "email is empty: git needs one" {
		t.Fatalf("Given = %+v, %v; want the refusal Apply makes of an empty email", got, err)
	}
}

func TestAnIdentityAFileGitIncludesHoldsIsRefusedByItsKey(t *testing.T) {
	c := &config{keys: map[string]string{}, included: map[string]string{"user.name": "Jane Doe", "user.email": "mine@example.com"}}
	_, err := git.NewIdentity(c).Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{})
	if err == nil || !strings.HasPrefix(err.Error(), "user.email is set for every repository by a file `git config --global` includes") || strings.Contains(err.Error(), "@example.com") {
		t.Fatalf("Apply said %v; want a refusal naming user.email, an include, and never its value", err)
	}
	if c.writes != 0 {
		t.Fatalf("a refused identity still wrote %d keys", c.writes)
	}
}

func TestAnIdentityAnIncludeIfSetsForSomeRepositoriesIsRefusedByTheKeyApplyWouldWrite(t *testing.T) {
	work := func(keys map[string]string) map[string]map[string]string {
		return map[string]map[string]string{"/home/u/.work-id": keys}
	}
	c := &config{keys: map[string]string{}, conditional: work(map[string]string{"user.email": "work@example.com"})}
	_, err := git.NewIdentity(c).Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{})
	if err == nil || !strings.HasPrefix(err.Error(), "user.email is set by a file `git config --global` includes, for some repositories") || strings.Contains(err.Error(), "@example.com") {
		t.Fatalf("Apply said %v; want a refusal naming user.email, an include, and never its value", err)
	}
	if c.writes != 0 {
		t.Fatalf("a refused identity still wrote %d keys", c.writes)
	}
	c = &config{keys: map[string]string{"user.name": "Jane Doe"}, conditional: work(map[string]string{"user.name": "Jane Work"})}
	if _, err := git.NewIdentity(c).Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err != nil {
		t.Fatalf("an includeIf's name, a key Apply leaves, refused the email: %v", err)
	}
	if c.keys["user.email"] != "jane@example.com" {
		t.Fatalf("Apply left %v; want the email written", c.keys)
	}
}

func TestUndoTakesBackOnlyTheKeysMachinesWrote(t *testing.T) {
	c := &config{keys: map[string]string{"user.name": "Jane Doe"}}
	applier := git.NewIdentity(c)
	if _, err := applier.Apply(context.Background(), identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	if c.keys["user.email"] != "jane@example.com" {
		t.Fatalf("Apply left %v; want the email written", c.keys)
	}
	if _, err := applier.Undo(context.Background(), identity); err != nil {
		t.Fatalf("Undo: %v", err)
	}
	if len(c.keys) != 1 || c.keys["user.name"] != "Jane Doe" {
		t.Fatalf("Undo left %v; want the person's name alone", c.keys)
	}
}

func TestAnIdentityMachinesWroteIsReplacedByTheNextApply(t *testing.T) {
	c := &config{keys: map[string]string{}}
	applier := git.NewIdentity(c)
	ctx := context.Background()
	if _, err := applier.Apply(ctx, identity, map[string]string{"name": "Jane Doe", "email": "jane@example.com"}, settings.Write{}); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	if _, err := applier.Apply(ctx, identity, map[string]string{"name": "Jane Doe", "email": "jane@work.example"}, settings.Write{}); err != nil {
		t.Fatalf("a new email over Machines' own was refused: %v", err)
	}
	if _, err := applier.Undo(ctx, identity); err != nil {
		t.Fatalf("Undo: %v", err)
	}
	if len(c.keys) != 0 {
		t.Fatalf("Undo left %v; want nothing: Machines wrote it all", c.keys)
	}
}

func TestABadValueIsRefusedBeforeAnythingIsWritten(t *testing.T) {
	for name, values := range map[string]map[string]string{
		"no name":        {"email": "jane@example.com"},
		"blank email":    {"name": "Jane Doe", "email": "  "},
		"a newline":      {"name": "Jane\nDoe", "email": "jane@example.com"},
		"a bell in mail": {"name": "Jane Doe", "email": "jane@example.com\a"},
	} {
		t.Run(name, func(t *testing.T) {
			c := &config{keys: map[string]string{}}
			if _, err := git.NewIdentity(c).Apply(context.Background(), identity, values, settings.Write{}); err == nil {
				t.Fatal("Apply accepted it")
			}
			if c.writes != 0 {
				t.Fatalf("a refused value still wrote %d keys", c.writes)
			}
		})
	}
}
