package gatewaytest

import (
	"context"
	"errors"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"spwn.sh/primitives/board/internal/application/gateway"
)

// invariant: the one suite every adapter of gateway.Messages passes, the fake
// included: it is what licenses the fake to stand for the real one. A new
// world gives an adapter and a project folder that exists in it.
func Messages(t *testing.T, world func(t *testing.T) (messages gateway.Messages, project string)) {
	ctx := context.Background()
	t.Run("a channel nothing was posted to is not found", func(t *testing.T) {
		messages, project := world(t)
		texts, found, err := messages.Texts(ctx, project, "general")
		if err != nil || found || len(texts) != 0 {
			t.Errorf("got %q, found %v, %v", texts, found, err)
		}
	})
	t.Run("messages read back in the order they were posted, byte for byte", func(t *testing.T) {
		messages, project := world(t)
		posted := []string{"first", "two\nlines and a \"quote\"", "héllo → 3"}
		for _, text := range posted {
			if err := messages.Append(ctx, project, "general", text); err != nil {
				t.Fatal(err)
			}
		}
		texts, found, err := messages.Texts(ctx, project, "general")
		if err != nil || !found || !slices.Equal(texts, posted) {
			t.Errorf("got %q, found %v, %v", texts, found, err)
		}
	})
	t.Run("two channels never mix", func(t *testing.T) {
		messages, project := world(t)
		if err := errors.Join(messages.Append(ctx, project, "general", "here"), messages.Append(ctx, project, "release-notes", "there")); err != nil {
			t.Fatal(err)
		}
		texts, _, err := messages.Texts(ctx, project, "release-notes")
		if err != nil || !slices.Equal(texts, []string{"there"}) {
			t.Errorf("got %q, %v", texts, err)
		}
	})
	t.Run("a wait for a change returns once a message is posted, and with the context's end once it ends", func(t *testing.T) {
		messages, project := world(t)
		waited := make(chan error, 1)
		go func() { waited <- messages.Changed(ctx, project, "general") }()
		posting := time.NewTicker(10 * time.Millisecond)
		defer posting.Stop()
		late := time.After(5 * time.Second)
		for answered := false; !answered; {
			select {
			case err := <-waited:
				answered = true
				if err != nil {
					t.Errorf("a wait while messages are posted: got %v", err)
				}
			case <-posting.C:
				if err := messages.Append(ctx, project, "general", "here"); err != nil {
					t.Fatal(err)
				}
			case <-late:
				t.Fatal("a wait while messages are posted never returned")
			}
		}
		ended, end := context.WithCancel(ctx)
		end()
		if err := messages.Changed(ended, project, "general"); !errors.Is(err, context.Canceled) {
			t.Errorf("a wait in an ended context: got %v", err)
		}
	})
	t.Run("a project folder that does not exist is said, and nothing is created", func(t *testing.T) {
		messages, project := world(t)
		absent := filepath.Join(project, "absent")
		if err := messages.Append(ctx, absent, "general", "lost"); !errors.Is(err, gateway.ErrNoProject) {
			t.Errorf("append: got %v", err)
		}
		if _, _, err := messages.Texts(ctx, absent, "general"); !errors.Is(err, gateway.ErrNoProject) {
			t.Errorf("texts: got %v", err)
		}
	})
}
