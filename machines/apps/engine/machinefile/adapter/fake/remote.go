package fake

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

type Remote struct{ w *world.World }

var _ contract.Remote = Remote{}

func RemoteOf(w *world.World) Remote {
	// value: the world's repositories as a machine reaches them by url: one
	// the world holds with a commit at its head answers; a scripted
	// `Remote.SignIn` is a repository that wants a sign-in the machine does
	// not hold, and a scripted `Remote.Reach` a url that does not answer.
	return Remote{w: w}
}

func (r Remote) Reach(_ context.Context, src contract.SharedSource) error {
	r.w.Lock()
	defer r.w.Unlock()
	switch repo := r.w.Sources[src.URL]; {
	case r.w.Fails("Remote.SignIn"):
		return &contract.SignInError{Source: src.Name, URL: src.URL}
	case r.w.Fails("Remote.Reach"):
		return &contract.UnavailableError{Source: src.Name, Cause: errUnreachable}
	case repo == nil || repo.Commits[repo.Head] == nil:
		return &contract.UnavailableError{Source: src.Name, Cause: errNoRepository}
	}
	return nil
}
