package calls

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/permissions"

	"github.com/jterrazz/studio-station/apps/engine/images"
	imagescontract "github.com/jterrazz/studio-station/apps/engine/images/contract"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/guide"
	"github.com/jterrazz/studio-station/apps/engine/core/journal"
	"github.com/jterrazz/studio-station/apps/engine/core/secret"
	"github.com/jterrazz/studio-station/apps/engine/core/store"
	"github.com/jterrazz/studio-station/apps/engine/engine"
)

var (
	ServerNeedsNameRule = &model.KindRuleError{Why: "a server needs a name", Fix: "station machines create <name> --server"}
	CheckForServersRule = &model.KindRuleError{Why: "a health check is for servers", Fix: "station machines create <name> --server --check <url>"}
	ServerBridgedRule   = &model.KindRuleError{Why: "a server stays behind its Mac: --network bridged is for macOS workspaces", Fix: "share its ports instead: station ports share"}
)

func validCheck(check string) bool {
	// invariant: a check is an http(s) URL with a host, or host:port with a
	// port number (SPEC §7.2).
	if rest, ok := strings.CutPrefix(check, "https://"); ok {
		return rest != "" && !strings.HasPrefix(rest, "/")
	}
	if rest, ok := strings.CutPrefix(check, "http://"); ok {
		return rest != "" && !strings.HasPrefix(rest, "/")
	}
	mac, port, ok := strings.Cut(check, ":")
	n, err := strconv.Atoi(port)
	return ok && mac != "" && err == nil && n > 0 && n < 65536
}

// invariant: the image of that name; else the image a Machinefile of that
// name is built into, set up by the first boot of the built-in image of its
// system. A Machinefile of a system station builds no image for is made of
// the image station only fetches, under that image's own name, and only
// when the file's `vm.image.from` is that image's pinned digest: a VM's
// record then names a built-in, so what locks it never reads the owner's
// file, and a file that names any other disk has no image.
func (s *Machinist) imageOf(ctx context.Context, name string) (catalog.Image, bool) {
	for _, img := range s.o.Images {
		if img.Name == name {
			return img, true
		}
	}
	if s.o.Templates == nil {
		return catalog.Image{}, false
	}
	t, err := s.o.Templates.Template(ctx, name)
	if err != nil || t.Server {
		return catalog.Image{}, false
	}
	cat := catalog.Catalog{Images: s.o.Images}
	img, ok := cat.RecipeFor(t.OS)
	if !ok {
		return cat.FetchedFrom(t.From)
	}
	img.Name, img.Machinefile = t.Name, t.Name
	return img, true
}

func (s *Machinist) unknownImage(ctx context.Context, name string) error {
	unknown := &model.UnknownImageError{Image: name}
	if s.o.Templates == nil {
		return unknown
	}
	if t, err := s.o.Templates.Template(ctx, name); err == nil {
		if base, ok := (catalog.Catalog{Images: s.o.Images}).FetchedFor(t.OS); ok {
			unknown.Extends = base.Name
		}
	}
	return unknown
}

// invariant: a create from a Machinefile makes the image named after it,
// or the fetched image its pin names where station builds none for its
// system, and takes what its vm says of how the workspace runs wherever the
// request says nothing; a server's Machinefile is refused, station
// setting nothing up in a server.
func (s *Machinist) fromTemplate(ctx context.Context, r model.CreateRequest) (model.CreateRequest, *model.Template, error) {
	if r.From == "" {
		return r, nil, nil
	}
	if s.o.Templates == nil {
		return r, nil, &model.UnknownImageError{Image: r.From}
	}
	t, err := s.o.Templates.Template(ctx, r.From)
	switch {
	case err != nil:
		return r, nil, err
	case t.Server || r.Server:
		return r, nil, &model.ServerTemplateError{Name: t.Name}
	}
	r.Image = t.Name
	if t.OneVM {
		r.Name = cmp.Or(r.Name, t.Name)
	}
	r.Lifetime = cmp.Or(r.Lifetime, t.Lifetime)
	r.Network = cmp.Or(r.Network, t.Network)
	r.Size.CPUs = cmp.Or(r.Size.CPUs, t.Size.CPUs)
	r.Size.MemoryBytes = cmp.Or(r.Size.MemoryBytes, t.Size.MemoryBytes)
	r.Size.DiskBytes = cmp.Or(r.Size.DiskBytes, t.Size.DiskBytes)
	return r, &t, nil
}

