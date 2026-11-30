package calls

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingscontract "github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

func TestAnEffectNobodyHandlesIsAnErrorNotASilentSuccess(t *testing.T) {
	svc := NewCatalogue(nil, CatalogueOptions{ThisMachine: catalog.Mac})
	if _, err := svc.handler(catalog.Setting{Name: "x", Effect: catalog.Procedure("nope")}); err == nil || err.Error() != "this station does not know nope: update station" {
		t.Fatalf("an unknown procedure dispatched with %v, want update station", err)
	}
	if _, err := svc.handler(catalog.Setting{Name: "y"}); err == nil {
		t.Fatal("a package with no effect dispatched")
	}
	if _, err := svc.handler(catalog.Setting{Name: "z", Effect: catalog.MacOSDefaults{}}); err == nil || err.Error() != `no handler for setting "z"` {
		t.Fatalf("an effect no Applier writes dispatched with %v, want no handler", err)
	}
}

type keyedStub struct {
	appliedStub
	key catalog.EffectKind
}

func (k keyedStub) Kind() catalog.EffectKind { return k.key }

func TestAProcedureIsDispatchedByItsKeyAlone(t *testing.T) {
	ran := 0
	fresh := catalog.Procedure("a-procedure-no-list-names")
	svc := NewCatalogue(nil, CatalogueOptions{ThisMachine: catalog.Mac, Appliers: []settingscontract.Applier{keyedStub{appliedStub{ran: &ran}, fresh.Kind()}}})

	h, err := svc.handler(catalog.Setting{Name: "x", Effect: fresh})
	if err != nil {
		t.Fatalf("a procedure whose Applier is compiled in was refused: %v", err)
	}
	if _, err := h.install(context.Background(), nil, settings.Write{}); err != nil || ran != 1 {
		t.Fatalf("its Applier ran %d times, %v; want once", ran, err)
	}
	if _, err := svc.handler(catalog.Setting{Name: "y", Effect: catalog.Procedure("another")}); err == nil || err.Error() != "this station does not know another: update station" {
		t.Fatalf("a procedure with no Applier dispatched with %v, want update station", err)
	}
}

type appliedStub struct{ ran *int }

func (appliedStub) Kind() catalog.EffectKind { return catalog.ProcAutologin.Kind() }
func (appliedStub) Observe(context.Context, catalog.Setting) (settings.Observation, error) {
	return settings.Observation{}, nil
}
func (a appliedStub) Apply(context.Context, catalog.Setting, map[string]string, settings.Write) (settings.Change, error) {
	*a.ran++
	return settings.Change{}, nil
}
func (appliedStub) Undo(context.Context, catalog.Setting) (settings.Change, error) {
	return settings.Change{}, nil
}

func TestAnApplyThatWroteAFileItsPackageDoesNotDeclareFailsNamingIt(t *testing.T) {
	ran := 0
	item := catalog.Setting{Name: "login", Kinds: []catalog.MachineKind{catalog.Mac}, Effect: catalog.ProcAutologin, Writes: []catalog.Stored{{Path: "/etc/kcpassword", Level: catalog.LevelSettings}}}
	var asked []string
	watched := func(undeclared ...string) CatalogueOptions {
		return CatalogueOptions{ThisMachine: catalog.Mac, Appliers: []settingscontract.Applier{appliedStub{ran: &ran}}, Watch: func() func([]string) []string {
			return func(declared []string) []string {
				asked = declared
				return undeclared
			}
		}}
	}

	_, err := NewCatalogue([]catalog.Setting{item}, watched("~/.zshrc")).Install(context.Background(), "login", nil, true)

	var undeclared *settings.UndeclaredWriteError
	if !errors.As(err, &undeclared) || undeclared.Package != "login" || len(undeclared.Paths) != 1 || undeclared.Paths[0] != "~/.zshrc" || ran != 1 {
		t.Fatalf("an apply that wrote ~/.zshrc undeclared: err %v, applied %d times; want it named", err, ran)
	}
	if len(asked) != 1 || asked[0] != "/etc/kcpassword" {
		t.Fatalf("the watch was asked %v; want the files the package declares", asked)
	}
	if _, err := NewCatalogue([]catalog.Setting{item}, watched()).Install(context.Background(), "login", nil, true); err != nil {
		t.Fatalf("an apply that wrote only what it declares: %v", err)
	}
}

func TestAnInputWithNoDefaultRefusesTheApplyThatLacksItAndNamesIt(t *testing.T) {
	ran := 0
	item := catalog.Setting{
		Name: "login", Kinds: []catalog.MachineKind{catalog.Mac}, Effect: catalog.ProcAutologin,
		Inputs: []catalog.Input{{Name: "user", Required: true}},
	}
	svc := NewCatalogue([]catalog.Setting{item}, CatalogueOptions{ThisMachine: catalog.Mac, Appliers: []settingscontract.Applier{appliedStub{ran: &ran}}})

	_, err := svc.Install(context.Background(), "login", map[string]string{"password": "p"}, true)

	var said *fail.Said
	if !errors.As(err, &said) || said.Message != "login needs user" || !strings.Contains(said.Hint, "user") || ran != 0 {
		t.Fatalf("an apply without the input: err %v, applied %d times", err, ran)
	}
}
