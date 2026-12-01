package core

import (
	"context"
	"encoding/json"
	"errors"
	"net"
	"path/filepath"
	"slices"
	"sync"
	"time"

	"spwn.sh/core/agent/agent"
	agentcontract "spwn.sh/core/agent/agent/contract"
	agentpage "spwn.sh/core/agent/agent/page"
	"spwn.sh/core/agent/sandbox"
	sandboxes "spwn.sh/core/agent/sandbox/contract"
	sandboxpage "spwn.sh/core/agent/sandbox/page"
	"spwn.sh/core/agent/skill"
	"spwn.sh/core/agent/team"
	teams "spwn.sh/core/agent/team/contract"
	teampage "spwn.sh/core/agent/team/page"
	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/engine/system"
	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	kernelpage "spwn.sh/core/kernel/page"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/hypervisor"
	guests "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/image"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	machinepage "spwn.sh/core/machine/machine/page"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/plugin"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/machine/setup"
	setups "spwn.sh/core/machine/setup/contract"
	"spwn.sh/core/os/project"
	projects "spwn.sh/core/os/project/contract"
	projectpage "spwn.sh/core/os/project/page"
	"spwn.sh/core/os/workflow"
	workflows "spwn.sh/core/os/workflow/contract"
	workflowpage "spwn.sh/core/os/workflow/page"
)

type (
	World        = engine.World
	GuestProgram = engine.GuestProgram
	Core         = engine.Core
	Process      = engine.Process
	Log          = engine.Log
	Computer     = engine.Computer
)

const (
	Built = engine.Built
	AMac  = engine.AMac
	NoMac = engine.NoMac
)

// invariant: this file is the only place of the repository, outside the spaces and their proofs, that names a brick
// of a space. The engine is handed the bricks here and knows none of them; a program composes the core and never
// reaches into a space. The machines are the released Spwn's, read through the door and never started, except where
// the configuration says `machines.hypervisor: tart`: there the machines are the engine's own, run by its own `tart`,
// composed only in a home that holds the owner's marker.
// An image is built from a file of the project or of the Library, its image phase carried out by the Machinefile's own apply, composed
// with the parts, on a build guest the fleet writes down as Spwn's: the parts are composed before the fleet, so a
// build reaches them once both stand.
// invariant: a machine renamed takes every row of the memory that names it: the engine's stores, by the carries the
// engine reaches the fleet with, then the stores of the spaces, by their own: the plugins' installs. The images and
// the name of this Mac name no machine, and a machine's own record the fleet moves itself.
func Carried(reach engine.Reach) []record.Carry {
	return append(slices.Clone(reach.Carries), plugin.Carried)
}

