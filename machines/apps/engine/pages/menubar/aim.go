package menubar

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
)

// invariant: every command a page hands to a terminal or to the clipboard
// for a machine is built from an aim, and an aim is made of a Mac first:
// a VM is named with the Mac that holds it, so a name alone makes none.
// The menu bar runs a terminal's words as they are, on This Mac, so the
// words are all that say which machine: This Mac's VM by its bare name,
// another Mac's by its address, a Mac by its whole name.
type aim struct {
	mac  string
	this bool
	vm   string
}

func aimMac(h model.MacView) aim { return aim{mac: h.Name, this: h.ThisMac} }

func aimVM(h model.MacView, vm model.VM) aim { return aimMac(h).holding(vm.Name) }

// value: a Mac known by its whole name alone, This Mac when it is self.
func aimNamed(mac, self string) aim { return aim{mac: mac, this: mac == self} }

// value: the VM of that name on the aim's Mac.
func (a aim) holding(vm string) aim {
	a.vm = vm
	return a
}

// value: the machine as a command names it; empty is This Mac itself.
func (a aim) address() string {
	switch {
	case a.vm == "" && a.this:
		return ""
	case a.vm == "":
		return a.mac
	case a.this:
		return a.vm
	}
	return machine.Ref{Name: a.vm, On: a.mac}.Address()
}

// value: the words run on the machine, `--on` it unless it is This Mac.
func (a aim) on(words ...string) []string {
	if at := a.address(); at != "" {
		return append(words, "--on", at)
	}
	return words
}

// value: the words that take the machine as their last, a Mac by its
// whole name even when it is This Mac.
func (a aim) named(words ...string) []string {
	if at := a.address(); at != "" {
		return append(words, at)
	}
	return append(words, a.mac)
}

// value: the line that opens a shell on the machine, by the name
// `machines ssh` writes its block under; the user and the name its own
// summary gave are kept when that name is not the VM's bare one.
func (a aim) ssh(user, at string) (string, error) {
	if at == "" || at == a.vm {
		at = a.address()
	}
	return catalog.SSHCommand(user, at)
}
