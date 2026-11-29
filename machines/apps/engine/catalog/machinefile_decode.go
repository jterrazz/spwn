package catalog

import (
	"fmt"
	"path"
	"regexp"
	"slices"
	"strings"

	"go.yaml.in/yaml/v3"
)

// value: the suffix of a Machinefile's file, `<name>.machine.yaml`, and of an
// overlay's, `<name>.local.yaml`: a file of `machinefiles/` that ends in
// neither is no Machinefile.

const (
	MachinefileSuffix = ".machine.yaml"
	OverlaySuffix     = ".local.yaml"
)

// value: a Machinefile's name, as its file is named: lower-case words
// joined by dashes, `<whose>-<what>` by convention (`sam-macbook-pro`).
var machinefileName = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

func IsMachinefileName(name string) bool {
	// value: a name as a Machinefile is named, which a shared source's name
	// is too: no dot, no slash, no leading dash, so it is one folder of the
	// cache and never a flag.
	return machinefileName.MatchString(name)
}

var (
	sizeWord    = regexp.MustCompile(`^[1-9]\d*[MGT]$`)
	versionWord = regexp.MustCompile(`^\d+(?:\.\d+)*$`)
	vaultName   = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]*$`)
)

// value: the most ports `to: public` names: the internet reaches a machine
// on three ports (Funnel's 443, 8443 and 10000).

const PublicPorts = 3

func DecodeMachinefile(file string, body []byte) (Machinefile, error) {
	name, overlay, ok := MachinefileOf(file)
	if !ok {
		return Machinefile{}, MisnamedMachinefile(file, "<name>"+MachinefileSuffix)
	}
	return decodeMachinefile(file, name, overlay, "", body)
}

// value: the slot a shared source's file stands in, which says what it may
// say (ADR-109): a kit, `kits/<name>.kit.yaml`, only ever extended; a
// computer's own file, `machines/<computer>/host.machine.yaml`; a VM of
// that computer, `machines/<computer>/<vm>.machine.yaml`.

type Slot string

const (
	SlotKit      Slot = "kit"
	SlotComputer Slot = "computer"
	SlotVM       Slot = "vm"
)

func DecodeSlottedMachinefile(file, name string, slot Slot, body []byte) (Machinefile, error) {
	// invariant: a shared source's file is named by its slot, never by its
	// file's base, and its slot bounds what it says.
	return decodeMachinefile(file, name, false, slot, body)
}

func decodeMachinefile(file, name string, overlay bool, slot Slot, body []byte) (Machinefile, error) {
	var mf Machinefile
	doc, err := strict(file, body, machinefiles, &mf)
	if err != nil {
		return Machinefile{}, err
	}
	if err := checkMachinefile(file, name, overlay, doc, mf); err != nil {
		return Machinefile{}, err
	}
	if problem, key := checkSlot(slot, mf); problem != "" {
		return Machinefile{}, refused(file, doc, key, problem)
	}
	return mf, nil
}

// value: what a slot refuses, and the key it is refused at: a kit that
// says what a machine is or how it runs, a computer's file that says no
// computer, a VM's that says no workspace or server.
func checkSlot(slot Slot, mf Machinefile) (problem, key string) {
	kind := RoleComputer
	if mf.Machine != nil {
		kind = mf.Machine.Kind
	}
	switch {
	case slot == SlotKit && mf.Machine != nil:
		return "a kit composes what a machine carries: `machine` is a machine file's, under machines/<computer>/", "machine"
	case slot == SlotKit && mf.VM != nil:
		return "a kit composes what a machine carries: `vm` is a machine file's, under machines/<computer>/", "vm"
	case slot == SlotComputer && (mf.Machine == nil || kind != RoleComputer):
		return "`host.machine.yaml` is its computer's own file: it says `machine: { kind: computer }`", "machine"
	case slot == SlotVM && (mf.Machine == nil || kind == RoleComputer):
		return "a VM's file says `machine: { kind: workspace }` or `server`: a computer's own file is `host.machine.yaml`", "machine"
	}
	return "", ""
}

func MisnamedMachinefile(file, rule string) *FileError {
	// value: the refusal of a file whose name says no Machinefile, with the
	// name it is read under.
	base := path.Base(file)
	return &FileError{File: file, Problem: "is no Machinefile: a Machinefile is " + rule, Rename: strings.TrimSuffix(base, path.Ext(base)) + MachinefileSuffix}
}

func MachinefileOf(file string) (name string, overlay, ok bool) {
	// value: the name a Machinefile's file gives it, whether the file is an
	// overlay, and whether it is a Machinefile's file at all.
	base := path.Base(file)
	if stem, found := strings.CutSuffix(base, OverlaySuffix); found {
		return stem, true, true
	}
	name, ok = strings.CutSuffix(base, MachinefileSuffix)
	return name, false, ok
}

// invariant: one check per key, in the reading order, each saying the key
// it judges. What needs the catalog or the files a Machinefile extends (an
// package, an option, a method for the system, vm on a computer) is the
// resolution's, never the file's.
func checkMachinefile(file, name string, overlay bool, doc *yaml.Node, mf Machinefile) error {
	if problem := checkHead(mf, name, overlay); problem != "" {
		key := "name"
		if overlay {
			key = "overrides"
		}
		return refused(file, doc, key, problem)
	}
	if overlay {
		for _, k := range []struct {
			key string
			set bool
		}{{"machine", mf.Machine != nil}, {"vm", mf.VM != nil}, {"extends", len(mf.Extends) > 0}, {"prefer", len(mf.Prefer) > 0}} {
			if k.set {
				return refused(file, doc, k.key, "an overlay changes apps, settings, accounts and ports: `"+k.key+"` is its Machinefile's")
			}
		}
		if r := mf.Run; r != nil && r.GivesLines() {
			return refused(file, doc, "run", "an overlay clears a phase's lines (`boot: \"\"`) and gives none: its lines are its Machinefile's")
		}
	}
	if m := mf.Machine; m != nil {
		if problem := checkMachine(*m); problem != "" {
			return refused(file, doc, "machine", problem)
		}
	}
	if v := mf.VM; v != nil {
		if problem := checkVM(*v); problem != "" {
			return refused(file, doc, "vm", problem)
		}
	}
	for i, e := range mf.Extends {
		switch {
		case !machinefileName.MatchString(e) || e == name:
			return refused(file, doc, "extends", fmt.Sprintf("extends %q, which is no other Machinefile's name", e))
		case slices.Contains(mf.Extends[:i], e):
			return refused(file, doc, "extends", "extends "+e+" twice")
		}
	}
	if problem := checkPrefer(mf.Prefer); problem != "" {
		return refused(file, doc, "prefer", problem)
	}
	if a := mf.Apps; a != nil {
		if problem := checkApps(*a, overlay); problem != "" {
			return refused(file, doc, "apps", problem)
		}
	}
	if s := mf.Settings; s != nil {
		if problem := checkSettings(*s, overlay); problem != "" {
			return refused(file, doc, "settings", problem)
		}
	}
	if a := mf.Accounts; a != nil {
		if problem := a.Problem(); problem != "" {
			return refused(file, doc, "accounts", problem)
		}
	}
	if p := mf.Ports; p != nil {
		if problem := checkPorts(*p, overlay); problem != "" {
			return refused(file, doc, "ports", problem)
		}
	}
	if r := mf.Run; r != nil && len(r.Phases()) == 0 {
		return refused(file, doc, "run", "run names the lines of a phase: image, boot or upgrade")
	}
	return nil
}

