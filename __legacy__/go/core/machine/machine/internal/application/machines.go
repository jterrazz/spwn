package application

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
)

type Machines struct {
	Host gateway.Host
	// invariant: the pages are handed in when the program is composed, and answered as they came: no page is known
	// here by name.
	Pages []contract.Page
	// value: the folders of a home no machine shares, nor one above them.
	Unshared []string
	// value: the guest's own program brought to this build's in a machine that just started, by the name and system
	// of the machine; none on a host whose machines Spwn did not make.
	Keep func(ctx context.Context, name, system string) error
	// value: how the owner's ssh reaches a machine; none on a host whose machines Spwn did not make.
	Reaching *Reaching
}

func (m Machines) Read(ctx context.Context, in contract.NameInput) (contract.Detail, error) {
	machine, err := m.find(ctx, in.Name)
	if err != nil {
		return contract.Detail{}, err
	}
	return contract.Detail{Name: machine.Name, State: string(machine.State), Pages: append([]contract.Page{}, m.Pages...)}, nil
}

func (m Machines) Find(ctx context.Context, name string) error {
	_, err := m.find(ctx, name)
	return err
}

func (m Machines) Run(ctx context.Context, name string, command []string) (contract.Ran, error) {
	machine, err := m.find(ctx, name)
	if err != nil {
		return contract.Ran{}, err
	}
	if err := domain.Runs(machine); err != nil {
		return contract.Ran{}, err
	}
	output, exit, err := m.Host.Run(ctx, machine.Name, command)
	if err != nil {
		return contract.Ran{}, contract.HostFailed.Because(machine.Name, err)
	}
	return contract.Ran{Output: output, Exit: exit}, nil
}

func (m Machines) List(ctx context.Context, _ contract.FleetInput) (contract.Fleet, error) {
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return contract.Fleet{}, contract.HostFailed.Because("", err)
	}
	document := contract.Fleet{Machines: make([]contract.Machine, len(fleet))}
	for i, machine := range fleet {
		document.Machines[i] = shown(machine)
		document.Refused = document.Refused || machine.Refused != ""
	}
	return document, nil
}

func shown(machine domain.Machine) contract.Machine {
	return contract.Machine{Name: machine.Name, State: string(machine.State), Disk: machine.Disk, Ephemeral: machine.Ephemeral, Refused: machine.Refused}
}

// invariant: a size is read before anything is asked of the host, so a size that does not read changes nothing.
func sized(cpus, memory, disk string) (domain.Size, error) {
	var size domain.Size
	if cpus != "" {
		n, err := strconv.Atoi(cpus)
		if err != nil || n < 1 {
			return domain.Size{}, contract.BadSize.Of(cpus)
		}
		size.CPUs = n
	}
	megabytes, err := domain.Megabytes(memory)
	if err != nil {
		return domain.Size{}, err
	}
	gigabytes, err := domain.Gigabytes(disk)
	if err != nil {
		return domain.Size{}, err
	}
	size.Memory, size.Disk = megabytes, gigabytes
	return size, nil
}

// invariant: a machine is resized and renamed only stopped, and its disk only grows. Everything asked is read before
// the host is asked anything, so a size or a name that does not read changes nothing; a size is given before the
// name, so a rename refused leaves the machine resized under its own name, and says so by its refusal.
func (m Machines) Edit(ctx context.Context, in contract.EditInput) (contract.Machine, error) {
	machine, err := m.find(ctx, in.Machine)
	if err != nil {
		return contract.Machine{}, err
	}
	size, err := sized(in.CPUs, in.Memory, in.Disk)
	if err != nil {
		return contract.Machine{}, err
	}
	name := machine.Name
	if in.Name != "" {
		if name, err = domain.Named(in.Name); err != nil {
			return contract.Machine{}, err
		}
		if name == extension.ThisMac {
			return contract.Machine{}, contract.BadName.Of(name)
		}
	}
	if machine.State == domain.Running {
		return contract.Machine{}, contract.Running.Of(machine.Name)
	}
	if size.Disk, err = domain.Disk(machine.Name, machine.System, machine.Disk, size.Disk); err != nil {
		return contract.Machine{}, err
	}
	if size != (domain.Size{}) || in.Name == "" {
		if err := m.Host.Resize(ctx, machine.Name, size); err != nil {
			return contract.Machine{}, hosted(machine.Name, err)
		}
		machine.Disk = cmp.Or(size.Disk, machine.Disk)
	}
	if name != machine.Name {
		if err := m.Host.Rename(ctx, machine.Name, name); err != nil {
			return contract.Machine{}, hosted(machine.Name, err)
		}
		machine.Name = name
	}
	return shown(machine), nil
}

