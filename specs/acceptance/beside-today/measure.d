#pragma D option quiet
#pragma D option switchrate=10hz
#pragma D option bufsize=16m
#pragma D option dynvarsize=32m

/* value: the trace of `measure.sh`: every process the engine and its clients start, by fork, with the program it
   runs (the path the kernel was handed), and its exit; every file any of them opens to write, and every rename,
   removal, link, clone, folder made, change of owner, mode, times, attributes or size; every bind, listen and
   connect, with the address family and a local socket's path. A process is followed from the first spwn-next down.
   The words of a run are not read: the page of a forked child that holds them is not resident at execve, so they
   cannot be copied in; the released command line writes its own words down. What a daemon writes when asked over
   XPC (cfprefsd, securityd) is the daemon's process, and no line here. */

int tracked[int];

proc:::create
/execname == "spwn-next" || tracked[pid]/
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
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d argv %d %s\n", walltimestamp / 1000000000, pid, stringof(args[0]));
}

syscall::open:entry, syscall::open_nocancel:entry, syscall::open_dprotected_np:entry
/(execname == "spwn-next" || tracked[pid]) && (arg1 & 0x60b)/
{
	printf("%d write-open %d %s %x %s\n", walltimestamp / 1000000000, pid, execname, arg1, copyinstr(arg0));
}

syscall::openat:entry, syscall::openat_nocancel:entry, syscall::openat_dprotected_np:entry
/(execname == "spwn-next" || tracked[pid]) && (arg2 & 0x60b)/
{
	printf("%d write-openat %d %s %x %d %s\n", walltimestamp / 1000000000, pid, execname, arg2, (int)arg0, copyinstr(arg1));
}

syscall::rename:entry, syscall::unlink:entry, syscall::mkdir:entry, syscall::rmdir:entry, syscall::link:entry, syscall::symlink:entry, syscall::chmod:entry, syscall::truncate:entry, syscall::chown:entry, syscall::lchown:entry, syscall::utimes:entry, syscall::setattrlist:entry, syscall::setxattr:entry, syscall::exchangedata:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %s\n", walltimestamp / 1000000000, probefunc, pid, execname, copyinstr(arg0));
}

syscall::renameat:entry, syscall::unlinkat:entry, syscall::mkdirat:entry, syscall::fchmodat:entry, syscall::fchownat:entry, syscall::setattrlistat:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg0, copyinstr(arg1));
}

syscall::symlinkat:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg1, copyinstr(arg2));
}

syscall::linkat:entry, syscall::renameatx_np:entry, syscall::clonefileat:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg2, copyinstr(arg3));
}

syscall::fclonefileat:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg1, copyinstr(arg2));
}

syscall::fchmod:entry, syscall::fchown:entry, syscall::futimes:entry, syscall::fsetattrlist:entry, syscall::fsetxattr:entry, syscall::ftruncate:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s fd %d\n", walltimestamp / 1000000000, probefunc, pid, execname, (int)arg0);
}

syscall::bind:entry, syscall::listen:entry
/execname == "spwn-next" || tracked[pid]/
{
	printf("%d %s %d %s\n", walltimestamp / 1000000000, probefunc, pid, execname);
}

syscall::connect:entry, syscall::connect_nocancel:entry
/execname == "spwn-next" || tracked[pid]/
{
	this->family = ((uint8_t *)copyin(arg1, 2))[1];
	printf("%d connect %d %s family %d\n", walltimestamp / 1000000000, pid, execname, this->family);
}

syscall::connect:entry, syscall::connect_nocancel:entry
/(execname == "spwn-next" || tracked[pid]) && this->family == 1/
{
	printf("%d connect-unix %d %s %s\n", walltimestamp / 1000000000, pid, execname, copyinstr(arg1 + 2));
}