func checkHead(mf Machinefile, name string, overlay bool) string {
	switch {
	case !machinefileName.MatchString(name):
		return fmt.Sprintf("its file names %q: a Machinefile is named in lower-case words joined by dashes", name)
	case overlay && mf.Name != "":
		return "an overlay names the file it changes in overrides, and no name of its own"
	case overlay && !machinefileName.MatchString(mf.Overrides):
		return fmt.Sprintf("overrides %q: an overlay names the Machinefile it changes, its own (%q) or the one its machine follows", mf.Overrides, name)
	case !overlay && mf.Overrides != "":
		return "only an overlay, `" + name + OverlaySuffix + "`, overrides a Machinefile"
	case !overlay && mf.Name != name:
		return fmt.Sprintf("names %q, its file %q", mf.Name, name)
	}
	return ""
}

func checkMachine(m MachineSpec) string {
	if !known(m.Kind) {
		return fmt.Sprintf("kind %q is none of %s", m.Kind, strings.Join(m.Kind.Enum(), ", "))
	}
	s := m.System
	switch {
	case s == nil:
		return ""
	case s.OS == OSAny || s.OS != "" && !known(s.OS):
		return fmt.Sprintf("os %q is none of macos, ubuntu, debian", s.OS)
	case s.Arch != "" && !known(s.Arch):
		return fmt.Sprintf("arch %q is none of %s", s.Arch, strings.Join(s.Arch.Enum(), ", "))
	case s.Version != "" && !versionWord.MatchString(s.Version):
		return fmt.Sprintf("version %q is no version (`24.04`, `26`)", s.Version)
	case s.Version != "" && s.OS == "":
		return "a version is of an os: name it"
	}
	return ""
}