// invariant: a restart is a stop by the machine's own shutdown, then a start, with the start's rule of room; a machine
// that does not run is only started.
func (m Machines) Restart(ctx context.Context, in contract.MachineInput) (contract.Machine, error) {
	machine, err := m.find(ctx, in.Machine)
	if err != nil {
		return contract.Machine{}, err
	}
	if _, err := m.Stop(ctx, machine.Name); err != nil {
		return contract.Machine{}, err
	}
	return m.Start(ctx, contract.NameInput{Name: machine.Name})
}

// invariant: a cleanup deletes throwaways alone, the stopped ones, and names the ones that run, which stay; a machine
// named that is kept refuses the whole cleanup before anything is deleted.
func (m Machines) Cleanup(ctx context.Context, in contract.CleanupInput) (contract.Cleaned, error) {
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return contract.Cleaned{}, contract.HostFailed.Because("", err)
	}
	var named []string
	if in.Machine != "" {
		named = []string{in.Machine}
	}
	cleanup, err := domain.Clean(fleet, named)
	if err != nil {
		return contract.Cleaned{}, err
	}
	done := contract.Cleaned{Deleted: []string{}, Running: cleanup.Running}
	for _, name := range cleanup.Deleted {
		if err := m.Host.Delete(ctx, name); err != nil {
			return done, hosted(name, err)
		}
		done.Deleted = append(done.Deleted, name)
	}
	return done, nil
}

func (m Machines) Start(ctx context.Context, in contract.NameInput) (contract.Machine, error) {
	name, err := domain.Named(in.Name)
	if err != nil {
		return contract.Machine{}, err
	}
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return contract.Machine{}, hosted(name, err)
	}
	machine, err := domain.Find(fleet, name)
	if err != nil {
		return contract.Machine{}, err
	}
	started, err := domain.Start(machine)
	if err != nil {
		return contract.Machine{}, err
	}
	if err := domain.Room(fleet, machine); err != nil {
		return contract.Machine{}, err
	}
	if err := m.Host.Start(ctx, started.Name); err != nil {
		return contract.Machine{}, hosted(started.Name, err)
	}
	if m.Keep != nil {
		if err := m.Keep(ctx, started.Name, started.System); err != nil {
			return contract.Machine{}, m.unkept(ctx, started.Name, err)
		}
	}
	return contract.Machine{Name: started.Name, State: string(started.State)}, nil
}

// invariant: a machine whose start could not keep its program is stopped, never left running half kept, and its
// failure says so after the machine's name, beside why.
func (m Machines) unkept(ctx context.Context, name string, why error) error {
	if err := m.Host.Stop(context.WithoutCancel(ctx), name); err != nil {
		return errors.Join(why, hosted(name, err))
	}
	var known *failure.Error
	if errors.As(why, &known) {
		return known.Mode.Because(known.Subject+", so it was stopped", known.Cause)
	}
	return contract.HostFailed.Because(name+", so it was stopped", why)
}

// invariant: a machine that runs is stopped, its disk kept; one that does not run is left as it is, and says so.
func (m Machines) Stop(ctx context.Context, name string) (bool, error) {
	machine, err := m.find(ctx, name)
	if err != nil {
		return false, err
	}
	if machine.State != domain.Running {
		return false, nil
	}
	if err := m.Host.Stop(ctx, machine.Name); err != nil {
		return false, hosted(machine.Name, err)
	}
	return true, nil
}

// value: the call `machines.stop`: the machine stopped, or left as it is when it does not run.
func (m Machines) Halt(ctx context.Context, in contract.MachineInput) (contract.Machine, error) {
	machine, err := m.find(ctx, in.Machine)
	if err != nil {
		return contract.Machine{}, err
	}
	if _, err := m.Stop(ctx, machine.Name); err != nil {
		return contract.Machine{}, err
	}
	return contract.Machine{Name: machine.Name, State: string(domain.Stopped)}, nil
}

