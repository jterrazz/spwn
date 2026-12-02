package gitsigning_test

import (
	"strings"
	"testing"

	"spwn.sh/core/plugin/specs/effecttest"
	gitsigning "spwn.sh/store/plugins/git-signing"
)

func TestSigningIsOnOrOffAndNothingElse(t *testing.T) {
	if _, err := gitsigning.Effect().Set("maybe"); err == nil || err.Error() != "it is `on` or `off`" {
		t.Errorf("maybe: got %v", err)
	}
}

func TestTheSigningSpwnWritesIsReadAfterTheUsersOwnKeys(t *testing.T) {
	for value, want := range map[string]string{"on": "true", "off": "false"} {
		read, err := effecttest.Reads(gitsigning.Effect(), value, "git/included")
		if err != nil {
			t.Fatalf("%s: %v", value, err)
		}
		if len(read) == 0 {
			t.Fatalf("%s: no system ran the steps", value)
		}
		for system, programs := range read {
			if got := last(programs["git"], "commit.gpgsign"); got != want {
				t.Errorf("%s on %s: git signs with commit.gpgsign=%s, where spwn set %s: %q", value, system, got, want, programs["git"])
			}
			if got := last(programs["git"], "gpg.format"); got != "ssh" {
				t.Errorf("%s on %s: git signs with gpg.format=%s, where spwn set ssh", value, system, got)
			}
		}
	}
}

// invariant: S4-13's property, held at the outputs of signing: no secret it is handed crosses its refusal, and no step
// of a value it takes, nor of its undo, names, reads or copies a private key.
func TestNoSecretCrossesTheOutputsOfSigning(t *testing.T) {
	if err := effecttest.Withholds(gitsigning.Effect(), "on", "off"); err != nil {
		t.Error(err)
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