func checkVM(v VMSpec) string {
	switch {
	case v.Lifetime != "" && !known(v.Lifetime):
		return fmt.Sprintf("lifetime %q is none of %s", v.Lifetime, strings.Join(v.Lifetime.Enum(), ", "))
	case v.Network != "" && !known(v.Network):
		return fmt.Sprintf("network %q is none of %s", v.Network, strings.Join(v.Network.Enum(), ", "))
	}
	if r := v.Resources; r != nil {
		switch {
		case r.CPUs < 0:
			return "cpus is a count, from 1"
		case r.Memory != "" && !sizeWord.MatchString(string(r.Memory)):
			return fmt.Sprintf("memory %q is no size (`32G`, `512M`)", r.Memory)
		case r.Disk != "" && !sizeWord.MatchString(string(r.Disk)):
			return fmt.Sprintf("disk %q is no size (`80G`, `1T`)", r.Disk)
		}
	}
	if i := v.Image; i != nil && slices.Contains(i.Bake, "") {
		return "bake lists packages by name"
	}
	return checkMounts(v.Mounts)
}

// invariant: a mount names both of its folders, each a path from the root
// or the home (`~/`) written in letters, digits, `.`, `_`, `-` and `/`
// alone, since the guest's is handed to a script run as root and the
// computer's to the hypervisor's argv; neither climbs with `..`. Neither
// is a whole home, nor covers, nor sits inside, a folder its side keeps
// out of every mount (mountSides), nor sits in a system folder of its
// side. No two mounts share a folder of the guest, `~` read as the home it
// opens.
func checkMounts(mounts []Mount) string {
	guests := map[string]bool{}
	for _, m := range mounts {
		switch {
		case !mountFolder(m.Computer):
			return fmt.Sprintf("mount folder %q of the computer is not a path from / or ~/", m.Computer)
		case !mountFolder(m.Guest):
			return fmt.Sprintf("mount folder %q of the VM is not a path from / or ~/", m.Guest)
		case !mountSafe(m.Computer) || !mountSafe(m.Guest):
			return fmt.Sprintf("mount %q at %q: a mount's folders hold letters, digits, ., _, - and / alone", m.Computer, m.Guest)
		}
		for _, side := range []struct {
			folder string
			rules  mountSide
		}{{m.Computer, computerSide}, {m.Guest, guestSide}} {
			if problem := side.rules.check(side.folder); problem != "" {
				return problem
			}
		}
		at := guestSide.home(m.Guest)
		if guests[at] {
			return fmt.Sprintf("two mounts share the guest folder %q", m.Guest)
		}
		guests[at] = true
	}
	return ""
}

func mountFolder(p string) bool {
	return p == "~" || strings.HasPrefix(p, "/") || strings.HasPrefix(p, "~/")
}

func mountSafe(p string) bool {
	return strings.Trim(strings.TrimPrefix(p, "~"), "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-/") == ""
}

// value: the folders one side of a mount keeps out of it: the folder its
// homes sit in (`/Users`, `/home`), the system's folders (each with all
// it holds), and the folders of a home (each with all it holds) that hold
// keys, the system's own data or station's own files. The computer's
// folders are compared caseless, as APFS reads them, and its data volume
// (`/System/Volumes/Data/...`) read as the root it is mounted at; the
// guest's are compared as Linux reads them, case and all.

type mountSide struct {
	word, homes, data, elsewhere string
	caseless                     bool
	system                       []string
	kept                         []keptFolder
}

type keptFolder struct{ at, what string }

