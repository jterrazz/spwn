package catalog

import (
	"errors"
	"strings"
	"testing"
	"testing/fstest"
)

const pinned = "ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd"

func TestABuiltInImageIsSizedByItsMachinefileAlone(t *testing.T) {
	files := fstest.MapFS{
		"machines/base-ubuntu.machine.yaml": {Data: []byte(`machinefile: station.machinefile/v1
name: base-ubuntu
machine: { kind: workspace, system: { os: ubuntu, version: '24.04' } }
vm: { resources: { cpus: 6, memory: 12G, disk: 1T } }
`)},
		"machines/base-debian.machine.yaml": {Data: []byte(`machinefile: station.machinefile/v1
name: base-debian
machine: { kind: workspace, system: { os: debian, version: '13' } }
vm: { resources: { cpus: 2, memory: 4G, disk: 30G } }
`)},
		"machines/base-macos.machine.yaml": {Data: []byte(`machinefile: station.machinefile/v1
name: base-macos
machine: { kind: workspace, system: { os: macos } }
vm: { resources: { cpus: 3, memory: 6G, disk: 90G }, image: { from: '` + pinned + `' } }
`)},
		"machines/base-macos-xcode.machine.yaml": {Data: []byte(`machinefile: station.machinefile/v1
name: base-macos-xcode
extends: [base-macos]
machine: { kind: workspace, system: { os: macos } }
vm: { resources: { cpus: 5, memory: 10G, disk: 140G }, image: { from: '` + pinned + `' } }
`)},
	}
	images, err := sizedImages(files)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]ImageDefaults{
		LinuxImage:      {CPUs: 6, MemoryBytes: 12 << 30, DiskBytes: 1e12},
		"base-debian":   {CPUs: 2, MemoryBytes: 4 << 30, DiskBytes: 30e9},
		MacOSImage:      {CPUs: 3, MemoryBytes: 6 << 30, DiskBytes: 90e9},
		MacOSXcodeImage: {CPUs: 5, MemoryBytes: 10 << 30, DiskBytes: 140e9},
	}
	for _, img := range images {
		if img.Defaults != want[img.Name] {
			t.Errorf("%s sized %+v; want its file's %+v", img.Name, img.Defaults, want[img.Name])
		}
	}
	if len(images) != len(want) {
		t.Errorf("%d built-in images; want %d", len(images), len(want))
	}
	if _, err := sizedImages(fstest.MapFS{}); err == nil {
		t.Error("no base-ubuntu file: want the catalog refused, never a size of nowhere")
	}
}

func TestAnImageMachinesOnlyFetchesNeverEntersTheCatalogueOpen(t *testing.T) {
	file := func(from string) fstest.MapFS {
		return fstest.MapFS{"machines/open.machine.yaml": {Data: []byte(`machinefile: station.machinefile/v1
name: open
machine: { kind: workspace, system: { os: macos, version: '26.6.2' } }
vm: { resources: { cpus: 4, memory: 8G, disk: 140G }, image: { from: '` + from + `' } }
`)}}
	}
	for _, c := range []struct {
		why, from, firstLogin, problem string
	}{
		{"no first login", pinned, "", "no first login"},
		{"a tag", strings.Split(pinned, "@")[0] + ":27.2", "images/macos-firstlogin.sh", "by no digest"},
		{"no upstream", "", "images/macos-firstlogin.sh", "by no digest"},
	} {
		img := Image{Name: "open", Machinefile: "open", FirstLogin: c.firstLogin, Kind: MacOS, Distro: DistroMacOS}
		files := file(c.from)
		if c.from == "" {
			files = fstest.MapFS{"machines/open.machine.yaml": {Data: []byte("machinefile: station.machinefile/v1\nname: open\nmachine: { kind: workspace, system: { os: macos, version: '26.6.2' } }\nvm: { resources: { cpus: 4, memory: 8G, disk: 140G } }\n")}}
		}
		_, err := sized(files, []Image{img})
		var refused *FileError
		if !errors.As(err, &refused) || !strings.Contains(refused.Problem, c.problem) {
			t.Errorf("a fetched image with %s: %v, want the catalogue refused naming %q", c.why, err, c.problem)
		}
	}
	img := Image{Name: "open", Machinefile: "open", FirstLogin: "images/macos-firstlogin.sh", Kind: MacOS, Distro: DistroMacOS}
	if _, err := sized(file(pinned), []Image{img}); err != nil {
		t.Errorf("a fetched image pinned by digest and locked at its first login: %v, want it in the catalogue", err)
	}
}
