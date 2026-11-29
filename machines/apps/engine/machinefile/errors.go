package machinefile

import (
	"strconv"
	"strings"
)

// value: where a refused entry is written, `<file>:<line>` (or its file
// alone when the line is not known); empty for a package another one
// brings in.
func within(at, by string) string {
	if at != "" {
		return at
	}
	return by
}

type NotFoundError struct {
	Name string
	// value: the Machinefile whose extends names it; empty when the owner
	// named it.
	By string
}

func (e *NotFoundError) Error() string {
	if e.By != "" {
		return e.By + " extends " + e.Name + ", which no source holds"
	}
	return "no Machinefile named " + e.Name
}

type MixinError struct{ Name string }

func (e *MixinError) Error() string {
	return e.Name + " is a mixin (it says no machine): it is extended, never applied"
}

// value: a chain past one of its bounds: too deep, Path the files from the
// one resolved down its longest path past ChainDepth; or too many, Path
// the one resolved alone and Past the file that would have been one more
// than ChainFiles.

type ChainTooLongError struct {
	Path []string
	Deep bool
	Past string
}

func (e *ChainTooLongError) Error() string { return e.Path[0] + "'s chain " + e.Said() }

func (e *ChainTooLongError) Said() string {
	if e.Deep {
		return "is more than " + strconv.Itoa(ChainDepth) + " Machinefiles deep: " + strings.Join(e.Path, " extends ")
	}
	return "reads more than " + strconv.Itoa(ChainFiles) + " Machinefiles: " + e.Past + " is one past them"
}

// value: a Machinefile that says something, at its file and line (none
// for a name it removes).

type Said struct {
	Name, File string
	Line       int
}

func (s Said) At() string {
	if s.Line == 0 {
		return s.File
	}
	return s.File + ":" + strconv.Itoa(s.Line)
}

// value: two files of one chain, neither extending the other, that give
// one app or setting two ways; Top is the Machinefile resolved, which
// extends both. Unjudged: they differ only in that one names the app's
// manager and the other leaves it to the default, and no system is known
// to say which manager that default is.

type SiblingConflictError struct {
	Kind, Name    string
	First, Second Said
	Top           string
	Unjudged      bool
}

func (e *SiblingConflictError) Error() string {
	two := e.Kind + " " + e.Name + " is given two ways, by " + e.First.Name + " (" + e.First.At() + ") and " + e.Second.Name + " (" + e.Second.At() + "), neither extending the other"
	if e.Unjudged {
		return two + ", one naming its manager and the other leaving it to the default, which no system said judges: say machine.system.os in " + e.Top + ", or the manager in both"
	}
	return two + ": say it in " + e.Top + ", which extends both"
}

// value: a computer's chain that reads `run.upgrade` from the shared
// source: Name the Machinefile resolved, Says the file of the source
// that carries it, File where it is read.

type UpgradeOnComputerError struct {
	Name, Says, File string
}

func (e *UpgradeOnComputerError) Error() string {
	return e.Says + " (" + e.File + ") says run.upgrade, which " + e.Name + "'s chain reads: a computer's chain takes no run.upgrade line from the shared source"
}

// value: a Machinefile of another kind than this computer, resolved on
// it to be applied or upgraded: Name the Machinefile, Kind what its chain says, This the
// computer.

type OtherKindError struct {
	Name, This, Kind string
}

func (e *OtherKindError) Error() string {
	return e.Name + " is a " + e.Kind + "'s Machinefile and " + e.This + " is a computer: a computer applies and upgrades a computer's Machinefile alone"
}

type VMOnComputerError struct {
	Name string
	// value: the file that says vm.
	File string
}

func (e *VMOnComputerError) Error() string {
	return e.Name + " is a computer: vm is for a workspace or a server (" + e.File + ")"
}

type CycleError struct {
	// value: the names around the cycle, its first again at its end.
	Path []string
	// value: what the cycle is of: extends, or the packages' requires and after.
	Of string
}

func (e *CycleError) Error() string { return "a cycle in " + e.Of + ": " + e.Said() }

func (e *CycleError) Said() string {
	// value: the cycle in words, each name and the one it waits on: `a
	// extends b extends a`, `left needs right needs left`.
	verb := " needs "
	if e.Of == "extends" {
		verb = " extends "
	}
	return strings.Join(e.Path, verb)
}

type UnknownPackageError struct {
	Name string
	// value: the file that lists it, or the package that requires it.
	By string
	// value: what it is when it is a package of the other kind.
	Is string
	At string
}

func (e *UnknownPackageError) Error() string {
	if e.Is != "" {
		return e.Name + " is " + e.Is + " (" + within(e.At, e.By) + ")"
	}
	return "the catalog has no package " + e.Name + " (" + within(e.At, e.By) + ")"
}

type NoMethodError struct {
	Package, System string
	// value: the manager the Machinefile asked, when it asked one.
	Manager string
	// value: why the package is in the plan: listed, or required by another.
	Why string
	At  string
}

func (e *NoMethodError) Error() string {
	by := ""
	if e.Manager != "" {
		by = " by " + e.Manager
	}
	return e.Package + " has no method" + by + " for " + e.System + " (" + e.Why + suffix(e.At) + ")"
}

func suffix(at string) string {
	if at == "" {
		return ""
	}
	return ", " + at
}

// value: a range the chosen method cannot hold: what it holds, and
// another method of the package for this system that holds the range, or
// empty.

type UnpinnableError struct {
	Package, Version, Method string
	Holds                    string
	Alternative              string
	At                       string
}

func (e *UnpinnableError) Error() string {
	return e.Package + " " + e.Version + ": " + e.Method + " holds " + e.Holds + ", never " + e.Version + " (" + e.At + ")"
}

type BadValueError struct {
	Package, Key, Problem string
	At                    string
}

func (e *BadValueError) Error() string {
	if e.Key == "" {
		return e.Package + ": " + e.Problem + " (" + e.At + ")"
	}
	return e.Package + "'s " + e.Key + ": " + e.Problem + " (" + e.At + ")"
}

type UnknownKeyError struct{ Key, Name string }

func (e *UnknownKeyError) Error() string { return e.Name + " says nothing of " + e.Key }

// value: a Machinefile no VM image is made from: a mixin, a computer's,
// or one whose vm says no image.from.

type NotTemplateError struct{ Name string }

func (e *NotTemplateError) Error() string {
	return e.Name + " makes no image: an image is made from a VM's Machinefile that says its vm.image.from"
}
