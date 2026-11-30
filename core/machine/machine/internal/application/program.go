package application

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strconv"
	"strings"
	"time"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: the guest's own program of this build: its bytes and the version it answers.
type Program struct {
	Bytes   []byte
	Version string
}

// value: how long the program in its place is given to answer its hello, and how long each other step is given.
const (
	hello = 20 * time.Second
	step  = time.Minute
)

// value: the program of this build kept in the machines this Mac's engine made, reached through the host key pinned
// for each; made reads the engine's own record that it made a machine.
type Keeper struct {
	Machines Machines
	Made     func(ctx context.Context, name string) (bool, error)
	Guests   gateway.Guests
	Program  Program
	// value: how long the hello is waited for; zero is twenty seconds.
	Hello time.Duration
}

// invariant: the program is written only into a running machine this Mac's engine made, by its record on this Mac,
// and only over a dial its pinned host key answered; a machine that answers this build's version is left as it is.
// The program is written beside its place, summed there and held to this build's sum before it replaces anything: a
// copy that differs is taken away. It then takes the program's place in one rename, the program before kept beside it
// as the copy before only when that program answered a version, and must answer this build's version in its place, or
// the copy before is put back, even when the caller gave up. The copy before is kept once the new program answered, as
// the one way back.
func (k Keeper) Keep(ctx context.Context, name string) (contract.Program, error) {
	machine, err := k.Machines.find(ctx, name)
	if err != nil {
		return contract.Program{}, err
	}
	if k.Made == nil {
		return contract.Program{}, contract.NotMade.Of(machine.Name)
	}
	made, err := k.Made(ctx, machine.Name)
	switch {
	case err != nil:
		return contract.Program{}, contract.HostFailed.Because(machine.Name, err)
	case !made:
		return contract.Program{}, contract.NotMade.Of(machine.Name)
	}
	if err := domain.Runs(machine); err != nil {
		return contract.Program{}, err
	}
	fingerprint, err := k.Guests.Pinned(ctx, machine.Name)
	switch {
	case err != nil:
		return contract.Program{}, contract.HostFailed.Because(machine.Name, err)
	case fingerprint == "":
		return contract.Program{}, contract.Unpinned.Of(machine.Name)
	}
	shell, err := k.Guests.Dial(ctx, machine.Name, fingerprint)
	if err != nil {
		return contract.Program{}, contract.Unreached.Because(machine.Name, err)
	}
	defer func() { _ = shell.Close() }()
	kept := contract.Program{Machine: machine.Name, Version: k.Program.Version}
	said, err := k.hello(ctx, shell)
	if err == nil && said == "" {
		return kept, nil
	}
	if err := k.write(ctx, shell, machine, err == nil); err != nil {
		return contract.Program{}, err
	}
	kept.Written = true
	return kept, nil
}

func (k Keeper) write(ctx context.Context, shell gateway.Shell, machine domain.Machine, answered bool) error {
	name := machine.Name
	if _, err := run(ctx, shell, domain.Write(), k.Program.Bytes); err != nil {
		k.discard(ctx, shell)
		return contract.Unreached.Because(name, err)
	}
	summed, err := run(ctx, shell, domain.Sum(machine.System), nil)
	want := sha256.Sum256(k.Program.Bytes)
	if err != nil || domain.Summed(summed.Output) != hex.EncodeToString(want[:]) {
		k.discard(ctx, shell)
		if err != nil {
			return contract.Unverified.Because(name, err)
		}
		return contract.Unverified.Of(name)
	}
	swap := domain.Replace()
	if answered {
		swap = domain.Swap()
	}
	if _, err := run(ctx, shell, swap, nil); err != nil {
		k.discard(ctx, shell)
		return contract.Unreached.Because(name, err)
	}
	said, err := k.hello(ctx, shell)
	if err == nil && said == "" {
		return nil
	}
	if err != nil {
		said = err.Error()
	}
	if _, err := run(context.WithoutCancel(ctx), shell, domain.Back(), nil); err != nil {
		return contract.RollbackFailed.Because(name+": "+domain.Before, err)
	}
	return contract.RolledBack.Of(name + ": " + said)
}

// value: what the program in its place says of its version: nothing when it answers this build's, else what it said;
// an error when it answered no version at all, by its status, its words never reached, or its silence.
func (k Keeper) hello(ctx context.Context, shell gateway.Shell) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, cmp.Or(k.Hello, hello))
	defer cancel()
	said, err := shell.Run(ctx, domain.Hello(), nil)
	switch {
	case err != nil:
		return "", err
	case said.Exit != 0:
		return "", errors.New("the program in its place exited " + strconv.Itoa(said.Exit))
	case !domain.Answers(said.Output, k.Program.Version):
		return "the program in its place says it is " + strings.TrimSpace(said.Output), nil
	}
	return "", nil
}

func (Keeper) discard(ctx context.Context, shell gateway.Shell) {
	_, _ = run(context.WithoutCancel(ctx), shell, domain.Discard(), nil)
}

// value: a step run in the machine within its time: one that exited other than zero is an error, with what it said.
func run(ctx context.Context, shell gateway.Shell, words []string, input []byte) (gateway.Said, error) {
	ctx, cancel := context.WithTimeout(ctx, step)
	defer cancel()
	said, err := shell.Run(ctx, words, input)
	switch {
	case err != nil:
		return said, err
	case said.Exit != 0:
		return said, exited{words[0], said}
	}
	return said, nil
}

// value: a step that ran in the machine and exited other than zero, with what it said on its errors.
type exited struct {
	program string
	said    gateway.Said
}

func (e exited) Error() string {
	return e.program + " exited " + strconv.Itoa(e.said.Exit) + ": " + strings.TrimSpace(e.said.Errors)
}
