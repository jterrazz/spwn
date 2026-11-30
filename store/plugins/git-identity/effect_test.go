package gitidentity_test

import (
	"strings"
	"testing"

	"spwn.sh/core/plugin/specs/effecttest"
	gitidentity "spwn.sh/store/plugins/git-identity"
)

// invariant: set then taken back leaves every fake system that has git as it was, from a fresh machine and from each
// ground a case of git lays, its includes and conditional includes among them; a set stopped after any step is
// finished by the next; every file it changes is one it declares.
func TestTheIdentityIsSetThenTakenBackWhole(t *testing.T) {
	if err := effecttest.Proves(gitidentity.Effect(), "Ada Lovelace <ada@example.com>", "Spwn <spwn@example.com>"); err != nil {
		t.Error(err)
	}
}

// invariant: git reads the identity Spwn wrote after the user's own, his includes among them.
func TestTheIdentitySpwnWritesIsReadAfterTheUsersOwnKeys(t *testing.T) {
	read, err := effecttest.Reads(gitidentity.Effect(), "Ada Lovelace <ada@example.com>", "git/included")
	if err != nil || len(read) == 0 {
		t.Fatalf("%v: %d systems", err, len(read))
	}
	for system, programs := range read {
		if name, email := last(programs["git"], "user.name"), last(programs["git"], "user.email"); name != "Ada Lovelace" || email != "ada@example.com" {
			t.Errorf("%s: git writes commits by %q <%q>: %q", system, name, email, programs["git"])
		}
	}
}

// invariant: each step says the key it writes and never its value, and a value that is no identity is refused in a
// sentence that never repeats it.
func TestTheStepsNameTheKeysAndNeverTheirValues(t *testing.T) {
	steps, err := gitidentity.Effect().Set("Ada Lovelace <ada@example.com>")
	if err != nil {
		t.Fatal(err)
	}
	var said []string
	for _, step := range steps {
		said = append(said, step.Does())
	}
	if words := strings.Join(said, "; "); strings.Contains(words, "Ada") || strings.Contains(words, "ada@") || !strings.Contains(words, "user.name") || !strings.Contains(words, "user.email") {
		t.Errorf("the steps say %q", words)
	}
	for _, value := range []string{"Ada", "ada@example.com", "<ada@example.com>", "Ada <ada@example.com>\nx", "Ada <ada@example.com> trailing"} {
		if _, err := gitidentity.Effect().Set(value); err == nil || strings.Contains(err.Error(), "ada") {
			t.Errorf("%q: got %v", value, err)
		}
	}
}

func last(keys []string, name string) string {
	value := ""
	for _, key := range keys {
		if held, found := strings.CutPrefix(key, name+"="); found {
			value = held
		}
	}
	return value
}