var (
	stationKept  = []keptFolder{{".ssh", "the ssh keys"}, {".config/station", "Machines' own files"}, {".local/state/station", "Machines' own state"}}
	computerSide = mountSide{
		word: "computer", homes: "/Users", data: "/System/Volumes/Data", caseless: true,
		elsewhere: "mount a folder of a home or of /Volumes",
		kept:      append([]keptFolder{{"Library", "the Mac's own data"}}, stationKept...),
		system:    []string{"/System", "/private", "/etc", "/var", "/usr", "/bin", "/sbin", "/dev", "/Library", "/cores"},
	}
	guestSide = mountSide{
		word: "VM", homes: "/home", elsewhere: "mount under /srv, /opt, /mnt, /data or the home", kept: stationKept,
		system: []string{"/etc", "/usr", "/bin", "/sbin", "/lib", "/lib64", "/var", "/boot", "/proc", "/sys", "/dev", "/root", "/run", "/tmp"},
	}
)

// value: a folder of this side as it compares: clean, folded when the side
// is caseless, its data volume read as the root.
func (s mountSide) canon(p string) string {
	p = s.fold(path.Clean(p))
	if s.data == "" {
		return p
	}
	data := s.fold(s.data)
	if p == data {
		return "/"
	}
	if rest, ok := strings.CutPrefix(p, data+"/"); ok {
		return "/" + rest
	}
	return p
}

func (s mountSide) fold(p string) string {
	if s.caseless {
		return strings.ToLower(p)
	}
	return p
}

// value: a folder of this side as a path from its home, `~` for the home
// itself, when it is in one (`~/...`, or a home under the folder of its
// homes); its canonical path otherwise.
func (s mountSide) home(p string) string {
	p = s.canon(p)
	if p == "~" || strings.HasPrefix(p, "~/") {
		return p
	}
	if rest, ok := strings.CutPrefix(p, s.fold(s.homes)+"/"); ok {
		_, inside, _ := strings.Cut(rest, "/")
		return path.Join("~", inside)
	}
	return p
}

func (s mountSide) check(p string) string {
	if slices.Contains(strings.Split(p, "/"), "..") {
		return fmt.Sprintf("mount folder %q of the %s climbs with ..: write the folder it means", p, s.word)
	}
	at := s.home(p)
	switch at {
	case "/", s.fold(s.homes):
		return fmt.Sprintf("mount folder %q of the %s holds every home: mount a folder inside one", p, s.word)
	case "~":
		return fmt.Sprintf("mount folder %q of the %s is a whole home: mount a folder inside it", p, s.word)
	}
	for _, sys := range s.system {
		if f := s.fold(sys); at == f || strings.HasPrefix(at, f+"/") {
			return fmt.Sprintf("mount folder %q of the %s is in the system folder %s: %s", p, s.word, sys, s.elsewhere)
		}
	}
	for _, k := range s.kept {
		kept := "~/" + k.at
		switch f := s.fold(kept); {
		case at == f || strings.HasPrefix(at, f+"/"):
			return fmt.Sprintf("mount folder %q of the %s is in %s, %s, which no mount reaches", p, s.word, kept, k.what)
		case strings.HasPrefix(f, at+"/"):
			return fmt.Sprintf("mount folder %q of the %s holds %s, %s, which no mount reaches: mount a folder beside it", p, s.word, kept, k.what)
		}
	}
	return ""
}

func checkPrefer(prefer []ManagerKey) string {
	for i, k := range prefer {
		if !known(k) {
			return fmt.Sprintf("%q is none of %s", k, strings.Join(k.Enum(), ", "))
		}
		if slices.Contains(prefer[:i], k) {
			return fmt.Sprintf("prefers %s twice", k)
		}
	}
	return ""
}

func checkApps(a AppList, overlay bool) string {
	switch {
	case overlay && !a.Changes:
		return "an overlay's apps are what it adds and removes: `apps: { add: [...], remove: [...] }`"
	case !overlay && a.Changes:
		return "apps is a list; add and remove are an overlay's"
	}
	seen := map[string]bool{}
	for _, e := range slices.Concat(a.List, a.Add) {
		switch {
		case e.Name == "":
			return "an app names its package"
		case seen[e.Name]:
			return "lists " + e.Name + " twice"
		case e.Manager != "" && !known(e.Manager):
			return fmt.Sprintf("%s's manager %q is none of %s", e.Name, e.Manager, strings.Join(e.Manager.Enum(), ", "))
		}
		seen[e.Name] = true
		if problem := checkValues(e.Name, e.Options); problem != "" {
			return problem
		}
	}
	for _, r := range a.Remove {
		if seen[r] {
			return "adds and removes " + r
		}
	}
	return ""
}

