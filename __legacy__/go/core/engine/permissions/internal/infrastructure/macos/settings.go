package macos

import (
	"context"
	"errors"
	"strings"

	system "spwn.sh/core/engine/system/contract"
)

// invariant: the one command the brick runs on this Mac, through the door: `open` of one pane of System Settings,
// which shows the owner a place and sends macOS no question. Its path is fixed, so no program of the owner's PATH
// stands for it.
type Settings struct {
	Runner system.Runner
}

const open = "/usr/bin/open"

func (s Settings) Open(ctx context.Context, pane string) error {
	if s.Runner == nil {
		return errors.New("the engine was handed no door to this Mac")
	}
	ran, err := s.Runner.Run(ctx, system.Command{Program: open, Args: []string{pane}})
	switch {
	case err != nil:
		return err
	case ran.Exit != 0:
		return errors.New(strings.TrimSpace(ran.Output + " " + ran.Errors))
	}
	return nil
}

// invariant: what the window told, while no window tells the engine anything: every permission it reads is absent,
// so each reads as not read.
type Untold struct{}

func (Untold) Told(context.Context) (map[string]string, error) {
	return nil, nil
}
