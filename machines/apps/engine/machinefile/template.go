package machinefile

import (
	"crypto/sha256"
	"encoding/hex"
	"path"
	"slices"
	"strconv"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

// value: a Machinefile a VM image is made from: its name (the image's),
// the image its disk starts from, its system, the packages it bakes (its
// bake list, then each app it lists of the image phase that list leaves
// out), what its
// vm says of how a VM made from it runs (the folders it mounts included)
// and the accounts it is shared
// (each term as written), the files of its chain a build VM needs (every
// one but station's built-in ones, which its binary embeds), the lock its
// build installs, and the hash of all of them, which a changed chain or
// lock changes.

type Template struct {
	Name     string
	From     string
	OS       catalog.OS
	Kind     catalog.MachineRole
	Bake     []string
	Lifetime catalog.Lifetime
	Network  catalog.Network
	CPUs     int
	Memory   string
	Disk     string
	Mounts   []catalog.Mount
	// value: the programs the workspace signs in to, and those its Mac's
	// vault grants it, by their wire names.
	SignIns, Grants []string
	// value: each file by its slash path under the owner's folder
	// (`machinefiles/<name>.machine.yaml`, `machinefiles/<name>.local.yaml`).
	Files []File
	// value: the names of the Machinefiles its chain reads, itself last.
	Chain []string
	// value: a fleet's machine file, `machines/<computer>/<vm>.machine.yaml`,
	// one machine and no template others follow (ADR-109 §3).
	OneVM bool
	Lock  []byte
	SHA   string
}

func TemplateOf(lib Library, name string, lock []byte) (Template, error) {
	// invariant: a template is a Machinefile of a VM (a workspace or a
	// server) that says the image its disk starts from; a mixin, a
	// computer's, or one that names no image is none. It carries the
	// overlays of its files alone, never a machine's own changes. A chain
	// the resolution refuses is refused here the same, before any image or
	// VM is made from it.
	files, err := lib.chain(name, "")
	if err != nil {
		return Template{}, err
	}
	m := merge(files)
	if refused := m.judged(lib.Catalog, m.systemFor(name, Machine{})); refused != nil {
		return Template{}, refused
	}
	kind := catalog.MachineRole(m.values["machine.kind"].Text)
	from := m.values["vm.image.from"].Text
	switch {
	case m.machine && kind == catalog.RoleComputer && m.vm != nil:
		return Template{}, &VMOnComputerError{Name: name, File: m.vm.File}
	case !m.machine || kind == catalog.RoleComputer || from == "":
		return Template{}, &NotTemplateError{Name: name}
	}
	t := Template{
		Name: name, From: from, OS: catalog.OS(m.values["machine.system.os"].Text), Kind: kind, Lock: lock,
		Lifetime: catalog.Lifetime(m.values["vm.lifetime"].Text), Network: catalog.Network(m.values["vm.network"].Text),
		Memory: m.values["vm.resources.memory"].Text, Disk: m.values["vm.resources.disk"].Text, Mounts: m.mounts,
		OneVM: lib.Machinefiles[name].Slot == catalog.SlotVM,
	}
	t.CPUs, _ = strconv.Atoi(m.values["vm.resources.cpus"].Text)
	t.SignIns, t.Grants = m.programs(signInKey), m.programs(grantKey)
	for _, b := range m.bake {
		t.Bake = append(t.Bake, b.name)
	}
	for _, a := range m.apps {
		if it, ok := lib.Catalog.Package(a.name); ok && it.Package.Phase == catalog.PhaseImage && !slices.Contains(t.Bake, a.name) {
			t.Bake = append(t.Bake, a.name)
		}
	}
	h := sha256.New()
	for _, f := range files {
		if f.Kind != Overlay {
			t.Chain = append(t.Chain, f.File.Name)
		}
		file := path.Base(f.Path)
		if f.Kind != Overlay {
			file = f.File.Name + catalog.MachinefileSuffix
		}
		h.Write([]byte(file + "\x00"))
		h.Write(f.Body)
		h.Write([]byte{0})
		if f.Kind != Builtin {
			t.Files = append(t.Files, File{Path: machinefilesDir + "/" + file, Body: f.Body})
		}
	}
	h.Write(lock)
	t.SHA = hex.EncodeToString(h.Sum(nil))
	return t, nil
}

func (l Library) Templates() []string {
	// value: the names of every template the library holds, in name order,
	// a refused chain none.
	var out []string
	for _, name := range sortedNames(l.Machinefiles) {
		if _, err := TemplateOf(l, name, nil); err == nil {
			out = append(out, name)
		}
	}
	return out
}

const (
	signInKey = "accounts.signins."
	grantKey  = "accounts.grants."
)

func (m merged) programs(prefix string) []string {
	var out []string
	for _, key := range m.order {
		if program, ok := strings.CutPrefix(key, prefix); ok {
			out = append(out, program)
		}
	}
	return out
}

// value: what a Machinefile gives the VM that follows it, as the VM's Mac
// holds it: the ports it may open and to whom (nil, the file says none),
// the programs it signs in to and is granted, and whether it is a server's.

type Given struct {
	Ports           *catalog.PortRights
	SignIns, Grants []string
	Server          bool
}

func GivenOf(lib Library, name, machine string) (Given, error) {
	// invariant: read from the file's whole chain, its overlays and the
	// machine's own changes included, as the resolution merges them.
	files, err := lib.chain(name, machine)
	if err != nil {
		return Given{}, err
	}
	m := merge(files)
	if refused := m.judged(lib.Catalog, m.systemFor(name, Machine{})); refused != nil {
		return Given{}, refused
	}
	return Given{Ports: m.ports, SignIns: m.programs(signInKey), Grants: m.programs(grantKey), Server: catalog.MachineRole(m.values["machine.kind"].Text) == catalog.RoleServer}, nil
}
