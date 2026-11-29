package calls

import (
	"context"
	"errors"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/confirm"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
)

const (
	// value: a shared source that cannot be registered as it is given: its
	// name, its url or its folder.
	SourceInvalid fail.Code = "machinefile.source-invalid"
	// value: this machine already reads another shared source.
	SourceHeld fail.Code = "machinefile.source-held"
	// value: the repository at the url given did not answer, or is none.
	SourceUnreachable fail.Code = "machinefile.source-unreachable"
	// value: the repository asks a sign-in git does not hold here.
	SourceSignIn fail.Code = "machinefile.source-sign-in"
	// value: no shared source of that name is read here.
	SourceUnknown fail.Code = "machinefile.source-unknown"
)

type AddIn struct {
	// value: the source's name, as a plan names it (`studio`), its git url,
	// and the folder of the repository its layout is under, empty for its
	// root.
	Name, URL, Folder string
}

// value: the shared source this machine now reads, and whether it read
// that very source already, so nothing was written.

type SourceAdded struct {
	Source  contract.SharedSource
	Already bool
}

var Add = call.Call[Deps, AddIn, SourceAdded]{
	Name: "machinefile.add", Where: call.InProcess, Applies: machine.Anywhere,
	Errors: []fail.Code{SourceInvalid, SourceHeld, SourceUnreachable, SourceSignIn},
	Run: func(ctx context.Context, d Deps, in AddIn, _ call.Progress) (SourceAdded, error) {
		// invariant: a machine reads one shared source. It is registered only
		// once it is judged readable, in this order: its words (Check), the
		// source already read here (the same one changes nothing, another one
		// is refused, never replaced), then its repository asked at its url.
		// The preference is written last, whole, so a refusal leaves
		// preferences.json as it was. No secret is asked, kept or said.
		src := contract.SharedSource{Name: in.Name, URL: in.URL, Path: in.Folder}
		if err := src.Check(); err != nil {
			return SourceAdded{}, fail.New(fail.Refused, SourceInvalid, in.Name, map[string]string{"problem": err.Error()})
		}
		held, ok, err := d.Prefs.Get()
		switch {
		case err != nil:
			return SourceAdded{}, err
		case ok && held == src:
			return SourceAdded{Source: src, Already: true}, nil
		case ok:
			return SourceAdded{}, fail.New(fail.Refused, SourceHeld, held.Name, map[string]string{"asked": src.Name})
		}
		var asks *contract.SignInError
		var gone *contract.UnavailableError
		switch err := d.Remote.Reach(ctx, src); {
		case errors.As(err, &asks):
			return SourceAdded{}, fail.New(fail.Failed, SourceSignIn, src.Name, map[string]string{"url": src.URL})
		case errors.As(err, &gone):
			return SourceAdded{}, fail.New(fail.Failed, SourceUnreachable, src.Name, map[string]string{"url": src.URL, "cause": gone.Cause.Error()})
		case err != nil:
			return SourceAdded{}, err
		}
		// invariant: the repository may take a minute to answer, and another
		// add may land meanwhile: a source it wrote is never written over.
		var other *contract.HeldError
		switch err := d.Prefs.Follow(src); {
		case errors.As(err, &other):
			return SourceAdded{}, fail.New(fail.Refused, SourceHeld, other.Held.Name, map[string]string{"asked": src.Name})
		case err != nil:
			return SourceAdded{}, err
		}
		return SourceAdded{Source: src}, nil
	},
}

type ForgetIn struct {
	Name    string
	Confirm string
}

// value: the shared source this machine read, and reads no more.

type SourceForgotten struct {
	Source contract.SharedSource
}

var Forget = call.Call[Deps, ForgetIn, SourceForgotten]{
	Name: "machinefile.forget", Where: call.InProcess, Applies: machine.Anywhere, Confirm: confirm.ForgetSource,
	Errors: []fail.Code{SourceUnknown, confirm.YesNeeded},
	Run: func(_ context.Context, d Deps, in ForgetIn, _ call.Progress) (SourceForgotten, error) {
		// invariant: forgetting takes the source out of preferences.json and
		// nothing else: the Machinefile this machine is bound to stays bound,
		// and the source's clone stays in the cache, the owner's to delete.
		// A name that is not the source read here is refused before the
		// question.
		held, ok, err := d.Prefs.Get()
		switch {
		case err != nil:
			return SourceForgotten{}, err
		case !ok || held.Name != in.Name:
			return SourceForgotten{}, fail.New(fail.NotFound, SourceUnknown, in.Name, map[string]string{"held": held.Name})
		}
		if err := confirm.Require(confirm.Of(confirm.ForgetSource, d.Kind), in.Name, in.Confirm); err != nil {
			return SourceForgotten{}, err
		}
		if err := d.Prefs.Forget(); err != nil {
			return SourceForgotten{}, err
		}
		return SourceForgotten{Source: held}, nil
	},
}
