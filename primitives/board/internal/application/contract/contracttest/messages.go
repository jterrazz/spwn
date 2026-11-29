package contracttest

import (
	"errors"
	"path/filepath"
	"slices"
	"testing"

	"spwn.sh/primitives/board/internal/application/contract"
)

// invariant: the one suite every adapter of contract.Messages passes, the fake
// included: it is what licenses the fake to stand for the real one. A new
// world gives an adapter and a project folder that exists in it.
func Messages(t *testing.T, world func(t *testing.T) (messages contract.Messages, project string)) {
	t.Run("a channel nothing was posted to is not found", func(t *testing.T) {
		messages, project := world(t)
		texts, found, err := messages.Texts(project, "general")
		if err != nil || found || len(texts) != 0 {
			t.Errorf("got %q, found %v, %v", texts, found, err)
		}
	})
	t.Run("messages read back in the order they were posted, byte for byte", func(t *testing.T) {
		messages, project := world(t)
		posted := []string{"first", "two\nlines and a \"quote\"", "héllo → 3"}
		for _, text := range posted {
			if err := messages.Append(project, "general", text); err != nil {
				t.Fatal(err)
			}
		}
		texts, found, err := messages.Texts(project, "general")
		if err != nil || !found || !slices.Equal(texts, posted) {
			t.Errorf("got %q, found %v, %v", texts, found, err)
		}
	})
	t.Run("two channels never mix", func(t *testing.T) {
		messages, project := world(t)
		if err := errors.Join(messages.Append(project, "general", "here"), messages.Append(project, "release-notes", "there")); err != nil {
			t.Fatal(err)
		}
		texts, _, err := messages.Texts(project, "release-notes")
		if err != nil || !slices.Equal(texts, []string{"there"}) {
			t.Errorf("got %q, %v", texts, err)
		}
	})
	t.Run("a project folder that does not exist is said, and nothing is created", func(t *testing.T) {
		messages, project := world(t)
		absent := filepath.Join(project, "absent")
		if err := messages.Append(absent, "general", "lost"); !errors.Is(err, contract.ErrNoProject) {
			t.Errorf("append: got %v", err)
		}
		if _, _, err := messages.Texts(absent, "general"); !errors.Is(err, contract.ErrNoProject) {
			t.Errorf("texts: got %v", err)
		}
	})
}