func spaced() engine.Spaces {
	var builds struct {
		bake    func(ctx context.Context, machine, file string) error
		recipes func(ctx context.Context, file string) (map[string]json.RawMessage, error)
	}
	return engine.Spaces{
		Stores:   []record.Store{machine.Store, image.Store, plugin.Store, setup.Store},
		Sections: []configuration.Section{machine.Section},
		Parts: func(given engine.Given) []extension.Extension {
			root := rooted(given.Made)
			settings := setting.Compose(given.Files, given.Effects)
			plugins := plugin.Compose(plugin.Given{Plugin: given.Plugin, Plugins: given.Plugins, Shelf: given.Shelf, Root: root, Escalates: system.Escalates, Confine: system.Confined})
			keys := slices.Concat(given.Keys, plugins.Keys, settings.Keys, []extension.Key{image.KeyOf(installer(plugins.Keys))})
			files := machinefile.Compose(given.Files, keys, root)
			builds.bake, builds.recipes = machinefile.Baked(given.Files, given.Machinefile, keys, root, given.Open(files)), machinefile.Resolved(given.Files, given.Machinefile)
			return []extension.Extension{
				overview.Compose(given.Needs, given.Briefs),
				settings,
				files,
				plugins,
			}
		},
		Declared: func(given engine.Given) engine.Declared {
			return machinefile.Declared(given.Files, given.Open(machinefile.Compose(given.Files, nil, nil)))
		},
		Calls: func(given engine.Given) []call.Handler {
			return append(project.Compose(given.Files, handed{agent.Kept(given.Files)}), setup.Compose(setup.Given{Shelf: given.Shelf, Home: given.Home, Data: given.Data, Open: system.Folder})...)
		},
		Fleet: func(reach engine.Reach) (engine.Fleet, error) {
			shown := make([]machines.Page, len(reach.Pages))
			for i, given := range reach.Pages {
				shown[i] = machines.Page{ID: given.ID, Title: given.Title, Icon: given.Icon, Order: given.Order, Pattern: given.Pattern, Call: given.Call, Code: given.Code}
			}
			fleet, images := machine.Replaced(system.Programs(), system.Installs(), opened(reach.Home), reach.Variable, shown, onAMac(reach.Computer), reach.ProvedSSH), image.Released()
			if machine.Composes(reach.Values[machine.Section.Name]) {
				if err := machine.Allowed(context.Background(), homed(reach.Home)); err != nil {
					return engine.Fleet{}, err
				}
				held := machine.Beside(system.Programs(), system.Installs(), opened(reach.Home), reach.Variable)
				open := held.Over(opener(reach.Data))
				fleet = machine.Own(open, reach.Shelf, reach.Now, shown, system.Guest, homed(reach.Home), image.Locks(reach.Shelf), reach.Own, dialed(reach.Own, reach.Sign), shipped(reach.Guests), spelled(reach)).Carrying(Carried(reach)).Following(reach.Renamed).Reaching(reach.Project)
				images = image.Own(open, reach.Shelf, reach.Now, image.Builds{Mark: fleet.Mark, Unmark: fleet.Unmark, Bake: builds.bake, Seal: fleet.Seal, Held: held.Holds}, builds.recipes)
			}
			shows := &call.Router{}
			shows.List(fleet.Calls...)
			return engine.Fleet{
				Calls: slices.Concat(fleet.Calls, images, machine.MacCalls(paired(reach))),
				Names: fleet.Names,
				Place: func(ctx context.Context, name string) (kernelpage.Document, error) {
					detail, err := call.Ask(ctx, shows, machines.Read, machines.NameInput{Name: name})
					if err != nil {
						return kernelpage.Document{}, err
					}
					return machinepage.Place(detail), nil
				},
				Find: func(ctx context.Context, name string) error {
					return said(name, fleet.Find(ctx, name))
				},
				Run: func(ctx context.Context, name string, command []string) (string, int, error) {
					ran, err := fleet.Run(ctx, name, command)
					return ran.Output, ran.Exit, said(name, err)
				},
				Stop: func(ctx context.Context, name string) (bool, error) {
					stopped, err := fleet.Stop(ctx, name)
					return stopped, said(name, err)
				},
				Made:     fleet.Made,
				Pinned:   fleet.Pinned,
				Spell:    fleet.Spell,
				Unled:    fleet.Unled,
				Released: fleet.Holds,
				Refuses:  machine.ReleasedOwns,
			}, nil
		},
		Mac:      system.Programs(),
		Root:     rooted,
		Released: machine.Released,
		Here:     func(shelf record.Shelf) host.Here { return setup.Here(shelf) },
		Lists: []engine.List{
			{ID: "agents", Title: "Agents", Mark: "agent", Group: "Workforce", Order: 1, Space: extension.AgentSpace, Pattern: extension.Listing, Answer: asked(agentcontract.List, agentcontract.ListInput{}), Blocks: agentpage.Agents},
			{ID: "teams", Title: "Teams", Mark: "team", Group: "Workforce", Order: 2, Space: extension.AgentSpace, Pattern: extension.Listing, Answer: asked(teams.List, teams.ListInput{}), Blocks: teampage.Teams},
			{ID: "sandboxes", Title: "Sandboxes", Mark: "globe", Group: "Workforce", Order: 3, Space: extension.AgentSpace, Pattern: extension.Listing, Answer: asked(sandboxes.List, sandboxes.ListInput{}), Blocks: sandboxpage.Sandboxes},
			{ID: "projects", Title: "Projects", Mark: "folder", Group: "Work", Order: 2, Space: extension.OSSpace, Pattern: extension.Listing, Answer: asked(projects.List, projects.None{}), Blocks: projectpage.Projects},
			{ID: "workflows", Title: "Workflows", Mark: "flow", Group: "Work", Order: 3, Space: extension.OSSpace, Pattern: extension.Listing, Answer: asked(workflows.List, workflows.ListInput{}), Blocks: workflowpage.Workflows},
		},
	}
}

// invariant: a list of a space is answered by the call of its brick, asked as any brick asks another, with the input
// that names nothing: the project of the folder the engine runs in, on This Mac. The lists and their groups are the
// trees of `app/specs/trees/`.
func asked[In, Out any](declared call.Declaration[In, Out], in In) func(ctx context.Context, peers *call.Router) (any, error) {
	return func(ctx context.Context, peers *call.Router) (any, error) {
		return call.Ask(ctx, peers, declared, in)
	}
}

