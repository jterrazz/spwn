package contracttest

import (
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
)

// value: how the repository at RemoteURL stands when it is asked.

type RemoteState string

const (
	RemoteAnswers RemoteState = "answers"
	RemoteGone    RemoteState = "gone"
	RemoteSignIn  RemoteState = "sign-in"

	RemoteURL = "https://example.com/studio.git"
)

func Remote(t *testing.T, subject func(t *testing.T, state RemoteState) contract.Remote) {
	src := contract.SharedSource{Name: "studio", URL: RemoteURL}
	t.Run("a repository that answers is reached", func(t *testing.T) {
		if err := subject(t, RemoteAnswers).Reach(t.Context(), src); err != nil {
			t.Errorf("reach: %v; want it reached", err)
		}
	})
	t.Run("a url with no repository cannot be read, said with the source's name", func(t *testing.T) {
		var gone *contract.UnavailableError
		if err := subject(t, RemoteGone).Reach(t.Context(), src); !errors.As(err, &gone) || gone.Source != "studio" || gone.Cause == nil {
			t.Errorf("reach: %v; want an UnavailableError of studio with its cause", err)
		}
	})
	t.Run("a repository that wants a sign-in this machine does not hold says so", func(t *testing.T) {
		var asks *contract.SignInError
		if err := subject(t, RemoteSignIn).Reach(t.Context(), src); !errors.As(err, &asks) || asks.Source != "studio" || asks.URL != RemoteURL {
			t.Errorf("reach: %v; want a SignInError of studio and its url", err)
		}
	})
}
