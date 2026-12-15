package domain_test

import (
	"strings"
	"testing"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/domain"
)

func TestAChannelNameIsLowercaseLettersDigitsAndDashes(t *testing.T) {
	names := map[string]bool{
		"general":               true,
		"release-notes":         true,
		"2026":                  true,
		strings.Repeat("a", 63): true,
		"":                      false,
		"-first":                false,
		"General":               false,
		"a b":                   false,
		"../escape":             false,
		"dot.ted":               false,
		"é":                     false,
		strings.Repeat("a", 64): false,
	}
	for name, valid := range names {
		_, err := domain.NamedChannel(name)
		if valid != (err == nil) {
			t.Errorf("%q: valid is %v, got %v", name, valid, err)
		}
		if err != nil && failure.From(err).Mode.Code != contract.BadChannel.Code {
			t.Errorf("%q is refused as %v", name, err)
		}
	}
}

func TestATextIsTrimmedAndNeverEmpty(t *testing.T) {
	if text, err := domain.Text("  green \n"); err != nil || text != "green" {
		t.Errorf("got %q, %v", text, err)
	}
	if _, err := domain.Text(" \t\n"); failure.From(err).Mode.Code != contract.EmptyText.Code {
		t.Errorf("a blank text is refused as %v", err)
	}
}

func TestMessagesAreNumberedFromOne(t *testing.T) {
	got := domain.Numbered([]string{"a", "b"})
	if len(got) != 2 || got[0] != (contract.Message{Number: 1, Text: "a"}) || got[1] != (contract.Message{Number: 2, Text: "b"}) {
		t.Errorf("got %+v", got)
	}
}
