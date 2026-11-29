package catalog

import (
	"cmp"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"sync"
)

// value: a program station signs in for the owner, as its package says it
// under `signin:`.

type LoginProgram struct {
	// value: what orders it among the programs every surface lists, from 1,
	// each rank one program's.
	Rank int `yaml:"rank"`
	// value: the name its wire calls it by, which is the command it runs: one
	// its package provides, the package's own name when the file names none.
	Name string `yaml:"program,omitempty"`
	// value: its label, and the brand its logo is drawn by, its own name when
	// the file names none.
	Label string `yaml:"label"`
	Brand string `yaml:"brand,omitempty"`
	// value: how its login asks the owner, and the site it sends them to.
	Flow Flow   `yaml:"flow,omitempty"`
	Site string `yaml:"site"`
	// value: the page a device code is entered at, opened on the owner's Mac.
	Page string `yaml:"page,omitempty"`
	// value: the read that says whether it is signed in, which never prints
	// a secret, and how its answer reads.
	Detect []string   `yaml:"detect"`
	Reads  SignInRead `yaml:"reads,omitempty"`
	// value: its own login, run with no terminal; it prints the code or the
	// link and waits for the owner at Site. Empty for a program signed in
	// only by a grant from the vault, whose Site is where its key is made.
	Login []string `yaml:"login,omitempty"`
	// value: the one-time code its login prints, as the first group of Code,
	// read on a line after one holding CodeAfter (any line when empty).
	Code      string `yaml:"code,omitempty"`
	CodeAfter string `yaml:"code-after,omitempty"`
	// value: what ends its sign-in on the machine; the token stays valid at its site.
	Remove []string `yaml:"remove"`
}

type SignInRead struct {
	// value: a JSON answer says signed in by this key being true; empty reads
	// the exit code, 0 signed in.
	JSON string `yaml:"json,omitempty"`
	// value: a word of a failing answer that means signed out; any other
	// failure is a broken sign-in.
	Out string `yaml:"out,omitempty"`
	// value: who is signed in: a JSON key, or the first group of a pattern
	// over the answer, its first line when both are empty.
	Who    string `yaml:"who,omitempty"`
	WhoKey string `yaml:"who-key,omitempty"`
	// value: the plan, by a JSON key, said through Plans: the plan in words
	// by the value the program prints, one it does not list said as printed.
	PlanKey string            `yaml:"plan-key,omitempty"`
	Plans   map[string]string `yaml:"plans,omitempty"`
}

type Flow string

const (
	FlowDeviceCode Flow = "device-code"
	FlowLink       Flow = "link"
	FlowPaste      Flow = "paste"
)

func (Flow) Enum() []string {
	return []string{string(FlowDeviceCode), string(FlowLink), string(FlowPaste)}
}

func (p LoginProgram) BrandID() string {
	// value: the brand a program's logo is drawn by.
	return cmp.Or(p.Brand, p.Name)
}

type signInTables struct {
	programs   []LoginProgram
	deliveries []Delivery
}

var (
	signInsRead sync.Once
	signInsHeld signInTables
)

func signIns() signInTables {
	signInsRead.Do(holdSignIns)
	return signInsHeld
}

func holdSignIns() { signInsHeld = readSignIns() }

func bySignInRank(a, b LoginProgram) int { return cmp.Compare(a.Rank, b.Rank) }

// invariant: the programs and their deliveries are read once from the
// built-in packages alone, never its Machinefiles, which name them; each is
// named by its package, in the order of their ranks, and a delivery's lines
// are held with GuestPath written out.
func readSignIns() signInTables {
	pkgs, err := builtinPackages()
	if err != nil {
		return signInTables{}
	}
	var t signInTables
	grants := map[string]*Delivery{}
	for _, p := range pkgs {
		s := p.Package.SignIn
		if s == nil {
			continue
		}
		program := *s
		program.Name = p.Package.signInName()
		t.programs = append(t.programs, program)
		grants[program.Name] = p.Package.Grant
	}
	t.programs = append(t.programs, unpackaged)
	grants[unpackaged.Name] = &unpackagedGrant
	slices.SortStableFunc(t.programs, bySignInRank)
	for _, program := range t.programs {
		g := grants[program.Name]
		if g == nil {
			continue
		}
		d := *g
		d.Program = program.Name
		d.Inject = strings.ReplaceAll(d.Inject, guestPathKey, GuestPath)
		d.Remove = strings.ReplaceAll(d.Remove, guestPathKey, GuestPath)
		t.deliveries = append(t.deliveries, d)
	}
	return t
}

// value: the one program station signs in that the catalog installs by no
// package, so no document holds its sign-in yet: a package of its own would
// add an app to every machine's list.
var (
	unpackaged = LoginProgram{
		Rank: 4, Name: "wrangler", Label: "Cloudflare", Brand: "cloudflare", Flow: FlowDeviceCode, Site: "dash.cloudflare.com", Page: "https://dash.cloudflare.com/oauth2/device/verify",
		Detect: []string{"whoami", "--json"}, Reads: SignInRead{JSON: "loggedIn", WhoKey: "email"},
		Login: []string{"login", "--device"},
		Code:  `^\s*([A-Za-z0-9]{8})\s*$`, CodeAfter: "enter the code",
		Remove: []string{"logout"},
	}
	unpackagedGrant = Delivery{Env: []EnvVar{{Kind: "token", Name: "CLOUDFLARE_API_TOKEN"}, {Kind: "fine-grained", Name: "CLOUDFLARE_API_TOKEN"}}, Kinds: []string{"token", "fine-grained"}, Store: "XDG_CONFIG_HOME"}
)

