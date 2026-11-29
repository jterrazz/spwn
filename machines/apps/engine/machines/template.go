package machines

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
)

// value: the Machinefile a workspace is made from (create --from), as the
// create reads it on its Mac: its name, the image its disk starts from, its
// system, what its vm says of how it runs (zero where it says nothing), the
// folders of the
// Mac it shares live, the accounts it signs in to and is granted, and the files the
// guest's boot phase reads: its chain and its lock, by their slash path
// under the owner's folder.

type Template struct {
	Name     string
	From     string
	OS       catalog.OS
	Server   bool
	Lifetime Lifetime
	Network  catalog.Network
	Size     Resources
	Mounts   []Mount
	// value: the programs it signs in to, and those this Mac's vault grants
	// it, by their wire names.
	SignIns, Grants []string
	Files           []TemplateFile
	// value: the names of the Machinefiles its chain reads, itself among
	// them: a VM named like one would read that file's overlay as its own.
	Chain []string
	// value: a fleet's machine file, one machine: the VM made from it bears
	// its name, and no other VM is made from it (ADR-109 §3).
	OneVM bool
}

type TemplateFile struct {
	Path string
	Body []byte
}

// value: what a workspace's first start did of its Machinefile: its boot
// phase (Failed, the first line of why its mounts, the Machinefile's copy
// or the boot phase's apply did not end well), the packages the apply of
// the whole file installed or set (Applied) and those it left unfinished,
// why that apply answered for none (Unapplied), why it did not write the
// machine's `spwn` skill (SkillFailed, absent when it did), each copy of it
// left because its folder is a link its owner made (SkillLeft), each program
// granted, each sign-in left to the owner, and the image's drift from the
// Machinefile now, one line a package (hard case 17).

type FirstStart struct {
	Template    string
	Failed      string
	Applied     []FirstStartApp `json:",omitempty"`
	Unfinished  []FirstStartApp `json:",omitempty"`
	Unapplied   string          `json:",omitempty"`
	SkillFailed string          `json:",omitempty"`
	SkillLeft   []string        `json:",omitempty"`
	Grants      []FirstStartGrant
	SignIns     []FirstStartSignIn
	Drift       []string
}

// value: a package of the Machinefile its first start's apply carried out:
// its name, whether it is a setting, and, when it was not installed or
// set, why and the log its run kept.

type FirstStartApp struct {
	App     string
	Setting bool   `json:",omitempty"`
	Reason  string `json:",omitempty"`
	Log     string `json:",omitempty"`
}

// value: why a create's apply left a package when the run said no words
// of it: the apply's bound ended before it started, or it was still
// installing when the bound's cap ended it; and why that
// apply answered for no package when it ended without an answer: its
// bound passed, or the create was stopped, or what it stands on (the
// mounts, the Machinefile's copy) failed, so it never ran.
const (
	NotFinished     = "the apply ran out of time"
	StillInstalling = "still installing when the time ran out"
	OutOfTime       = "it ran out of time"
	ApplyStopped    = "the create was stopped before it ended"
	NeverRan        = "it did not run, since the " + StepBoot + " failed"
)

// value: why a create's `spwn` skill was not written when its guest's
// station predates the skill (machinefile.SkillAbility).

const SkillPredates = "this image's station predates it"

func ImageOlder(image string) string {
	return "the machine's image is older than this station: rebuild it (station images build " + image + ")"
}

type FirstStartGrant struct {
	Program string
	// value: why it was not granted, the refusal's code and its subject,
	// worded by the binary that prints them; none when it was granted.
	Code    fail.Code `json:",omitempty"`
	Subject string    `json:",omitempty"`
}

// value: a program the Machinefile signs in to that the workspace is not
// signed in to, and the command that signs it in.

type FirstStartSignIn struct {
	Program, Command string
}

// value: a workspace named like a Machinefile its template's chain reads:
// its own changes, `<name>.local.yaml`, would change that file for every
// machine that follows it.

type TemplateNameError struct{ Name, Template string }

func (e *TemplateNameError) Error() string {
	return e.Name + " names a Machinefile of " + e.Template + "'s chain: a workspace's own changes, " + e.Name + ".local.yaml, would be those of every machine that follows " + e.Template
}

// value: a VM asked of a shared source's machine file under another name: that
// file is one machine, made into the one VM that bears its name.

type OneVMNameError struct{ Name, Template string }

func (e *OneVMNameError) Error() string {
	return e.Template + " is one machine's file: the VM it makes is " + e.Template + ", never " + e.Name
}

type ServerTemplateError struct{ Name string }

func (e *ServerTemplateError) Error() string {
	return e.Name + " is a server's Machinefile: Machines sets up nothing inside a server"
}