// invariant: what an image bakes is installed by the key the plugin brick gives, `plugins`, through its own path and
// record; a brick that gives none leaves a bake with no key, which the key `vm` refuses.
func installer(keys []extension.Key) extension.Key {
	at := slices.IndexFunc(keys, func(key extension.Key) bool { return key.Name == "plugins" })
	if at < 0 {
		return extension.Key{}
	}
	return keys[at]
}

// invariant: this computer is a Mac where the world of the engine says so, whatever system it runs on, and where it
// says nothing, exactly where the program was built for macOS.
func onAMac(computer Computer) bool {
	switch computer {
	case AMac:
		return true
	case NoMac:
		return false
	default:
		return machine.BuiltForAMac
	}
}

// invariant: the engine's own hypervisor is opened once, at the first call that needs it, on the engine's own folder
// of data and its own `tart`, placed there first when nothing stands at its place; a hypervisor that could not be
// opened is asked again at the next call.
func opener(data string) func(ctx context.Context) (guests.Hypervisor, error) {
	var (
		mu     sync.Mutex
		opened guests.Hypervisor
	)
	return func(ctx context.Context) (guests.Hypervisor, error) {
		mu.Lock()
		defer mu.Unlock()
		if opened != nil {
			return opened, nil
		}
		files, err := system.Folder(data)
		if err != nil {
			return nil, err
		}
		composed, err := hypervisor.Tart(ctx, system.Programs(), system.Installs(), files, data)
		if err != nil {
			return nil, err
		}
		opened = composed
		return opened, nil
	}
}

// value: the whole path of the home the engine opened, the one place the released command line is read from.
func opened(home func(ctx context.Context) (engine.Home, error)) func(ctx context.Context) (string, error) {
	return func(ctx context.Context) (string, error) {
		if home == nil {
			return "", errors.New("the engine opened no home")
		}
		held, err := home(ctx)
		return held.Path, err
	}
}

// value: the user every machine Spwn made is reached as.
const guestUser = "admin"

// invariant: a machine's own sshd is dialed by the link alone, as `admin`, signing with this Mac's device key, the
// one key that identifies this Mac, and nothing else: no agent, no other key, and only under the print of the host
// key pinned for it. A Mac with no device key signs nothing, so it dials nothing.
func dialed(own func(ctx context.Context) (string, error), sign func(ctx context.Context, message []byte) (string, []byte, error)) func(ctx context.Context, address, fingerprint string) (machine.Shell, error) {
	if own == nil || sign == nil {
		return nil
	}
	guest := link.Compose(link.Given{Own: own, Sign: sign})
	return func(ctx context.Context, address, fingerprint string) (machine.Shell, error) {
		reached, err := guest.ReachGuest(ctx, net.JoinHostPort(address, "22"), guestUser, fingerprint)
		if err != nil {
			return nil, err
		}
		return shell{reached}, nil
	}
}

// invariant: a paired Mac is the one this Mac's book holds under the name; the link names no address of a paired Mac
// yet, nor its hardware address, nor whether its engine answers, so an unlock and a wake are refused as unaddressed,
// and a told wake tells nothing, until the link's door opens on the network. A told wake tells through the engine's
// notices; its pre-boot known hosts lie in the folder of the program's state.
func paired(reach engine.Reach) machine.Macs {
	return machine.Macs{
		Mac: func(ctx context.Context, name string) (machine.Paired, bool, error) {
			found, err := reach.Paired(ctx, name)
			return machine.Paired{}, found, err
		},
		Answers: func(context.Context, string) bool { return false },
		Tell:    reach.Tell,
		Known:   filepath.Join(reach.State, "ssh"),
		Look: func(ctx context.Context) bool {
			select {
			case <-ctx.Done():
				return false
			case <-time.After(10 * time.Second):
				return true
			}
		},
		Within: time.Hour,
	}
}

// invariant: the owner's ssh reaches the machines of this Mac through files Spwn keeps in the folder of the program's
// state, opened by its path each time they are written, since the engine makes that folder as it opens, and through
// one block led in his ssh configuration, written as a setting writes its block, so every byte of his stays; with no
// state folder or no program to carry a session, it reaches none.
func spelled(reach engine.Reach) *machine.SSH {
	if reach.State == "" || reach.Self == "" {
		return nil
	}
	lead, unlead := setting.Lead("ssh", "include", "#")
	state := func() (systemcontract.Files, error) { return system.Folder(reach.State) }
	return &machine.SSH{State: state, Path: reach.State, Program: reach.Self, Own: reach.Own, Lead: lead, Unlead: unlead}
}