// invariant: a workspace is named apart from every Machinefile its
// template's chain reads, so its own changes are its alone: the name asked
// is judged before anything else of the create, the one chosen once
// chosen. A fleet's machine file is one machine (ADR-109 §3): the VM made
// from it bears its name, its own changes and the file's overlay one file,
// and no other name is made from it.
func apart(name string, t *model.Template) error {
	switch {
	case t == nil:
		return nil
	case t.OneVM && name != "" && name != t.Name:
		return &model.OneVMNameError{Name: name, Template: t.Name}
	case t.OneVM && name == t.Name:
		return nil
	case slices.Contains(t.Chain, name):
		return &model.TemplateNameError{Name: name, Template: t.Name}
	}
	return nil
}

func networkFor(img catalog.Image, asked catalog.Network) (catalog.Network, error) {
	switch asked {
	case "", catalog.NetworkNAT:
		return catalog.NetworkNAT, nil
	case catalog.NetworkBridged:
		if img.Kind != catalog.MacOS {
			return asked, &model.BadNetworkError{Value: string(asked), Bridge: true}
		}
		return catalog.NetworkBridged, nil
	default:
		return asked, &model.BadNetworkError{Value: string(asked)}
	}
}

func (s *Machinist) CheckCreate(ctx context.Context, r model.CreateRequest) (model.CreateRequest, error) {
	if err := s.CheckMac(); err != nil {
		return r, err
	}
	r, t, err := s.fromTemplate(ctx, r)
	if err != nil {
		return r, err
	}
	if named := apart(r.Name, t); named != nil {
		return r, named
	}
	if r, _, err = s.checkCreate(ctx, r); err != nil {
		return r, err
	}
	if named := apart(r.Name, t); named != nil {
		return r, named
	}
	if err := s.built(ctx, r.Image, t); err != nil {
		return r, err
	}
	return r, s.engineUp(ctx, false)
}

// invariant: every refusal of a create that needs no built image, the
// memory's included, so a create the Mac has no room for is refused before
// its image is built; with the names the fleet holds, which the create's
// claim judges again with This Mac's records as they are then.
func (s *Machinist) checkCreate(ctx context.Context, r model.CreateRequest) (model.CreateRequest, claims, error) {
	server := r.Server
	switch {
	case server:
		r.Lifetime = model.AlwaysOn
	case r.Lifetime == "":
		r.Lifetime = model.Ephemeral
	case r.Lifetime != model.Ephemeral && r.Lifetime != model.Persistent:
		return r, claims{}, &model.BadLifetimeError{Value: string(r.Lifetime)}
	}
	switch {
	case server && r.Name == "":
		return r, claims{}, ServerNeedsNameRule
	case server && r.Network == catalog.NetworkBridged:
		return r, claims{}, ServerBridgedRule
	case !server && r.Check != "":
		return r, claims{}, CheckForServersRule
	case r.Check != "" && !validCheck(r.Check):
		return r, claims{}, &model.BadCheckError{Value: r.Check}
	case r.Creator != "" && !call.Session(r.Creator):
		return r, claims{}, &model.BadCreatorError{Session: r.Creator}
	case !validPurpose(r.Purpose):
		return r, claims{}, &model.BadPurposeError{Purpose: r.Purpose}
	case secret.Shaped(r.Purpose):
		return r, claims{}, &model.BadPurposeError{Secret: true}
	}
	img, ok := s.imageOf(ctx, r.Image)
	if !ok {
		return r, claims{}, s.unknownImage(ctx, r.Image)
	}
	r.Image = img.Name
	r.Size = unaskedSize(img, server, r.Size)
	if r.Size.MemoryBytes < model.MinMemoryBytes {
		return r, claims{}, &model.TooLittleMemoryError{AskedBytes: r.Size.MemoryBytes}
	}
	if floor := img.Defaults.DiskBytes; !server && img.Recipe == "" && r.Size.DiskBytes < floor {
		return r, claims{}, &model.TooLittleDiskError{Image: img.Name, AskedBytes: r.Size.DiskBytes, FloorBytes: floor}
	}
	network, err := networkFor(img, r.Network)
	if err != nil {
		return r, claims{}, err
	}
	r.Network = network
	if r.Name != "" && !validName(r.Name) {
		return r, claims{}, &model.BadNameError{Name: r.Name}
	}
	if _, err = s.engine.Version(ctx); err != nil {
		return r, claims{}, &model.NoEngineError{Hypervisor: s.engine.Name(), Package: s.engine.Package(), Cause: err}
	}
	held, err := s.claims(ctx)
	if err != nil {
		return r, claims{}, err
	}
	switch {
	case r.Name == "":
		r.Name = allocateName(string(img.Kind), held)
	case !held.free(r.Name):
		return r, claims{}, held.taken(r.Name)
	}
	if c, ok := s.capacity(ctx); ok && !model.Fits(r.Size, c) {
		return r, claims{}, &model.TooBigError{Mac: s.ThisMacName(), AskedGB: int(r.Size.MemoryBytes >> 30), LeftGB: int(c.Free >> 30)}
	}
	return r, held, nil
}

