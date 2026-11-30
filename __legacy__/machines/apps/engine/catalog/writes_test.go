package catalog_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

const session = `package: station.package/v1
kind: app
name: session
description: A session
methods:
    - family: debian
      script:
          check: test -e ~/.session
          run: |
              printf '%s\n' '# >>> session >>>' 'export A=1' '# <<< session <<<' >> ~/.bashrc
writes:
    - path: ~/.bashrc
      level: settings
      family: linux
      block: |
          # >>> session >>>
          export A=1
          # <<< session <<<
    - path: ~/.config/session.conf
      level: settings
      family: linux
`

func paths(files []catalog.FileWrite) []string {
	out := make([]string, len(files))
	for i, f := range files {
		out[i] = strings.Join(f.Words(), " ")
	}
	return out
}

func TestAnAppDeclaresTheFilesItsInstallWritesForTheSystemItIsOn(t *testing.T) {
	it, err := catalog.Decode("packages/x/session.yaml", []byte(session))
	if err != nil {
		t.Fatal(err)
	}

	on := it.Files(it.Methods[0], catalog.System{OS: catalog.OSUbuntu})

	if want := []string{"~/.bashrc block", "~/.config/session.conf"}; !slices.Equal(paths(on), want) {
		t.Fatalf("on Ubuntu: %v; want %v", paths(on), want)
	}
	if on[0].Text != "# >>> session >>>\nexport A=1\n# <<< session <<<\n" {
		t.Fatalf("the block's text: %q; want the lines the package states", on[0].Text)
	}
	if off := it.Files(it.Methods[0], catalog.System{OS: catalog.OSMacOS}); len(off) != 0 {
		t.Fatalf("on macOS: %v; want none, its rows are Linux's", paths(off))
	}
	if it.Undeclared(catalog.MethodShell, catalog.System{OS: catalog.OSUbuntu}) {
		t.Fatal("a script that declares its files read as undeclared")
	}
	if !it.Undeclared(catalog.MethodShell, catalog.System{OS: catalog.OSMacOS}) || !it.Undeclared(catalog.MethodScript, catalog.System{OS: catalog.OSMacOS}) {
		t.Fatal("a script with no file declared for the system did not read as undeclared")
	}
	if it.Undeclared(catalog.MethodBrew, catalog.System{OS: catalog.OSMacOS}) {
		t.Fatal("a manager's install read as a script that declares nothing")
	}
}

func TestAnAppsWritesAreRowsOfItsDiskAndABlockIsAWritesRowsAlone(t *testing.T) {
	blocked := strings.Replace(session, "writes:\n", "disk:\n    paths:\n        - path: ~/.zshenv\n          level: settings\n          block: x\nwrites:\n", 1)

	_, err := catalog.Decode("packages/x/session.yaml", []byte(blocked))

	if err == nil || !strings.Contains(err.Error(), "which only a row of `writes` states") {
		t.Fatalf("a block on a disk row decoded with %v; want it refused as a writes row's alone", err)
	}
	it, err := catalog.Decode("packages/x/session.yaml", []byte(session))
	if err != nil {
		t.Fatal(err)
	}
	if len(it.Writes) != 2 {
		t.Fatalf("an app's writes decoded as %v; want its two rows", it.Writes)
	}
}

func TestASettingsFilesAreWhatItsEffectNamesThenItsWritesRowsEachPathOnce(t *testing.T) {
	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string][]string{
		"git-shortcuts":     {"~/.gitconfig block alias"},
		"starship-dotfiles": {"~/.config/starship.toml whole"},
		"hushlogin":         {"~/.hushlogin whole"},
	} {
		it, ok := c.Setting(name)
		if !ok {
			t.Fatalf("no setting %s", name)
		}
		if got := paths(it.Files()); !slices.Equal(got, want) {
			t.Errorf("%s: %v; want %v", name, got, want)
		}
	}
	if it, _ := c.Setting("git-shortcuts"); it.Files()[0].Note == "" {
		t.Error("git-shortcuts: the file its effect names lost the note of its writes row")
	}
}

func TestEveryBlockABuiltInPackageDeclaresIsInTheScriptThatWritesIt(t *testing.T) {
	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	blocks := 0
	for _, p := range c.Packages {
		var scripts []string
		for _, m := range p.Package.Methods {
			if m.Script != nil {
				scripts = append(scripts, m.Script.Run)
			}
		}
		for _, w := range p.Package.Writes {
			for line := range strings.Lines(w.Block) {
				blocks++
				line = strings.TrimSuffix(line, "\n")
				if !slices.ContainsFunc(scripts, func(s string) bool { return strings.Contains(s, "'"+line+"'") }) {
					t.Errorf("%s declares in %s the line %q, which no script of its methods writes", p.Package.Name, w.Path, line)
				}
			}
		}
	}
	if blocks == 0 {
		t.Fatal("no built-in package declares a block: desktop-session's is gone")
	}
}

func TestDesktopSessionDeclaresTheShellFilesItsRunWrites(t *testing.T) {
	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	p, ok := c.Package("desktop-session")
	if !ok {
		t.Fatal("no desktop-session")
	}

	got := paths(p.Package.Files(catalog.MethodSpec{}, catalog.System{OS: catalog.OSUbuntu}))

	for _, want := range []string{"~/.zshenv block", "~/.bashrc block", "~/.config/environment.d/60-station-desktop-session.conf"} {
		if !slices.Contains(got, want) {
			t.Errorf("desktop-session declares %v; want %q among them", got, want)
		}
	}
	app, _ := c.App("desktop-session")
	if !slices.ContainsFunc(app.Disk.Paths, func(s catalog.Stored) bool { return s.Path == "~/.bashrc" }) {
		t.Error("desktop-session's Disk lost ~/.bashrc: a file its install writes is a row of its disk too")
	}
}
