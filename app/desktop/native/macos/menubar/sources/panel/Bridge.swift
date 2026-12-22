import AppKit

// invariant: the doors of the panel to the process it lives in, and the only ones. The process starts it once, on
// invariant: its main thread, with the name of the app, the machines a story unfolds, whether it opens at once, and
// invariant: the two functions it asks through; the process hands each call's end back through `spwn_menubar_heard`,
// invariant: from any thread, and the panel draws it on the main one.
@_cdecl("spwn_menubar_start")
public func spwnMenubarStart(
    _ name: UnsafePointer<CChar>,
    _ unfolded: UnsafePointer<CChar>,
    _ open: Bool,
    _ asking: Asking,
    _ doing: Doing
) {
    let named = String(cString: name)
    let machines = String(cString: unfolded).split(separator: "\n").map(String.init)
    MainActor.assumeIsolated {
        Host.start(name: named, unfolded: machines, open: open, asking: asking, doing: doing)
    }
}

// invariant: the process's own quit, once decided off the main thread, answers the quit macOS asked, if one waits, on
// invariant: the main one, and is told whether one waited: then macOS ends the app, or keeps it, as answered.
@_cdecl("spwn_menubar_quit")
public func spwnMenubarQuit(_ quit: Bool) -> Bool {
    DispatchQueue.main.sync {
        MainActor.assumeIsolated { Quitting.answer(quit) }
    }
}

@_cdecl("spwn_menubar_heard")
public func spwnMenubarHeard(_ token: UInt64, _ kind: UInt32, _ text: UnsafePointer<CChar>) {
    let heard = Heard.of(kind: kind, text: String(cString: text))
    DispatchQueue.main.async {
        MainActor.assumeIsolated { Host.shared?.heard(token, heard) }
    }
}

// invariant: an engine that starts to answer, one that goes and needs that left are each read again, after any read in
// invariant: flight: that one may have been asked before the change.
@_cdecl("spwn_menubar_refresh")
public func spwnMenubarRefresh() {
    DispatchQueue.main.async {
        MainActor.assumeIsolated { Host.shared?.refresh(owing: true) }
    }
}

@_cdecl("spwn_window_observe")
public func spwnWindowObserve(_ pointer: UnsafeMutableRawPointer) {
    MainActor.assumeIsolated {
        Host.shared?.observe(Unmanaged<NSWindow>.fromOpaque(pointer).takeUnretainedValue())
    }
}