// value: the size a create makes: each part asked, else the image's
// default, a server's own when it is one.
func unaskedSize(img catalog.Image, server bool, asked model.Resources) model.Resources {
	size := model.Resources{CPUs: img.Defaults.CPUs, MemoryBytes: img.Defaults.MemoryBytes, DiskBytes: img.Defaults.DiskBytes}
	if server {
		size = model.ServerSize()
	}
	return model.Resources{
		CPUs:        cmp.Or(asked.CPUs, size.CPUs),
		MemoryBytes: cmp.Or(asked.MemoryBytes, size.MemoryBytes),
		DiskBytes:   cmp.Or(asked.DiskBytes, size.DiskBytes),
	}
}

func (s *Machinist) Unasked(ctx context.Context, from string) (model.Unasked, error) {
	// value: what a create of a workspace from that machine file makes
	// when asked nothing else, its name aside: its file, image, size and
	// lifetime; the built-in Linux image whose own file it is, which a
	// server may be made of.
	r, _, err := s.fromTemplate(ctx, model.CreateRequest{From: cmp.Or(from, catalog.LinuxImage)})
	if err != nil {
		return model.Unasked{}, err
	}
	img, ok := s.imageOf(ctx, r.Image)
	if !ok {
		return model.Unasked{}, s.unknownImage(ctx, r.Image)
	}
	r.Image, r.Lifetime = img.Name, cmp.Or(r.Lifetime, model.Ephemeral)
	r.Size = unaskedSize(img, false, r.Size)
	out := model.Unasked{Request: r, Kind: img.Kind}
	for _, builtin := range s.o.Images {
		if builtin.Name == img.Name && builtin.Machinefile == r.From && builtin.Kind == catalog.Linux {
			out.Builtin = builtin.Name
		}
	}
	return out, nil
}

func (s *Machinist) NameFor(kind catalog.MachineKind, f model.AllMachines) (string, error) {
	// value: the name a create of that kind takes unasked over the fleet
	// as read.
	held, err := s.claimsOf(f)
	if err != nil {
		return "", err
	}
	return allocateName(string(kind), held), nil
}

// value: refuses an image not built on this Mac, in its name.
func (s *Machinist) built(ctx context.Context, image string, t *model.Template) error {
	_, version, _, upstream, err := s.img.Latest(ctx, image)
	if unbuilt := new(model.NoImageError); errors.As(err, &unbuilt) {
		return &model.NoImageError{Image: unbuilt.Image, Mac: s.ThisMacName(), Fetched: unbuilt.Fetched}
	}
	if err != nil {
		return err
	}
	return s.fetchedAsPinned(image, version, upstream, t)
}

// invariant: a Machinefile made of an image station only fetches is made of
// the disk its pin names: the version this Mac holds is cloned for it only
// when its record's upstream is that pin, so a version fetched under
// another pin is refused, never cloned under the file's.
func (s *Machinist) fetchedAsPinned(image, version, upstream string, t *model.Template) error {
	if t == nil {
		return nil
	}
	cat := catalog.Catalog{Images: s.o.Images}
	if img, ok := cat.Image(image); !ok || !cat.FetchedOnly(image) || img.Upstream == upstream {
		return nil
	}
	return &model.OtherDiskError{Image: image, Mac: s.ThisMacName(), Version: version}
}

func (s *Machinist) EngineUp(ctx context.Context) error { return s.engineUp(ctx, true) }

