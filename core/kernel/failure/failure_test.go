package failure_test

import (
	"errors"
	"fmt"
	"testing"

	"spwn.sh/core/kernel/failure"
)

var full = failure.Mode{Code: "disk.full", Type: failure.Refused, When: "the disk is full", Repair: "free some space"}

func TestTheExitCodeComesFromTheType(t *testing.T) {
	exits := map[failure.Type]failure.Exit{
		failure.Refused:  failure.ExitUsage,
		failure.NotFound: failure.ExitUsage,
		failure.Failed:   failure.ExitFailure,
	}
	for kind, want := range exits {
		if got := kind.Exit(); got != want {
			t.Errorf("%s exits %d, want %d", kind, got, want)
		}
	}
}

func TestAnErrorReadsAsItsCodeSubjectAndCause(t *testing.T) {
	err := full.Because("data", errors.New("no space left"))
	if got, want := err.Error(), "disk.full: data: no space left"; got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}

func TestFromKeepsADeclaredFailureAndNamesTheRest(t *testing.T) {
	wrapped := fmt.Errorf("while saving: %w", full.Of("data"))
	if got := failure.From(wrapped).Mode.Code; got != full.Code {
		t.Errorf("a wrapped failure reads as %q, want %q", got, full.Code)
	}
	if got := failure.From(errors.New("boom")).Mode.Code; got != failure.Unexpected.Code {
		t.Errorf("a plain error reads as %q, want %q", got, failure.Unexpected.Code)
	}
}