func checkSettings(s SettingList, overlay bool) string {
	switch {
	case overlay && !s.Changes:
		return "an overlay's settings are what it sets and removes: `settings: { set: {...}, remove: [...] }`"
	case !overlay && s.Changes:
		return "settings is a mapping by setting; set and remove are an overlay's"
	}
	for _, name := range sortedKeys(s.Set) {
		e := s.Set[name]
		if e.From != "" && e.From != FromComputer {
			return fmt.Sprintf("%s takes its values from %q: only `from: computer` is known", name, e.From)
		}
		if slices.Contains(s.Remove, name) {
			return "sets and removes " + name
		}
		if problem := checkValues(name, e.Values); problem != "" {
			return problem
		}
	}
	return ""
}

// invariant: a `vault:` value names a secret of the vault, never holds one.
func checkValues(pkg string, values map[string]OptionValue) string {
	for _, k := range sortedKeys(values) {
		if ref, ok := strings.CutPrefix(string(values[k]), VaultPrefix); ok && !vaultName.MatchString(ref) {
			return fmt.Sprintf("%s's %s: %q names no secret (`vault:<name>`)", pkg, k, values[k])
		}
	}
	return ""
}

func (a AccountsSpec) Problem() string {
	// value: why these accounts cannot be read, a file's or what a chain
	// merges; empty when they can.
	known := ProgramName("").Enum()
	for _, list := range []struct {
		key   string
		names []ProgramName
	}{{"signins", a.SignIns}, {"grants", a.Grants}} {
		for i, n := range list.names {
			switch {
			case !slices.Contains(known, string(n)):
				return fmt.Sprintf("%s names %q, none of %s", list.key, n, strings.Join(known, ", "))
			case slices.Contains(list.names[:i], n):
				return list.key + " lists " + string(n) + " twice"
			}
		}
	}
	for _, p := range LoginPrograms {
		if len(p.Login) == 0 && slices.Contains(a.SignIns, ProgramName(p.Name)) {
			return p.Name + " signs in only by a grant: list it under grants"
		}
	}
	for _, n := range a.Grants {
		if slices.Contains(a.SignIns, n) {
			return string(n) + " is both signed in and granted: a machine signed in to a program is not granted it"
		}
	}
	return ""
}

func (p PortRights) Problem() string {
	// value: why these rights cannot be read, a Machinefile's or what a
	// chain merges; empty when they can.
	return checkPorts(p, false)
}

// invariant: an overlay's ports change their Machinefile's key by key, so
// it may say to or except with no open; what they merge into is judged
// whole by the resolution (PortRights.Problem).
func checkPorts(p PortRights, overlay bool) string {
	switch {
	case !overlay && len(p.Open) == 0 && (p.To != "" || len(p.Except) > 0):
		return "names no ports it may open (open)"
	case !overlay && len(p.Open) > 0 && p.To == "":
		return "says not to whom its ports are open (to: local, private or public)"
	case p.To != "" && !known(p.To):
		return fmt.Sprintf("to %q is none of %s", p.To, strings.Join(p.To.Enum(), ", "))
	}
	for _, s := range p.Open {
		if s.From < 1 || s.To > 65535 || s.From > s.To {
			return fmt.Sprintf("%s: a port from 1 to 65535, a range lowest first", s)
		}
		if p.To == AudiencePublic && s.From != s.To {
			return fmt.Sprintf("public opens ports one by one, never a range (%s)", s)
		}
	}
	for _, e := range p.Except {
		if e < 1 || e > 65535 {
			return fmt.Sprintf("except %d: a port from 1 to 65535", e)
		}
	}
	for _, port := range p.Audienced() {
		switch a := p.Audiences[port]; {
		case port < 1 || port > 65535:
			return fmt.Sprintf("audiences %d: a port from 1 to 65535", port)
		case !known(a):
			return fmt.Sprintf("audiences %d: %q is none of %s", port, a, strings.Join(a.Enum(), ", "))
		}
	}
	if len(p.Public()) > PublicPorts {
		return fmt.Sprintf("public opens %d ports at most", PublicPorts)
	}
	return ""
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}