func (s *Machinist) engineUp(ctx context.Context, start bool) error {
	// invariant: the engine comes to a Mac with its hypervisor the first
	// time a call needs it: an engine that does not answer and whose job was
	// never installed is installed and started here, then asked again; an
	// engine the owner stopped stays stopped, refused with its start. A
	// check that does not start it (create's, before its questions) lets
	// such an engine through: the create itself starts it.
	if s.engineAPI == nil {
		return &model.EngineDownError{Mac: s.ThisMacName(), Installed: s.engineInstalled()}
	}
	_, err := s.engineAPI.Hello(ctx)
	if !errors.Is(err, model.ErrEngineDown) {
		return err
	}
	installed := s.engineInstalled()
	if installed || s.o.StartEngine == nil || !s.engine.Installed() {
		return &model.EngineDownError{Mac: s.ThisMacName(), Installed: installed}
	}
	if !start {
		return nil
	}
	if err := s.o.StartEngine(ctx); err != nil {
		return err
	}
	if _, err := s.engineAPI.Hello(ctx); err != nil {
		if errors.Is(err, model.ErrEngineDown) {
			return &model.EngineDownError{Mac: s.ThisMacName(), Installed: true}
		}
		return err
	}
	return nil
}

// value: every Mac's name All machines and the preferences hold, This
// Mac's VMs with the Mac they are on, by the Name machines.list gives it,
// and apart, every VM's name another Mac holds or was last seen holding.
func (s *Machinist) claims(ctx context.Context) (claims, error) {
	allMachines, err := s.AllMachines(ctx, false)
	if err != nil {
		return claims{}, err
	}
	return s.claimsOf(allMachines)
}

func (s *Machinist) claimsOf(allMachines model.AllMachines) (claims, error) {
	c := claims{held: map[string]claim{}, on: map[string]string{}, elsewhere: map[string]bool{}}
	for _, h := range allMachines.Macs {
		c.held[h.Name] = claimMac
		for _, vm := range h.VMs {
			if !h.ThisMac {
				c.elsewhere[vm.Name] = true
				continue
			}
			c.held[vm.Name], c.on[vm.Name] = claimVM, h.Name
		}
	}
	cfg, err := s.prefs()
	if err != nil {
		return claims{}, err
	}
	for name, h := range cfg.Macs {
		c.held[name] = claimMac
		// invariant: a Mac answers to its short name too (lookup), so a VM
		// never takes one: the bare name would then name both.
		if short, cut := strings.CutPrefix(name, s.o.User+"-"); cut && s.o.User != "" && short != "" && c.held[short] == unclaimed {
			c.held[short], c.on[short] = claimMac, name
		}
		// invariant: a VM a silent Mac was last seen holding keeps its name
		// from an unasked create, its kind told or not: the list leaves out
		// one with no kind.
		for _, vm := range h.VMs {
			c.elsewhere[vm.Name] = true
		}
	}
	return c, nil
}

// value: this Mac's capacity; unknown when the Mac does not say what it has.
func (s *Machinist) capacity(ctx context.Context) (model.Capacity, bool) {
	_, live := s.engineView(ctx)
	vms, _ := s.vms(ctx, "", live)
	return model.CapacityOf(model.MacView{Hardware: s.hardware(ctx), VMs: vms})
}

// invariant: a create's record lands by a claim of This Mac's records, so
// two creates of any processes of this Mac never both take the memory or
// the name one of them was judged for: the claim judges the name and the
// memory again from the records as they are then, the names the fleet
// held and what the Mac and its engine said read before it, so no other
// Mac nor the engine is waited for while the records are held. A name the
// create chose is chosen again there.
func (s *Machinist) claim(ctx context.Context, asked string, r *model.CreateRequest, img catalog.Image, others claims, rec *model.VMRecord) error {
	hardware, disks := s.hardware(ctx), s.disks(ctx)
	_, live := s.engineView(ctx)
	var refused error
	err := s.recs.Claim(ctx, func(records []model.Record) (model.Record, error) {
		held := others.with(s.ThisMacName(), records)
		switch {
		case asked == "":
			r.Name = allocateName(string(img.Kind), held)
		case !held.free(asked):
			refused = held.taken(asked)
			return model.Record{}, refused
		}
		vms := s.vmsOf("", records, disks, live)
		if c, ok := model.CapacityOf(model.MacView{Hardware: hardware, VMs: vms}); ok && !model.Fits(r.Size, c) {
			refused = &model.TooBigError{Mac: s.ThisMacName(), AskedGB: int(r.Size.MemoryBytes >> 30), LeftGB: int(c.Free >> 30)}
			return model.Record{}, refused
		}
		rec.Name = r.Name
		return storedOf(*rec), nil
	})
	switch {
	case refused != nil:
		return refused
	case err != nil && ctx.Err() == nil:
		return &model.CreateFailedError{Name: r.Name, Step: "the record", Cause: err}
	}
	return err
}