// value: the systems of a machine, by the name Go gives the system of a guest, and the one architecture a guest of
// this Mac runs: the hypervisor runs a guest of the Mac's own, Apple silicon.
var (
	systems   = map[string]string{"darwin": "macos", "linux": "linux"}
	guestArch = "arm64"
)

// invariant: a machine is kept at the program this build ships for its system and the architecture of a guest, and
// that program answers this build's version; a program for another architecture, or a system no machine runs, is
// never written into one.
func shipped(guests []GuestProgram) map[string]machine.Program {
	programs := map[string]machine.Program{}
	for _, guest := range guests {
		if name, known := systems[guest.OS]; known && guest.Arch == guestArch {
			programs[name] = machine.Program{Bytes: guest.Bytes, Version: configuration.Version}
		}
	}
	return programs
}

// value: the most a command run in a machine through its sshd is kept of, on each stream.
const shellMost = 1 << 20

// value: a guest's sshd as the link dialed it, read as the machine brick reads one.
type shell struct{ *link.Shell }

func (s shell) Run(ctx context.Context, words []string, input []byte) (machine.Said, error) {
	ran, err := s.Shell.Run(ctx, words, input, shellMost)
	return machine.Said{Output: ran.Output, Errors: ran.Errors, Exit: ran.Exit}, err
}

// invariant: the home a machine shares folders of is the one the engine opened, its one opening, whose door reaches
// nothing past it and follows no link, with the account's own home beside it; a home the engine could not open shares
// nothing.
func homed(opened func(ctx context.Context) (engine.Home, error)) func(ctx context.Context) (machine.Home, error) {
	return func(ctx context.Context) (machine.Home, error) {
		if opened == nil {
			return machine.Home{}, machines.BadMount.Of("the home")
		}
		home, err := opened(ctx)
		if err != nil {
			return machine.Home{}, machines.BadMount.Because("the home", err)
		}
		return machine.Home{Path: home.Path, Files: home.Files, Account: home.Account}, nil
	}
}

// value: the program that asks the owner for the rights of an administrator on This Mac: none, while no face draws
// its question.
const askpass = ""

// value: whether a plan with an admin step can run on This Mac, so that a child of one may have been killed holding
// sudo's ticket; while none can, the engine has no ticket to give back, and runs no `sudo` at its start.
const RootOnThisMac = askpass != ""

// invariant: root is reached through the one port of `core/engine/system`. This Mac is a host: no face draws its
// question yet, so every plan with an admin step is refused there before anything runs. Every other machine is a
// guest; whether Spwn made it is read from the record the engine of this Mac wrote when it made it, never from the
// guest, and a record that cannot be read says Spwn did not.
func rooted(made func(ctx context.Context, name string) (bool, error)) func(ctx context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
	return func(ctx context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
		if machine.Name() == extension.ThisMac {
			return system.Host(askpass), nil
		}
		spwns, err := made(ctx, machine.Name())
		if err != nil {
			return nil, err
		}
		return system.Guest(machine.Name(), spwns, func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
			ran, err := machine.Run(ctx, argv...)
			return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
		}), nil
	}
}

// invariant: the core is the engine with the bricks of the spaces standing on it; it holds whatever extensions it
// is handed, none by name, and the empty list included.
func Compose(world World, extensions ...extension.Extension) (Core, error) {
	return engine.Compose(world, spaced(), extensions...)
}

// value: a refusal a face answers by asking the person at its terminal one input of the call that refused, then
// asking the call again with it: the call, the mode it refused with, and the input, by its name.
type Question struct {
	Call    string
	Refused failure.Mode
	Input   string
}

// value: the questions a face may ask a person, named here since this file alone names the bricks of the spaces:
// `init` on a Mac that has no name asks its name, as `core/machine/setup` says.
var Questions = []Question{{Call: setups.InitOf.Name, Refused: setups.Unnamed, Input: "name"}}

// invariant: the same core, with the configuration and the time read from where a proof says.
func Over(source engine.Configuration, clock engine.Clock, world World, extensions ...extension.Extension) (Core, error) {
	return engine.Over(source, clock, world, spaced(), extensions...)
}

// value: the agents of a project as the agent brick reads and makes them, handed to the project brick in its words:
// the project renders and counts what it is handed, and never reads how the agents are laid out.
type handed struct {
	agents agent.Projects
}

