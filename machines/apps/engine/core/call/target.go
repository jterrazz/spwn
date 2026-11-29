package call

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
)

const (
	// value: a VM the computer an address names does not hold, or a name no
	// machine bears: refused by the computer asked, which runs nothing.
	NoSuchVM fail.Code = "remote.no-such-vm"
	// value: a name whose holder could not be asked, All machines unread:
	// never said as a name no machine bears.
	Unchecked fail.Code = "remote.unchecked"
)

func NoVMOf(vm, on string) *fail.Error {
	// value: the refusal of `<vm>.<on>`, naming both halves.
	return fail.New(fail.Refused, NoSuchVM, vm, map[string]string{"on": on})
}

func NoMachine(name string) *fail.Error {
	// value: the refusal of a name no machine bears, a computer's half included.
	return fail.New(fail.Refused, NoSuchVM, name, nil)
}

type Row string

const (
	// value: the Router's row a resolved address takes, as the machine that
	// resolved it reads it: itself, a VM it holds, another computer, a VM of
	// another computer.
	ThisMachine   Row = "this-machine"
	OwnVM         Row = "own-vm"
	OtherComputer Row = "other-computer"
	FarVM         Row = "far-vm"
)

// invariant: a Target is made by Resolver.Resolve and Resolver.Serve alone:
// its fields are closed, so what reaches a machine went through one of the
// two, and a zero Target is no machine.

type Target struct {
	row      Row
	vm       string
	computer string
}

func (t Target) Row() Row { return t.row }

func (t Target) Self() bool { return t.row == ThisMachine }

func (t Target) VM() string {
	// value: the VM's name, empty for a computer.
	return t.vm
}

func (t Target) Computer() string {
	// value: the computer the machine is, or the one that holds it.
	return t.computer
}

func (t Target) Name() string {
	if t.vm != "" {
		return t.vm
	}
	return t.computer
}

func (t Target) Ref() machine.Ref {
	// value: the address a frame carries to the machine's computer: none for
	// a computer, which the connection names, and the VM with its computer
	// for a VM.
	if t.vm == "" {
		return machine.Ref{}
	}
	return machine.Ref{Name: t.vm, On: t.computer}
}

// value: what a machine knows of the machines around it, the facts one
// resolution reads.

type Resolver struct {
	This machine.Ref
	Kind machine.Kind
	// value: another computer of this one's records, by the name they keep
	// it under, a short name answered with the full one.
	Computer func(name string) (full string, known bool)
	// value: whether this computer holds a VM of that name.
	VM func(name string) bool
	// value: the one other computer that holds a VM of a bare name nothing
	// on this one bears; nil knows none.
	Holder func(ctx context.Context, vm string) (computer string, err error)
	// value: whether another computer holds that VM, asked before a full
	// address is taken; nil leaves it to that computer, which refuses a VM
	// it does not hold.
	Holds func(ctx context.Context, computer, vm string) (bool, error)
}

func (f Resolver) self(typed machine.Ref) bool {
	return typed == (machine.Ref{}) || typed == f.This || typed.On == "" && typed.Name == f.This.Name
}

func (f Resolver) computer(name string) (string, bool) {
	if name == f.This.Name && f.Kind == machine.Computer {
		return name, true
	}
	if f.Computer == nil {
		return "", false
	}
	return f.Computer(name)
}

func (f Resolver) named(name string) bool {
	// value: whether that is a computer's own name, never its short one: a
	// VM may bear a short name, and its address is then that VM's.
	full, known := f.computer(name)
	return known && full == name
}

func (f Resolver) vm(name string) bool {
	return f.Kind == machine.Computer && f.VM != nil && f.VM(name)
}

func (f Resolver) itself() Target { return Target{row: ThisMachine, computer: f.This.Name} }

func (f Resolver) Resolve(ctx context.Context, typed machine.Ref) (Target, error) {
	// invariant: the one resolution of an address typed on this machine. A
	// bare name is this machine, its own VM, a computer of its records, else
	// the one other computer's VM of that name: a VM it holds comes before a
	// computer's short name. `<vm>.<computer>` is that VM of that computer
	// and nothing else: a VM half that is a computer's own name is refused,
	// as is a VM this computer does not hold or a computer no record names,
	// and it is never read as the computer, nor as this machine.
	if f.self(typed) {
		return f.itself(), nil
	}
	if typed.On == "" {
		return f.bare(ctx, typed.Name)
	}
	if f.named(typed.Name) {
		return Target{}, NotVMOf(typed.Name, typed.On)
	}
	on, known := f.computer(typed.On)
	switch {
	case !known:
		return Target{}, NoMachine(typed.On)
	case on != f.This.Name:
		return f.far(ctx, typed.Name, on)
	case !f.vm(typed.Name):
		return Target{}, NoVMOf(typed.Name, on)
	}
	return Target{row: OwnVM, vm: typed.Name, computer: on}, nil
}

func (f Resolver) bare(ctx context.Context, name string) (Target, error) {
	if f.vm(name) {
		return Target{row: OwnVM, vm: name, computer: f.This.Name}, nil
	}
	if full, is := f.computer(name); is {
		if full == f.This.Name {
			return f.itself(), nil
		}
		return Target{row: OtherComputer, computer: full}, nil
	}
	if f.Holder == nil {
		return Target{}, NoMachine(name)
	}
	on, err := f.Holder(ctx, name)
	if err != nil {
		return Target{}, err
	}
	if on == "" || on == f.This.Name {
		return Target{}, NoMachine(name)
	}
	return Target{row: FarVM, vm: name, computer: on}, nil
}

func (f Resolver) far(ctx context.Context, vm, on string) (Target, error) {
	if f.Holds != nil {
		held, err := f.Holds(ctx, on, vm)
		if err != nil {
			return Target{}, err
		}
		if !held {
			return Target{}, NoVMOf(vm, on)
		}
	}
	return Target{row: FarVM, vm: vm, computer: on}, nil
}

func (f Resolver) Serve(typed machine.Ref) (Target, error) {
	// invariant: what a machine that received a frame runs it on: itself or
	// a VM it holds, and nothing else. A computer is asked for itself with no
	// address or by its own name; the computer half of a VM's address is its
	// caller's name for it, which may be another than its own, so the VM half
	// alone is judged, and a VM it does not hold is refused, never run on the
	// computer. A frame for another computer of its records is refused:
	// nothing hops to a third machine. A VM holds no machine and is reached
	// through its own computer's engine alone, so every frame it reads is
	// its own.
	if f.Kind != machine.Computer || f.self(typed) {
		return f.itself(), nil
	}
	if typed.On == "" {
		full, computer := f.computer(typed.Name)
		switch {
		case f.vm(typed.Name):
			return Target{row: OwnVM, vm: typed.Name, computer: f.This.Name}, nil
		case computer && full == f.This.Name:
			return f.itself(), nil
		}
		return Target{}, NoVMOf(typed.Name, f.This.Name)
	}
	if f.named(typed.Name) {
		return Target{}, NotVMOf(typed.Name, typed.On)
	}
	if on, other := f.computer(typed.On); other && on != f.This.Name {
		return Target{}, NoVMOf(typed.Address(), f.This.Name)
	}
	if !f.vm(typed.Name) {
		return Target{}, NoVMOf(typed.Name, typed.On)
	}
	return Target{row: OwnVM, vm: typed.Name, computer: f.This.Name}, nil
}