func (m Machines) Create(ctx context.Context, in contract.CreateInput) (contract.Machine, error) {
	name, err := domain.Named(in.Name)
	if err != nil {
		return contract.Machine{}, err
	}
	if name == extension.ThisMac {
		return contract.Machine{}, contract.BadName.Of(name)
	}
	size, err := sized(in.CPUs, in.Memory, in.Disk)
	if err != nil {
		return contract.Machine{}, err
	}
	mounts, err := domain.Mounts(in.Mount, m.Unshared)
	if err != nil {
		return contract.Machine{}, err
	}
	if err := m.Host.Create(ctx, domain.Order{Name: name, Image: in.Image, Size: size, Ephemeral: in.Ephemeral == "true", Mounts: mounts}); err != nil {
		return contract.Machine{}, hosted(name, err)
	}
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return contract.Machine{}, contract.HostFailed.Because(name, err)
	}
	made, err := domain.Find(fleet, name)
	if err != nil {
		return contract.Machine{}, contract.HostFailed.Because(name, err)
	}
	return shown(made), nil
}

// invariant: a console is read and never acted on, and each line crosses screened: a secret of a shape the program
// knows reads as its marker, whatever the guest or what ran it wrote.
func (m Machines) Logs(ctx context.Context, in contract.LogsInput) (contract.Console, error) {
	lines, err := domain.Lines(in.Lines)
	if err != nil {
		return contract.Console{}, err
	}
	machine, err := m.find(ctx, in.Machine)
	if err != nil {
		return contract.Console{}, err
	}
	written, err := m.Host.Console(ctx, machine.Name, lines)
	if err != nil {
		return contract.Console{}, hosted(machine.Name, err)
	}
	console := contract.Console{Name: machine.Name, Lines: make([]string, len(written))}
	for i, line := range written {
		console.Lines[i] = secret.Kept(line)
	}
	return console, nil
}

func (m Machines) Delete(ctx context.Context, in contract.NameInput) (contract.Deleted, error) {
	machine, err := m.find(ctx, in.Name)
	if err != nil {
		return contract.Deleted{}, err
	}
	if err := m.Host.Delete(ctx, machine.Name); err != nil {
		return contract.Deleted{}, hosted(machine.Name, err)
	}
	if m.Reaching != nil {
		_ = m.Reaching.Spell(ctx)
	}
	return contract.Deleted{Name: machine.Name}, nil
}

// value: the refusals a host says in the words of this brick, which are answered as they are.
var said = []failure.Mode{contract.Released, contract.Taken, contract.NoImage, contract.NoMachine, contract.Running, contract.SmallDisk, contract.BadMount, contract.Unlocked, contract.Unpinned, contract.Unreached}

// invariant: a host that refuses to act on a machine another program runs, or refuses in the words of this brick,
// says so in its own words; any other failure of the host is the host's.
func hosted(name string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && slices.ContainsFunc(said, func(mode failure.Mode) bool { return mode.Code == known.Mode.Code }) {
		return known
	}
	return contract.HostFailed.Because(name, err)
}

// invariant: a watch answers the fleet at once, then the whole fleet again at each change, and stops at the first
// failure.
func (m Machines) Watch(ctx context.Context, in contract.FleetInput, each func(contract.Fleet)) error {
	var failed error
	answer := func() {
		if failed != nil {
			return
		}
		fleet, err := m.List(ctx, in)
		if failed = err; err == nil {
			each(fleet)
		}
	}
	answer()
	if failed != nil {
		return failed
	}
	if err := m.Host.Watch(ctx, answer); err != nil {
		return contract.HostFailed.Because("", err)
	}
	return failed
}

func (m Machines) find(ctx context.Context, raw string) (domain.Machine, error) {
	name, err := domain.Named(raw)
	if err != nil {
		return domain.Machine{}, err
	}
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return domain.Machine{}, contract.HostFailed.Because(name, err)
	}
	return domain.Find(fleet, name)
}
