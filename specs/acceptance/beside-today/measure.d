#pragma D option quiet
#pragma D option switchrate=10hz
#pragma D option bufsize=32m
#pragma D option dynvarsize=32m
#pragma D option zdefs

/* value: the trace of `measure.sh`: every process the engine and its clients start, by fork, with the program it
   runs (the path the kernel was handed), and its exit; every file any of them opens, with its flags, the folder it was
   named from and the descriptor it got, so a name relative to a descriptor is followed to a path; every change of the
   working folder; every rename, removal, link, clone, folder made, change of owner, mode, times, attributes or size,
   each path with the folder it was named from; every bind, listen and connect, with the address family and a local
   socket's path. A process is followed from the first one of either name down: the engine's, handed
   first, and the command line's, handed second, both by `measure.sh`, so that no name is written here.
   A path is copied in when its call returns, never at entry: the page that holds it may not be resident yet when the
   call enters, and the call itself faults it in. A copy that still fails is an error line of dtrace naming its probe.
   The words of a run are not read: the page of a forked child that holds them is not resident at execve, so they
   cannot be copied in; each stand-in writes its own words down. What a daemon writes when asked over XPC (cfprefsd,
   securityd) is the daemon's process, and no line here. */

int tracked[int];

proc:::create
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	tracked[args[0]->pr_pid] = 1;
	printf("%d fork %d %d\n", walltimestamp / 1000000000, pid, args[0]->pr_pid);
}

proc:::exit
/tracked[pid]/
{
	tracked[pid] = 0;
	printf("%d exit %d\n", walltimestamp / 1000000000, pid);
}

proc:::exec
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	printf("%d argv %d %s\n", walltimestamp / 1000000000, pid, stringof(args[0]));
}

syscall::open:entry, syscall::open_nocancel:entry, syscall::open_dprotected_np:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg0;
	self->flags = arg1;
	self->dir = -2;
	self->opening = 1;
}

syscall::openat:entry, syscall::openat_nocancel:entry, syscall::openat_dprotected_np:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg1;
	self->flags = arg2;
	self->dir = (int)arg0;
	self->opening = 1;
}

syscall::guarded_open_np:entry, syscall::guarded_open_dprotected_np:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg0;
	self->flags = arg3;
	self->dir = -2;
	self->opening = 1;
}

syscall::open:return, syscall::open_nocancel:return, syscall::open_dprotected_np:return, syscall::openat:return, syscall::openat_nocancel:return, syscall::openat_dprotected_np:return, syscall::guarded_open_np:return, syscall::guarded_open_dprotected_np:return
/self->opening/
{
	printf("%d opened %d %s %x %d %d %s\n", walltimestamp / 1000000000, pid, execname, self->flags, self->dir, (int)arg1, copyinstr(self->path));
}

syscall::open:return, syscall::open_nocancel:return, syscall::open_dprotected_np:return, syscall::openat:return, syscall::openat_nocancel:return, syscall::openat_dprotected_np:return, syscall::guarded_open_np:return, syscall::guarded_open_dprotected_np:return
/self->opening/
{
	self->opening = 0;
}

syscall::chdir:entry, syscall::rmdir:entry, syscall::unlink:entry, syscall::mkdir:entry, syscall::chmod:entry, syscall::truncate:entry, syscall::chown:entry, syscall::lchown:entry, syscall::utimes:entry, syscall::setattrlist:entry, syscall::setxattr:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg0;
	self->dir = -2;
	self->named = 1;
}

syscall::unlinkat:entry, syscall::mkdirat:entry, syscall::fchmodat:entry, syscall::fchownat:entry, syscall::setattrlistat:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg1;
	self->dir = (int)arg0;
	self->named = 1;
}

syscall::symlink:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg1;
	self->dir = -2;
	self->named = 1;
}

syscall::symlinkat:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg2;
	self->dir = (int)arg1;
	self->named = 1;
}

syscall::fclonefileat:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg2;
	self->dir = (int)arg1;
	self->named = 1;
}

syscall::rename:entry, syscall::link:entry, syscall::exchangedata:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg1;
	self->dir = -2;
	self->from = arg0;
	self->fromdir = -2;
	self->named = 1;
	self->twice = 1;
}

syscall::renameat:entry, syscall::renameatx_np:entry, syscall::linkat:entry, syscall::clonefileat:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->path = arg3;
	self->dir = (int)arg2;
	self->from = arg1;
	self->fromdir = (int)arg0;
	self->named = 1;
	self->twice = 1;
}

syscall::chdir:return, syscall::rmdir:return, syscall::unlink:return, syscall::mkdir:return, syscall::chmod:return, syscall::truncate:return, syscall::chown:return, syscall::lchown:return, syscall::utimes:return, syscall::setattrlist:return, syscall::setxattr:return, syscall::unlinkat:return, syscall::mkdirat:return, syscall::fchmodat:return, syscall::fchownat:return, syscall::setattrlistat:return, syscall::symlink:return, syscall::symlinkat:return, syscall::fclonefileat:return, syscall::rename:return, syscall::link:return, syscall::exchangedata:return, syscall::renameat:return, syscall::renameatx_np:return, syscall::linkat:return, syscall::clonefileat:return
/self->named/
{
	printf("%d %s %d %s %d %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, self->dir, (int)arg1, copyinstr(self->path));
}

syscall::rename:return, syscall::link:return, syscall::exchangedata:return, syscall::renameat:return, syscall::renameatx_np:return, syscall::linkat:return, syscall::clonefileat:return
/self->twice/
{
	printf("%d %s-from %d %s %d %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, self->fromdir, (int)arg1, copyinstr(self->from));
}

syscall::chdir:return, syscall::rmdir:return, syscall::unlink:return, syscall::mkdir:return, syscall::chmod:return, syscall::truncate:return, syscall::chown:return, syscall::lchown:return, syscall::utimes:return, syscall::setattrlist:return, syscall::setxattr:return, syscall::unlinkat:return, syscall::mkdirat:return, syscall::fchmodat:return, syscall::fchownat:return, syscall::setattrlistat:return, syscall::symlink:return, syscall::symlinkat:return, syscall::fclonefileat:return, syscall::rename:return, syscall::link:return, syscall::exchangedata:return, syscall::renameat:return, syscall::renameatx_np:return, syscall::linkat:return, syscall::clonefileat:return
/self->named/
{
	self->named = 0;
	self->twice = 0;
}

syscall::fchdir:entry, syscall::fchmod:entry, syscall::fchown:entry, syscall::futimes:entry, syscall::fsetattrlist:entry, syscall::fsetxattr:entry, syscall::ftruncate:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	printf("%d %s %d %s fd %d\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg0);
}

syscall::bind:entry, syscall::listen:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	printf("%d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname);
}

syscall::connect:entry, syscall::connect_nocancel:entry
/(execname == $$1 || execname == $$2) || tracked[pid]/
{
	self->address = arg1;
	self->connecting = 1;
}

syscall::connect:return, syscall::connect_nocancel:return
/self->connecting/
{
	this->family = ((uint8_t *)copyin(self->address, 2))[1];
	printf("%d connect %d %s family %d\n", walltimestamp / 1000000000, pid, execname, this->family);
}

syscall::connect:return, syscall::connect_nocancel:return
/self->connecting && this->family == 1/
{
	printf("%d connect-unix %d %s %s\n", walltimestamp / 1000000000, pid, execname, copyinstr(self->address + 2));
}

syscall::connect:return, syscall::connect_nocancel:return
/self->connecting/
{
	self->connecting = 0;
}