// value: the process this create runs in; nil when it cannot say, which
// no reader reads as running.
func (s *Machinist) self() *model.Process {
	if s.o.Processes == nil {
		return nil
	}
	p, err := s.o.Processes.Self()
	if err != nil {
		return nil
	}
	return &p
}

func (s *Machinist) runs(p *model.Process) bool {
	return p != nil && s.o.Processes != nil && s.o.Processes.Runs(*p)
}

func (s *Machinist) Create(ctx context.Context, r model.CreateRequest, build ImageBuild, progress func(model.Step)) (model.Created, error) {
	// invariant: a create that returns, made, failed or interrupted, settles
	// its birth as create says; one cut by a panic never returned, so its
	// birth stays at the step it reached with no owner left, and its VM
	// reads half made, never made: the owner deletes or starts it.
	made := &made{}
	defer s.settle(made)
	created, err := s.create(ctx, r, build, progress, made)
	made.ended = true
	return created, err
}

func (s *Machinist) settle(m *made) {
	switch {
	case !m.record || m.undone || m.failed:
	case m.ended:
		_ = s.writeBirth(m.name, func(stored *model.Record) { stored.Birth, stored.Owner = nil, nil })
	default:
		_ = s.writeBirth(m.name, func(stored *model.Record) { stored.Owner = nil })
	}
}

