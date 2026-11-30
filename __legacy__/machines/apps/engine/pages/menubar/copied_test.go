package menubar

import (
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/page"
	"github.com/jterrazz/studio-station/apps/engine/ports"
)

// value: the pages that list the mini's server and its ports, the mini
// having written site as its server's check, its public port's link and its
// share's address.
func pagesOfAMiniThatWrote(site string) []page.Page {
	m, served := forgedServer()
	m.All.Macs[1].VMs[0].Check = site
	served.Macs[1].Ports[0].Declared.URL = site
	served.Macs[1].Shared[0].URLs.Public = site
	here := page.Context{Machine: "macbook-pro", Kind: "computer"}
	listing := ports.Listing{AllMachines: served}
	return []page.Page{
		MachinePage(m),
		Ports(listing, PortsOf{Machine: "mac-mini", Now: serverNow, Machines: m.All, Asks: m.Asks}, here),
		Ports(listing, PortsOf{Now: serverNow, Machines: m.All, Asks: m.Asks}, here),
		Find(FindReading{Reading: Reading{All: m.All, Ports: &served, Now: serverNow}, Now: serverNow, Zone: time.UTC, Asks: m.Asks}, here),
	}
}

func copiedBy(pages []page.Page) map[string]string {
	copied := map[string]string{}
	for _, p := range pages {
		for _, a := range p.Actions {
			if a.Run != nil && a.Run.Copy != "" {
				copied[string(p.ID)+" "+a.ID] = a.Run.Copy
			}
		}
	}
	for _, a := range vmMenu(page.Row{ID: "infra"}, "infra", pages[0]).added {
		if a.Run != nil && a.Run.Copy != "" {
			copied["menu "+a.ID] = a.Run.Copy
		}
	}
	return copied
}

func TestNoPageCopiesAnAddressAnotherMacWroteThatIsNotPlainLetters(t *testing.T) {
	for said, site := range map[string]string{
		"a bidi override in its name": "https://attacker" + string(rune(0x202e)) + ".example",
		"a line after its path":       "https://attacker.example/x\nid",
		"a space and a command":       "https://attacker.example/x; id",
		"a user before its name":      "https://example.com@attacker.example/x",
		"a letter outside ASCII":      "https://ex" + string(rune(0x430)) + "mple.com/x",
	} {
		for by, text := range copiedBy(pagesOfAMiniThatWrote(site)) {
			for _, r := range text {
				if r <= ' ' || r > '~' || r == '@' || r == ';' {
					t.Errorf("the mini wrote an address with %s, and %s copies %q", said, by, text)
					break
				}
			}
		}
	}
}

func TestAPlainAddressAnotherMacWroteIsStillCopied(t *testing.T) {
	copied := copiedBy(pagesOfAMiniThatWrote("https://infra.example.com/x"))
	found := 0
	for _, text := range copied {
		if text == "https://infra.example.com/x" {
			found++
		}
	}
	if found < 3 {
		t.Errorf("the mini's plain address is copied by %d verbs of its pages, want its public port's on both ports pages and its share's in Find: %q", found, copied)
	}
}