func LoginPrograms() []LoginProgram { return signIns().programs }

func Deliveries() []Delivery { return signIns().deliveries }

func (it Package) signInName() string {
	return cmp.Or(it.SignIn.Name, it.Name)
}

// invariant: a sign-in says everything a machine runs for it: a rank, a
// label, a site, the read and what ends it; a login and its flow come
// together, a page and a code are a device code's, and every pattern
// compiles with the group it is read by. Its program is a command the
// package provides.
func (it Package) checkSignIn() string {
	s := it.SignIn
	switch {
	case s.Rank < 1:
		return "a sign-in's rank orders it among the programs, from 1"
	case !slices.Contains(it.Provides, it.signInName()):
		return fmt.Sprintf("signs in %q, which the package does not provide", it.signInName())
	case s.Label == "" || s.Site == "":
		return "a sign-in names its label and its site"
	case len(s.Detect) == 0 || len(s.Remove) == 0:
		return "a sign-in names the read that detects it and what removes it"
	case (len(s.Login) > 0) != (s.Flow != ""):
		return "a login and its flow come together: a program with neither signs in only by a grant"
	case s.Flow != "" && !known(s.Flow):
		return fmt.Sprintf("flow %q is none of %s", s.Flow, strings.Join(s.Flow.Enum(), ", "))
	case s.Page != "" && s.Flow != FlowDeviceCode:
		return "a page is where a device code is entered: its flow is device-code"
	case s.CodeAfter != "" && s.Code == "":
		return "code-after says where the code is read, and names no code"
	case len(s.Reads.Plans) > 0 && s.Reads.PlanKey == "":
		return "plans words the value of plan-key, and names none"
	}
	for _, read := range [][2]string{{"code", s.Code}, {"who", s.Reads.Who}} {
		if read[1] == "" {
			continue
		}
		if re, err := regexp.Compile(read[1]); err != nil || re.NumSubexp() < 1 {
			return read[0] + " is a pattern whose first group is the value read"
		}
	}
	return ""
}

// invariant: a grant is of the program its package signs in; a token reaches
// it by variables or by the two lines of its own store, never neither nor
// both, each variable of a kind it takes, and a capture names its kind.
func (it Package) checkGrant() string {
	g := it.Grant
	switch {
	case it.SignIn == nil:
		return "a grant is of the program its package signs in: name its signin"
	case len(g.Kinds) == 0:
		return "a grant names the kinds a token of the program may be"
	case (g.Inject == "") != (g.Remove == ""):
		return "inject and remove come together"
	case (len(g.Env) == 0) == (g.Inject == ""):
		return "a token reaches the program by env or by inject and remove, one of them"
	case (len(g.Capture) == 0) != (g.CaptureKind == ""):
		return "capture and capture-kind come together"
	case g.Store == "":
		return "a grant names the variable that moves the program's own store"
	}
	for _, v := range g.Env {
		if v.Name == "" || !slices.Contains(g.Kinds, v.Kind) {
			return fmt.Sprintf("env %q is of the kind %q, none of %s", v.Name, v.Kind, strings.Join(g.Kinds, ", "))
		}
	}
	return ""
}

// invariant: a program is signed in by one package, and a rank is one
// program's, so the order the surfaces list them in is declared once.
func signInsOf(pkgs []Placed, files map[string]string) error {
	programs, ranks := map[string]string{unpackaged.Name: unpackaged.Name}, map[int]string{unpackaged.Rank: unpackaged.Name}
	for _, p := range pkgs {
		it := p.Package
		if it.SignIn == nil {
			continue
		}
		name := it.signInName()
		if prev, ok := programs[name]; ok {
			return &FileError{File: files[it.Name], Problem: fmt.Sprintf("%s and %s both sign in %s", prev, it.Name, name)}
		}
		programs[name] = it.Name
		if prev, ok := ranks[it.SignIn.Rank]; ok {
			return &FileError{File: files[it.Name], Problem: fmt.Sprintf("%s and %s both stand at rank %d of the sign-ins", prev, it.Name, it.SignIn.Rank)}
		}
		ranks[it.SignIn.Rank] = it.Name
	}
	return nil
}

var LoginBinary = `PATH="` + homeBins() + `:$PATH"; p=$(command -v "$0") || exit 127; case "$p" in */shims/*) p=$(mise which "$0") || exit 127; PATH="${p%/*}:$PATH";; esac` // value: how a sign-in's line finds its program: on the machine's PATH, the owner's own bin folder and the global bins a package manager installs into, and through the version manager when PATH holds only its shim, since a shim is not the program a signal must reach.

// value: the owner's own bin folder, then the global bins under home, as a
// PATH a line runs under before the machine's own.
func homeBins() string {
	bins := make([]string, 0, 1+len(GlobalBins))
	bins = append(bins, "$HOME/.local/bin")
	for _, b := range GlobalBins {
		bins = append(bins, "$HOME/"+b)
	}
	return strings.Join(bins, ":")
}