func (s *Machinist) create(ctx context.Context, r model.CreateRequest, build ImageBuild, progress func(model.Step), made *made) (model.Created, error) {
	// invariant: a failure before the first run, the image's build
	// included, rolls every made thing back, its record too, and from the
	// first run on the VM is kept, with what failed; the ports its env
	// names are reserved by its Mac's engine at that run, and read back
	// once it answers.
	journal.Mark(ctx, s.h.Now(), "checks")
	if err := s.CheckMac(); err != nil {
		return model.Created{}, err
	}
	r, t, err := s.fromTemplate(ctx, r)
	if err != nil {
		return model.Created{}, err
	}
	if named := apart(r.Name, t); named != nil {
		return model.Created{}, named
	}
	asked := r.Name
	r, others, err := s.checkCreate(ctx, r)
	if err != nil {
		return model.Created{}, err
	}
	if named := apart(r.Name, t); named != nil {
		return model.Created{}, named
	}
	switch unbuilt := s.built(ctx, r.Image, t); {
	case unbuilt == nil:
		build = nil
	case build == nil || !errors.As(unbuilt, new(*model.NoImageError)):
		return model.Created{}, unbuilt
	}
	if up := s.EngineUp(ctx); up != nil {
		return model.Created{}, up
	}
	say := func(label string) {
		if progress != nil {
			progress(model.Step{Label: label})
		}
	}
	cfg, err := s.prefs()
	if err != nil {
		return model.Created{}, err
	}
	img, _ := s.imageOf(ctx, r.Image)
	server := r.Lifetime == model.AlwaysOn
	owner := s.self()
	rec := model.VMRecord{
		Name: r.Name, Image: r.Image, Lifetime: r.Lifetime, Network: string(r.Network), Check: r.Check,
		Resources: r.Size, CreatedAt: s.h.Now().UTC().Truncate(time.Second), Template: r.From,
		Purpose: r.Purpose, Creator: r.Creator, Owner: owner,
	}
	want := ""
	if r.Lifetime == model.Persistent || server {
		want = model.WantRunning
	}
	// invariant: a create the owner interrupts ends as an interruption,
	// after the same rollback or keep as any failure at that step.
	failed := func(err error) (model.Created, error) {
		if ctx.Err() != nil {
			return model.Created{}, ctx.Err()
		}
		return model.Created{}, err
	}
	fail := func(step string, cause error) (model.Created, error) {
		s.undoCreate(ctx, r.Name, made)
		return failed(&model.CreateFailedError{Name: r.Name, Step: step, Cause: cause})
	}
	// invariant: SPEC B5.10: the record exists from the create's first
	// frame, its image's build included, its memory reserved, wanting
	// nothing until its disk is made; each step moves its birth on, and a
	// record gone meanwhile (deleted) stops the create, never made again;
	// a failure before the clone takes it off; a failure from the first run
	// on keeps its birth, failed at its step, and any other end of the
	// create, made or interrupted, takes it off.
	born := func(step model.BirthStep, detail string) error {
		rec.Birth = model.BirthAt(step, build != nil, s.h.Now())
		rec.Birth.Detail = detail
		return s.writeBirth(r.Name, func(stored *model.Record) { stored.Birth = rec.Birth })
	}
	keep := func(err error) (model.Created, error) {
		if ctx.Err() == nil {
			made.failed = true
			s.failBirth(r.Name, *rec.Birth, err)
		}
		return failed(err)
	}
	first := model.BornCloning
	if build != nil {
		first = model.BornBuilding
	}
	rec.Birth = model.BirthAt(first, build != nil, s.h.Now())
	if err = s.claim(ctx, asked, &r, img, others, &rec); err != nil {
		return failed(err)
	}
	made.record, made.name = true, r.Name
	rail := model.CreateRail(nil)
	if build != nil {
		rail = model.CreateRail(buildRail())
	}
	// invariant: a create reports each step it reaches as a phase of its
	// act, under the name its claim settled, its rail with the first.
	phase := func(step, line string) {
		if progress == nil {
			return
		}
		ph := guide.Phase{Subject: r.Name, Step: step, Line: line, Rail: rail}
		rail = nil
		progress(model.Step{Phase: &ph})
	}

	if build != nil {
		building, stop := context.WithCancel(ctx)
		var gone error
		err = build(building, func(st images.Step) {
			phase(string(st.Step), st.Label)
			say(st.Label)
			if moved := born(model.BornBuilding, st.Label); moved != nil && gone == nil {
				gone = moved
				stop()
			}
		})
		stop()
		if gone != nil {
			return fail("the record", gone)
		}
		if err != nil {
			s.undoCreate(ctx, r.Name, made)
			return failed(err)
		}
	}
	disk, version, baked, upstream, err := s.img.Latest(ctx, r.Image)
	if err == nil {
		err = s.fetchedAsPinned(r.Image, version, upstream, t)
	}
	if err != nil {
		s.undoCreate(ctx, r.Name, made)
		return failed(err)
	}
	// invariant: a VM's user is its image's own account, recorded with the
	// VM: the one its lockdown locks, for an image that carries a lockdown;
	// else the one the image's version was built with its key in.
	rec.User = model.UserOf(baked, s.o.User)
	if img.FirstLogin != "" {
		rec.User = catalog.UpstreamLogin.User
	}
	phase(string(model.BornCloning), "cloning "+disk)
	say("cloning " + disk)
	journal.Mark(ctx, s.h.Now(), "clone")
	if err = born(model.BornCloning, ""); err != nil {
		return fail("the record", err)
	}
	if err = s.engine.Clone(ctx, imagescontract.ImageLocation{Hypervisor: s.engine.Name(), Ref: disk}, r.Name); err != nil {
		return fail("the clone", err)
	}
	made.vm = true
	if err = s.engine.Resize(ctx, r.Name, r.Size.Size()); err != nil {
		return fail("the resize", err)
	}
	if err = s.writeBirth(r.Name, func(stored *model.Record) { stored.Version, stored.Want, stored.User = version, want, rec.User }); err != nil {
		return fail("the record", err)
	}
	running := model.StepRunning
	if r.Network == catalog.NetworkBridged {
		if owed, read := s.OwesLockdown(ctx, r.Name); read != nil || owed {
			running = model.StepRunningBehind
		}
	}
	phase(string(model.BornBooting), running)
	say(running)
	journal.Mark(ctx, s.h.Now(), "boot")
	if err = born(model.BornBooting, ""); err != nil {
		return fail("the record", err)
	}
	if err = s.engineAPI.Do(ctx, engine.VMRun, r.Name); err != nil {
		return keep(s.unhealthy(ctx, r.Name, err))
	}
	phase(string(model.BornAddress), model.StepAddress)
	say(model.StepAddress)
	journal.Mark(ctx, s.h.Now(), "address")
	if err = born(model.BornAddress, ""); err != nil {
		return failed(&model.UnknownMachineError{Name: r.Name})
	}
	addr, err := s.address(ctx, r.Name, ipWait)
	if err != nil {
		return keep(&model.UnhealthyError{Name: r.Name, Step: model.StepAddress, Detail: "none after 60 s"})
	}
	ip := addr.String()
	phase(string(model.BornSSH), model.StepSSH)
	say(model.StepSSH)
	journal.Mark(ctx, s.h.Now(), "reachable")
	if err = born(model.BornSSH, ""); err != nil {
		return failed(&model.UnknownMachineError{Name: r.Name})
	}
	if err := s.setUp(ctx, img, r); err != nil {
		return keep(&model.UnhealthyError{Name: r.Name, Step: model.StepSSH, Detail: strings.TrimSpace(err.Error())})
	}
	var boot *model.FirstStart
	if t != nil {
		phase(string(model.BornSSH), model.StepBoot)
		say(model.StepBoot)
		journal.Mark(ctx, s.h.Now(), "machinefile")
		boot = s.bootPhase(ctx, r.Name, version, *t)
	}
	journal.Mark(ctx, s.h.Now(), "ready")
	var alsoOn []string
	if allMachines, err := s.AllMachines(ctx, false); err == nil {
		_ = s.SSHBlocks(ctx, allMachines)
		alsoOn = bearers(allMachines, r.Name)
	}
	_ = s.engineAPI.Do(ctx, engine.VMReady, r.Name)
	var reserved []model.Reserved
	var env map[string]string
	if !server {
		reserved, _ = s.engineAPI.EnvPorts(ctx, r.Name)
		if kept, err := s.recs.Get(ctx, r.Name); err == nil {
			env = kept.Env
		}
	}
	return model.Created{
		VM: model.VM{
			Name: r.Name, Image: r.Image, Version: version, Mac: s.thisMac(cfg), Kind: img.Kind, Lifetime: r.Lifetime,
			State: model.Running, Resources: r.Size, Network: string(r.Network), IP: ip, Check: model.ShownCheck(r.Check), CreatedAt: rec.CreatedAt,
			Purpose: r.Purpose, Creator: model.CreatorOf(r.Creator), Machinefile: r.From, User: rec.User,
		},
		Ports:  reserved,
		Env:    env,
		Boot:   boot,
		AlsoOn: alsoOn,
	}, nil
}

