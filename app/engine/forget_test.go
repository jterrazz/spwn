package engine

import (
	"context"
	"errors"
	"testing"
)

// invariant: the engine gives back, once and before anything else, the rights of an administrator a killed child of
// a plan may have left; one it could not give back refuses it before it holds anything.
func TestTheEngineGivesBackTheRightsOnceWhenItStarts(t *testing.T) {
	forgot := 0
	p := Process{Forget: func(context.Context) error { forgot++; return nil }}
	if err := p.Run(context.Background()); err == nil || forgot != 1 {
		t.Errorf("forgot %d times before %v", forgot, err)
	}
	kept := errors.New("kept")
	p.Forget = func(context.Context) error { return kept }
	if err := p.Run(context.Background()); !errors.Is(err, kept) {
		t.Errorf("a right that could not be given back: %v", err)
	}
}
