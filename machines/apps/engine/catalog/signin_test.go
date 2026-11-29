package catalog_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

const signedIn = gh + `signin:
    rank: 1
    label: GitHub
    flow: device-code
    site: github.com
    page: https://github.com/login/device
    detect: [auth, status]
    reads: {who: 'account (\S+)'}
    login: [auth, login, --web]
    code: 'code: (\S+)'
    remove: [auth, logout]
grant:
    inject: '{path}; gh auth login --with-token'
    remove: '{path}; gh auth logout'
    capture: [gh, auth, token]
    capture-kind: oauth-token
    kinds: [fine-grained, token]
    store: GH_CONFIG_DIR
`

func TestAPackageSaysTheProgramItSignsInAndHowAGrantReachesIt(t *testing.T) {
	it, err := catalog.Decode("packages/git/gh.yaml", []byte(signedIn))
	if err != nil {
		t.Fatal(err)
	}
	if s := it.SignIn; s == nil || s.Rank != 1 || s.Flow != catalog.FlowDeviceCode || !slices.Equal(s.Login, []string{"auth", "login", "--web"}) || s.Reads.Who != `account (\S+)` {
		t.Errorf("decoded the sign-in %+v", it.SignIn)
	}
	if g := it.Grant; g == nil || g.Inject != "{path}; gh auth login --with-token" || g.CaptureKind != "oauth-token" || !slices.Equal(g.Kinds, []string{"fine-grained", "token"}) {
		t.Errorf("decoded the grant %+v", it.Grant)
	}
}

func TestASignInThatCannotBeRunIsRefusedAtItsKey(t *testing.T) {
	for change, want := range map[[2]string]string{
		{"rank: 1", "rank: 0"}: "gh.yaml:9: a sign-in's rank orders it among the programs, from 1",
		{"    label: GitHub\n", "    label: GitHub\n    program: hub\n"}: `signs in "hub", which the package does not provide`,
		{"    site: github.com\n", "    site: ''\n"}:                     "a sign-in names its label and its site",
		{"    remove: [auth, logout]\ngrant", "    remove: []\ngrant"}:   "a sign-in names the read that detects it and what removes it",
		{"    login: [auth, login, --web]\n", ""}:                        "a login and its flow come together",
		{"flow: device-code", "flow: qr"}:                                `flow "qr" is none of device-code, link, paste`,
		{"flow: device-code", "flow: link"}:                              "a page is where a device code is entered",
		{"    code: 'code: (\\S+)'\n", "    code-after: enter\n"}:        "code-after says where the code is read, and names no code",
		{"code: 'code: (\\S+)'", "code: 'code: \\S+'"}:                   "code is a pattern whose first group is the value read",
		{"who: 'account (\\S+)'", "who: 'account ('"}:                    "who is a pattern whose first group is the value read",
		{"who: 'account (\\S+)'", "plans: {max: Max plan}"}:              "plans words the value of plan-key, and names none",
		{"kind: app", "kind: manager"}:                                   "",
	} {
		err := decoded(t, strings.Replace(signedIn, change[0], change[1], 1))
		if want == "" {
			if err != nil {
				t.Errorf("%q: decoded with %v, want a manager's sign-in read", change[1], err)
			}
			continue
		}
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%q: decoded with %v, want a refusal saying %q", change[1], err, want)
		}
	}
}

func TestAGrantThatCannotReachItsProgramIsRefusedAtItsKey(t *testing.T) {
	env := "    env: [{kind: token, name: GH_TOKEN}]\n"
	lines := "    inject: '{path}; gh auth login --with-token'\n    remove: '{path}; gh auth logout'\n"
	for change, want := range map[[2]string]string{
		{"    kinds: [fine-grained, token]\n", "    kinds: []\n"}: "a grant names the kinds a token of the program may be",
		{"    remove: '{path}; gh auth logout'\n", ""}:            "inject and remove come together",
		{lines, ""}:                             "a token reaches the program by env or by inject and remove, one of them",
		{lines, lines + env}:                    "a token reaches the program by env or by inject and remove, one of them",
		{"    capture-kind: oauth-token\n", ""}: "capture and capture-kind come together",
		{"    store: GH_CONFIG_DIR\n", ""}:      "a grant names the variable that moves the program's own store",
		{lines, strings.Replace(env, "kind: token", "kind: api-key", 1)}: `env "GH_TOKEN" is of the kind "api-key", none of fine-grained, token`,
	} {
		if err := decoded(t, strings.Replace(signedIn, change[0], change[1], 1)); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%q: decoded with %v, want a refusal saying %q", change[1], err, want)
		}
	}
	_, keys, _ := strings.Cut(signedIn, "signin:")
	_, grant, _ := strings.Cut(keys, "grant:")
	refusedFor(t, gh+"grant:"+grant, "a grant is of the program its package signs in: name its signin")
	setting := "package: station.package/v1\nkind: setting\nname: gh\ndescription: d\nmethods:\n    - os: any\n      builtin: dns\nsignin:" + keys
	refusedFor(t, setting, "`signin` is not a key of a setting")
}

func TestAProgramIsSignedInByOnePackageAtOneRank(t *testing.T) {
	hub := strings.NewReplacer("name: gh", "name: hub", "provides: [gh]", "provides: [hub]", "brew: gh", "brew: hub").Replace(signedIn)
	for files, want := range map[*map[string]string]string{
		{"git/gh.yaml": signedIn, "git/hub.yaml": hub}: "gh and hub both stand at rank 1 of the sign-ins",
		{"git/gh.yaml": signedIn, "git/hub.yaml": strings.NewReplacer("rank: 1", "rank: 2", "provides: [hub]", "provides: [hub, gh]", "label: GitHub\n", "label: GitHub\n    program: gh\n").Replace(hub)}: "gh and hub both sign in gh",
	} {
		if _, err := catalogOf(*files); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("loaded with %v, want %q", err, want)
		}
	}
	if _, err := catalogOf(map[string]string{"git/gh.yaml": signedIn, "git/hub.yaml": strings.Replace(hub, "rank: 1", "rank: 2", 1)}); err != nil {
		t.Errorf("two programs at two ranks loaded with %v", err)
	}
}

func TestTheSignInsStandInTheOrderOfTheirRanksEachWithItsDelivery(t *testing.T) {
	programs := catalog.LoginPrograms()
	if len(programs) == 0 {
		t.Fatal("the built-in catalog signs in no program")
	}
	if !slices.IsSortedFunc(programs, func(a, b catalog.LoginProgram) int { return a.Rank - b.Rank }) {
		t.Errorf("the programs do not stand by rank: %+v", programs)
	}
	names := catalog.ProgramName("").Enum()
	for i, d := range catalog.Deliveries() {
		if !slices.Contains(names, d.Program) || i > 0 && slices.Index(names, d.Program) < slices.Index(names, catalog.Deliveries()[i-1].Program) {
			t.Errorf("delivery %d is of %q, out of the programs' order %v", i, d.Program, names)
		}
		if strings.Contains(d.Inject+d.Remove, "{path}") {
			t.Errorf("%s: a delivery's lines hold the guest's PATH written out: %q, %q", d.Program, d.Inject, d.Remove)
		}
	}
}