// value: the other Macs of All machines that hold a VM of that name, the
// silent ones by what they held at their last answer, in name order.
func bearers(allMachines model.AllMachines, vm string) []string {
	var out []string
	for _, h := range allMachines.Macs {
		if !h.ThisMac && slices.ContainsFunc(h.VMs, func(v model.VM) bool { return v.Name == vm }) {
			out = append(out, h.Name)
		}
	}
	slices.Sort(out)
	return out
}

// invariant: a workspace is set up by its image's first boot; a server is
// set up by its owner's own tooling, so station only waits for its ssh.
func (s *Machinist) setUp(ctx context.Context, img catalog.Image, r model.CreateRequest) error {
	if r.Lifetime != model.AlwaysOn {
		return s.firstBoot(ctx, img, r.Name, r.Lifetime)
	}
	ctx, cancel := context.WithTimeout(ctx, sshWait)
	defer cancel()
	out, err := s.engineAPI.GuestExec(ctx, r.Name, "true", "")
	switch {
	case err != nil:
		return err
	case out.ExitCode != 0:
		return errors.New("none after 30 s")
	}
	return nil
}

// invariant: once its first run is asked, a VM is kept whatever fails
// (CR-15, CR-16): a run its engine stopped because its lockdown failed
// failed SSH, by that lockdown's cause; a run the hypervisor never began
// did not boot; one that runs failed the first health step that did not
// pass (SPEC §7.2).
func (s *Machinist) unhealthy(ctx context.Context, name string, cause error) error {
	if live, err := s.engineAPI.VMs(ctx); err == nil && live[name].Lockdown != nil {
		return &model.UnhealthyError{Name: name, Step: model.StepSSH, Detail: live[name].Lockdown.Cause, Gone: live[name].Lockdown.Gone}
	}
	if s.engineState(ctx, name) != contract.DiskRunning {
		return &model.DidNotBootError{Name: name, Cause: cause}
	}
	if _, err := s.address(ctx, name, 0); err != nil {
		return &model.UnhealthyError{Name: name, Step: model.StepAddress, Detail: "none after 60 s"}
	}
	return s.sshFails(ctx, name, "none after 60 s")
}

// invariant: a VM whose SSH fails because its Mac has not approved station
// for Local Network says so, as the engine that dialed it met it, naming
// the Mac this call runs on; any other cause keeps its detail.
func (s *Machinist) sshFails(ctx context.Context, name, detail string) error {
	if live, err := s.engineAPI.VMs(ctx); err == nil && live[name].Blocked == model.LocalNetworkBlock {
		mac := s.ThisMacName()
		hello, _ := s.engineAPI.Hello(ctx)
		return &model.UnhealthyError{Name: name, Step: model.StepSSH, Detail: permissions.NotApproved(permissions.LocalNetwork, mac, hello.Bundled), BlockedOn: mac, BlockedBundled: hello.Bundled}
	}
	return &model.UnhealthyError{Name: name, Step: model.StepSSH, Detail: detail}
}