func (h handed) Agents(ctx context.Context, folder string) (projects.Kept, error) {
	kept, err := h.agents.Agents(ctx, folder)
	if err != nil {
		return projects.Kept{}, err
	}
	said := projects.Kept{Folder: kept.Folder, Agents: make([]projects.Agent, len(kept.Prompts))}
	for i, prompt := range kept.Prompts {
		said.Agents[i] = projects.Agent{Name: prompt.Name, File: prompt.File, Prompt: prompt.Path, Says: prompt.Bytes, Holds: prompt.Holds}
	}
	return said, nil
}

func (h handed) Start(ctx context.Context, folder, name, harness string) error {
	return h.agents.Start(ctx, folder, name, harness)
}

func (h handed) Starting(folder, name string) []string {
	return h.agents.Starting(folder, name)
}

// value: the calls of the Agent space, which asks the Machine space through the calls the core answers, and keeps
// the agents, the skills and the teams as files, through the door, in yours, the folder the Library the program
// composed keeps the owner's own files in; an agent made from another is read through that Library. Whose they are,
// and where a project named keeps its own, is asked of the project brick: the project's, when the folder is one, and
// the owner's own Library's when it is none. The project brick never asks the agents' calls: what it knows of the
// agents it is handed as it is composed, above. Every call of the space joins the peers: the teams ask the agents'
// who belongs to each, the sandboxes and the workflows whether an agent they name is one, a workflow's run places its
// agent through `agents.start`, and the engine reads the lists of the space through them. The sandboxes ask the fleet
// whether the machine `--on` names is one. A call of the space that says it acts is refused on a machine the released
// Spwn holds, as a call of a part is, so a workflow's run places nothing there either.
func Agents(composed Core, library agent.Library, yours string) []call.Handler {
	where := func(ctx context.Context, project string) (string, string, bool, error) {
		shown, err := call.Ask(ctx, composed.Peers, projects.Show, projects.Named{Project: project})
		var known *failure.Error
		if errors.As(err, &known) && (known.Mode.Code == projects.NoProject.Code || known.Mode.Code == projects.UnknownProject.Code) {
			return "", "", false, nil
		}
		return shown.Name, shown.Folder, err == nil, err
	}
	whose := func(ctx context.Context) (string, error) {
		name, _, _, err := where(ctx, "")
		return name, err
	}
	agents := host.Beside(composed.Holds, agent.Compose(composed.Peers, yours, system.Folder, library, where)...)
	composed.Peers.List(agents...)
	known := func(ctx context.Context, name string) (bool, error) {
		_, err := call.Ask(ctx, composed.Peers, agentcontract.Show, agentcontract.AgentInput{Agent: name})
		var said *failure.Error
		if errors.As(err, &said) && (said.Mode.Code == agentcontract.NotFound.Code || said.Mode.Code == agentcontract.BadName.Code) {
			return false, nil
		}
		return err == nil, err
	}
	place := func(ctx context.Context, name, machine string) error {
		_, err := call.Ask(ctx, composed.Peers, agentcontract.Place, agentcontract.PlaceInput{Agent: name, Machine: machine})
		return err
	}
	there := func(ctx context.Context, machine string) (bool, error) {
		fleet, err := call.Ask(ctx, composed.Peers, machines.List, machines.FleetInput{})
		if err != nil {
			return false, err
		}
		return slices.ContainsFunc(fleet.Machines, func(m machines.Machine) bool { return m.Name == machine }), nil
	}
	rest := host.Beside(composed.Holds, slices.Concat(skill.Compose(yours, system.Folder, whose), team.Compose(composed.Peers, yours, system.Folder, whose), sandbox.Compose(yours, system.Folder, whose, known, there), workflow.Compose(yours, system.Folder, whose, known, place))...)
	composed.Peers.List(rest...)
	return slices.Concat(agents, rest)
}

// invariant: a machine that is not there, or cannot be reached, is said in the words of the API, whichever brick
// was asked; one the released Spwn still runs is refused in the words of its brick.
func said(name string, err error) error {
	var known *failure.Error
	switch {
	case err == nil:
		return nil
	case errors.As(err, &known) && (known.Mode.Code == machines.NoMachine.Code || known.Mode.Code == machines.BadName.Code):
		return host.NoMachine.Of(name)
	case errors.As(err, &known) && known.Mode.Code == machines.Released.Code:
		return known
	}
	return host.Unreachable.Because(name, err)
}
