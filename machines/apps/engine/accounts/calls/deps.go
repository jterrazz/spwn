package calls

import (
	"context"
	"errors"

	"github.com/jterrazz/studio-station/apps/engine/accounts/contract"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
)

type Deps struct {
	SignIns contract.SignIns
	Kind    machine.Kind
	// value: the Router's one resolution of an address, the one `--on`
	// goes through; nil resolves nothing, and a name is taken as it came.
	Resolve func(ctx context.Context, at machine.Ref) (call.Target, error)
}

func All(d Deps) []call.Handler {
	return []call.Handler{
		call.BindWatch(Programs, d), call.BindWatch(Login, d), call.Bind(Logout, d), call.Bind(Open, d), call.Bind(Answer, d),
	}
}

func (d Deps) machine(ctx context.Context, typed string) (string, error) {
	// invariant: the machine a call's input names is an address, resolved
	// as `--on` resolves one before any sign-in is read or run: a
	// computer stays the name it was typed by, a VM this computer holds is
	// its bare name,
	// and a VM of another computer its full address, `<vm>.<computer>`,
	// which the sign-ins answer as that Mac's and never as this computer's
	// VM of the same name. A bare name no machine bears goes on as typed,
	// for the sign-ins to say so; every other refusal is the resolution's.
	if typed == "" || d.Resolve == nil {
		return typed, nil
	}
	at, err := machine.ParseAddress(typed)
	if err != nil {
		return "", err
	}
	t, err := d.Resolve(ctx, at)
	var refused *fail.Error
	if errors.As(err, &refused) && refused.Code == call.NoSuchVM && at.On == "" {
		return typed, nil
	}
	if err != nil {
		return "", err
	}
	if t.Row() == call.FarVM {
		return t.Ref().Address(), nil
	}
	if t.Row() == call.OwnVM {
		return t.VM(), nil
	}
	return typed, nil
}