// value: what a create made, under the name its claim settled, and
// whether it returned.
type made struct {
	name                              string
	vm, record, undone, failed, ended bool
}

// value: the steps of an image's build, as a create that builds its image
// first declares them on its rail.
func buildRail() []guide.Rung {
	steps := images.BuildSteps()
	out := make([]guide.Rung, len(steps))
	for i, s := range steps {
		out[i] = guide.Rung{ID: string(s), Label: s.Word()}
	}
	return out
}

// invariant: a create that failed from its first run on leaves its birth on
// the record, failed at its step, with its cause and its console's last
// lines, gone when no start can reach its guest, and no process making it,
// so it is deleted or started at once.
func (s *Machinist) failBirth(name string, b model.Birth, cause error) {
	var unhealthy *model.UnhealthyError
	if errors.As(cause, &unhealthy) {
		if step, ok := map[string]model.BirthStep{model.StepAddress: model.BornAddress, model.StepSSH: model.BornSSH}[unhealthy.Step]; ok && step != b.Step {
			b = *model.BirthAt(step, b.Steps == len(b.Step.Enum()), b.At)
		}
	}
	lines, _ := s.engine.Console(context.Background(), name, model.ConsoleWindow)
	failed := model.FailedAt(b, cause.Error(), lines)
	failed.Gone = unhealthy != nil && unhealthy.Gone
	_ = s.writeBirth(name, func(stored *model.Record) { stored.Birth, stored.Owner = failed, nil })
}

// invariant: the rollback is best effort and runs every step whatever fails, so a
// half-made VM leaves as little as it can; what it reports is the create's failure.
func (s *Machinist) undoCreate(ctx context.Context, name string, m *made) {
	m.undone = true
	if m.vm {
		if s.engineState(ctx, name) == contract.DiskRunning {
			_ = s.engine.Shutdown(ctx, name, hardStopWait)
		}
		_ = s.engine.Delete(ctx, name)
	}
	s.removeFiles(name, m.record)
}

func (s *Machinist) removeFiles(name string, record bool) {
	// invariant: a VM's host key is pinned once for each block ssh reaches
	// it by, its bare name and its address, and both pins go with the VM, so
	// one made again under that name is no changed host. Each is one file
	// of the known-hosts folder: a name that is not one plain word joins no
	// path.
	files := []string{s.LogPath(name), s.KnownHostsPath(name)}
	if thisMac := s.ThisMacName(); validName(name) && validName(thisMac) {
		files = append(files, s.KnownHostsPath(machine.Ref{Name: name, On: thisMac}.Address()))
	}
	for _, f := range files {
		_ = s.h.Remove(f)
	}
	if record {
		_ = s.recs.Delete(context.Background(), name)
	}
}

func (s *Machinist) Save(r model.VMRecord) error {
	// invariant: a birth is the create's alone to write: a record saved by
	// anyone else keeps the one stored, read in the same Amend as its
	// write, so none outlives its create; a record gone (deleted) is never
	// made again, and its save reads the VM unknown. A user the record
	// names is its create's too: a save writes one only where none is
	// named, the one the record read as.
	err := s.recs.Amend(context.Background(), r.Name, func(stored *model.Record) {
		birth, owner, user := stored.Birth, stored.Owner, stored.User
		*stored = storedOf(r)
		stored.Birth, stored.Owner = birth, owner
		if user != "" {
			stored.User = user
		}
	})
	if errors.Is(err, store.ErrNotFound) {
		return &model.UnknownMachineError{Name: r.Name}
	}
	return err
}

// invariant: a create writes back only what it owns of its record: its
// birth and its process, the version it cloned and what it wants, each
// read in the same Amend as its write, so an edit, a stop or the engine's
// env and mounts written meanwhile stay; a record gone is never made again.
func (s *Machinist) writeBirth(name string, change func(r *model.Record)) error {
	return s.recs.Amend(context.Background(), name, change)
}

func (s *Machinist) writeRecord(r model.VMRecord) error {
	return s.recs.Put(context.Background(), storedOf(r))
}
