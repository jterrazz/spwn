package machines

import (
	"errors"
	"strconv"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

type EngineDownError struct {
	Mac       string
	Installed bool
}

func (e *EngineDownError) Error() string {
	if e.Installed {
		return "the engine is stopped on " + e.Mac
	}
	return "the engine is not installed on " + e.Mac
}

type BadNetworkError struct {
	Value  string
	Bridge bool
}

func (e *BadNetworkError) Error() string {
	if e.Bridge {
		return "--network bridged is for macOS images: a linux workspace stays behind its Mac"
	}
	return "unknown network \"" + e.Value + "\": nat or bridged"
}

type KindRuleError struct {
	// value: a create a VM's kind refuses: Why says the rule, Fix the way out.
	Why, Fix string
}

func (e *KindRuleError) Error() string { return e.Why }

type BadCheckError struct{ Value string }

func (e *BadCheckError) Error() string {
	return "--check \"" + e.Value + "\" is neither a URL nor host:port"
}

type BadCreatorError struct{ Session string }

func (e *BadCreatorError) Error() string {
	return "STATION_SESSION \"" + e.Session + "\" is not a session's name"
}

type BadPurposeError struct {
	Purpose string
	Secret  bool
}

func (e *BadPurposeError) Error() string {
	if e.Secret {
		return "a purpose says what a machine is for, and holds no secret"
	}
	return "a purpose is one line of at most " + strconv.Itoa(PurposeMax) + " characters"
}

type BadLifetimeError struct{ Value string }

func (e *BadLifetimeError) Error() string {
	return "unknown lifetime \"" + e.Value + "\": ephemeral or persistent"
}

// invariant: Extends, the image station only fetches for the system of a
// Machinefile that names another disk: station builds no image of that
// system, and clones no disk but the one whose digest it pinned.

type UnknownImageError struct{ Image, Extends string }

func (e *UnknownImageError) Error() string {
	if e.Extends != "" {
		return e.Image + " starts from an image Machines does not fetch: its vm.image.from is not " + e.Extends + "'s"
	}
	return "unknown image \"" + e.Image + "\""
}

type NoImageError struct {
	Image, Mac string
	// value: station only fetches the image: it has no recipe to build it from.
	Fetched bool
}

func (e *NoImageError) Error() string { return "image " + e.Image + " is not built on " + e.Mac }

// invariant: a Machinefile is matched to a fetched image by that image's
// pinned upstream, so the version of it a Mac holds is cloned for the file
// only when its record says it was fetched from that same upstream.

type OtherDiskError struct{ Image, Mac, Version string }

func (e *OtherDiskError) Error() string {
	return "image " + e.Image + " on " + e.Mac + " was fetched from another disk than the one Machines pins"
}

type NoEngineError struct {
	Hypervisor string
	Package    string
	Cause      error
}

func (e *NoEngineError) Error() string {
	if e.Package == "" {
		return e.Hypervisor + " does not answer"
	}
	return e.Hypervisor + " is not installed or does not answer"
}

func (e *NoEngineError) Unwrap() error { return e.Cause }

type TooLittleMemoryError struct{ AskedBytes int64 }

func (e *TooLittleMemoryError) Error() string {
	return "a VM takes at least " + strconv.Itoa(MinMemoryBytes>>30) + " GB of memory"
}

// invariant: FloorBytes, the disk the Machinefile of an image Machines only
// fetches gives it: a clone's disk only grows, so a workspace of it takes at
// least that disk.

type TooLittleDiskError struct {
	Image                  string
	AskedBytes, FloorBytes int64
}

func (e *TooLittleDiskError) Error() string {
	return "a workspace of " + e.Image + " takes at least the " + strconv.FormatInt(e.FloorBytes/1e9, 10) + " GB of disk its Machinefile gives it: a fetched disk only grows"
}

type TooBigError struct {
	Mac             string
	AskedGB, LeftGB int
}

func (e *TooBigError) Error() string {
	return "not enough memory on " + e.Mac + ": " + strconv.Itoa(e.AskedGB) + " GB asked, " + strconv.Itoa(e.LeftGB) + " GB left for VMs"
}

type CreateFailedError struct {
	Name, Step string
	Cause      error
}

func (e *CreateFailedError) Error() string {
	text := "creating " + e.Name + " failed at " + e.Step + ", and was rolled back"
	if e.Cause != nil {
		text += ": " + strings.TrimSpace(e.Cause.Error())
	}
	return text
}

func (e *CreateFailedError) Unwrap() error { return e.Cause }

type BadSizeError struct{ Flag, Value string }

func (e *BadSizeError) Error() string { return "--" + e.Flag + " \"" + e.Value + "\" is not a size" }

type SizeNeedsUnitError struct{ Flag, Value string }

func (e *SizeNeedsUnitError) Error() string { return "\"" + e.Value + "\" needs a unit" }

type DidNotBootError struct {
	Name  string
	Cause error
}

func (e *DidNotBootError) Error() string {
	text := e.Name + " did not boot"
	if e.Cause != nil {
		text += ": " + strings.TrimSpace(e.Cause.Error())
	}
	return text
}

type UnhealthyError struct {
	Name, Step, Detail string
	// value: the Mac that has not approved station for Local Network, when
	// that is why its SSH fails; empty otherwise.
	BlockedOn string
	// value: whether that Mac's engine runs from Spwn.app, which names the
	// app its Local Network row asks for.
	BlockedBundled bool
	// value: its guest takes no login its start could run its lockdown by:
	// only a delete and a new create cure it.
	Gone bool
}

func (e *UnhealthyError) Error() string {
	return e.Name + " is kept, failing " + e.Step + ": " + e.Detail
}

func (e *UnhealthyError) BlockedFix() string {
	// value: what lifts a Local Network block and what follows: its VM's
	// first boot never ran, so it is started once approved, never left to
	// connect by itself.
	return permissions.Gesture(permissions.LocalNetwork, e.BlockedOn, e.BlockedBundled) + "; start " + e.Name + " once approved"
}

var ErrEngineDown = errors.New("the engine is not running")

type BadSSHTargetError struct {
	// value: why machines ssh names no command for a machine: its name or
	// its user, as preferences.json holds them, would not reach ssh as one
	// word.
	Why string
}

func (e *BadSSHTargetError) Error() string { return e.Why }

type NothingToChangeError struct{ Name string }

func (e *NothingToChangeError) Error() string { return "say what to change on " + e.Name }

type DiskShrinksError struct {
	Name string
	Has  int64
}

func (e *DiskShrinksError) Error() string { return "a VM's disk only grows" }

type UnknownMachineError struct{ Name string }

func (e *UnknownMachineError) Error() string { return "no machine named \"" + e.Name + "\"" }

type ThisMachineError struct{ Name, Verb string }

func (e *ThisMachineError) Error() string {
	if e.Verb == VerbForget {
		return "this is This Mac: Machines forgets only the other Macs"
	}
	return "\"" + e.Name + "\" is this machine"
}

type NotAMacError struct{ Name, Verb string }

func (e *NotAMacError) Error() string {
	if e.Verb == VerbForget {
		return e.Name + " is a VM: a VM is deleted, never forgotten"
	}
	return "\"" + e.Name + "\" is a VM, not a Mac"
}

type OnlyOnMacError struct{ ThisMachine catalog.MachineKind }

func (e *OnlyOnMacError) Error() string {
	return "only a Mac does this; here is " + e.ThisMachine.Article()
}

type NameTakenError struct {
	Name string
	VM   bool
	Mac  bool
	// value: the Mac a VM of that name is on, by the Name machines.list
	// gives it.
	On string
}

func (e *NameTakenError) Error() string {
	if e.Mac && e.On != "" && e.On != e.Name {
		return "\"" + e.Name + "\" already names a Mac, " + e.On + " by its short name"
	}
	if e.Mac {
		return "\"" + e.Name + "\" already names a Mac"
	}
	if e.VM {
		return "\"" + e.Name + "\" is taken (on " + e.On + ")"
	}
	return "machine \"" + e.Name + "\" already exists"
}

type BadNameError struct{ Name string }

func (e *BadNameError) Error() string { return "\"" + e.Name + "\" is not a valid name" }

type NoHardwareAddressError struct{ Name string }

func (e *NoHardwareAddressError) Error() string {
	return e.Name + " never said its hardware address: it answers once first"
}

type UnreachableError struct{ Name string }

func (e *UnreachableError) Error() string { return e.Name + " does not answer" }

type RestartTimeoutError struct{ Name, Phase string }

func (e *RestartTimeoutError) Error() string {
	if e.Phase == PhaseStop {
		return e.Name + " did not restart"
	}
	return e.Name + " did not come back"
}

type RestartRefusedError struct{ Name, Detail string }

func (e *RestartRefusedError) Error() string {
	return "\"" + e.Name + "\" refused to restart: " + e.Detail
}

type NeedsTerminalError struct{ Verb string }

func (e *NeedsTerminalError) Error() string { return e.Verb + " needs a terminal" }

type SSHConfigError struct {
	Path       string
	Cause      error
	RolledBack bool
}

func (e *SSHConfigError) Error() string {
	text := "updating the ssh config failed"
	if e.RolledBack {
		text += " (registry rolled back)"
	}
	return text + ": " + e.Cause.Error()
}

func (e *SSHConfigError) Unwrap() error { return e.Cause }

type RecordError struct {
	Path  string
	Cause error
}

func (e *RecordError) Error() string {
	return "cannot read the VM record " + e.Path + ": " + e.Cause.Error()
}

func (e *RecordError) Unwrap() error { return e.Cause }

type BeingCreatedError struct{ Name, Mac string }

func (e *BeingCreatedError) Error() string { return e.Name + " is being created on " + e.Mac }

type NotAVMError struct{ Name, Verb string }

func (e *NotAVMError) Error() string { return e.Name + " is a Mac" }

type NotThisMacError struct{ Name, Mac string }

func (e *NotThisMacError) Error() string { return e.Name + " runs on " + e.Mac + ", not here" }

type StoppedError struct {
	Name     string
	Lifetime Lifetime
}

func (e *StoppedError) Error() string {
	return e.Name + " is stopped"
}

type SSHDClosedError struct {
	Name, Addr string
	Cause      error
}

func (e *SSHDClosedError) Error() string { return e.Name + "'s sshd does not answer on " + e.Addr }

func (e *SSHDClosedError) Unwrap() error { return e.Cause }

const (
	VerbForget  = "forget"
	PhaseStop   = "stop"
	PhaseReturn = "return"
)
