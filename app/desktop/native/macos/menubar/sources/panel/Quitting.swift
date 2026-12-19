import AppKit
import ObjectiveC

// invariant: every quit macOS asks of the app, Cmd-Q, the Dock's Quit, the app menu's Quit and an AppleScript quit,
// invariant: asks first as the menu bar's Quit Spwn does (plan amendment 162; LA-L4 finding 4): the app's delegate
// invariant: answers each one Later and hands it to the process's own quit, which asks the engine what runs, then
// invariant: `answer`s it: Quit when nothing does, so the quit asked ends as asked and an AppleScript quit is not told
// invariant: it was cancelled (PREVIEW-FIX, the preview of 2026-12-06's finding 4), and Stay when the window asks the
// invariant: owner. The process's own exit stops the run loop and is never asked here. `heard` is the Apple event the
// invariant: quit came with: one macOS sends for a logout, a restart or a shutdown is answered Quit now and handed
// invariant: nothing, so Spwn never cancels one (LA-L4 read finding 2); the engine's operations end with the Mac and
// invariant: are told interrupted.
public enum Quitting {
    // value: whether a quit macOS asked waits for its answer, on the main thread alone.
    nonisolated(unsafe) static var waiting = false

    // value: how the app answers a quit macOS asked, once its own quit has decided: `NSApp`'s reply in the app, a
    // value: proof's own in a story.
    nonisolated(unsafe) public static var replied: (Bool) -> Void = { NSApplication.shared.reply(toApplicationShouldTerminate: $0) }

    /// Answers the quit macOS asked and that waits, on the main thread: Quit or Stay. Whether one waited; with none
    /// waiting, nothing is answered, and the process's own quit exits by itself.
    @discardableResult
    public static func answer(_ quit: Bool) -> Bool {
        guard waiting else { return false }
        waiting = false
        replied(quit)
        return true
    }

    /// The four characters of an Apple event code, as the Apple Event Manager reads them.
    public static func code(_ four: String) -> FourCharCode {
        four.utf8.reduce(0) { ($0 << 8) | FourCharCode($1) }
    }

    // value: keyAEQuitReason, and the reasons macOS gives for a logout, a restart and a shutdown, asked and confirmed:
    // value: kAELogOut, kAEReallyLogOut, kAEShowRestartDialog, kAERestart, kAEShowShutdownDialog, kAEShutDown.
    static let reason = code("why?")
    static let system: Set<FourCharCode> = Set(["logo", "rlgo", "rrst", "rest", "rsdn", "shut"].map(code))

    /// Whether a quit came from macOS for a logout, a restart or a shutdown, by the reason its Apple event gives.
    public static func bySystem(_ event: NSAppleEventDescriptor?) -> Bool {
        guard let event else { return false }
        let given = event.attributeDescriptor(forKeyword: reason) ?? event.paramDescriptor(forKeyword: reason)
        guard let given else { return false }
        return system.contains(given.enumCodeValue) || system.contains(given.typeCodeValue)
    }

    @discardableResult
    public static func ask(
        on delegate: AnyClass,
        heard: @escaping () -> NSAppleEventDescriptor? = { NSAppleEventManager.shared().currentAppleEvent },
        _ asked: @escaping () -> Void
    ) -> Bool {
        let selector = #selector(NSApplicationDelegate.applicationShouldTerminate(_:))
        let answer: @convention(block) (AnyObject, NSApplication) -> UInt = { _, _ in
            if bySystem(heard()) {
                return NSApplication.TerminateReply.terminateNow.rawValue
            }
            waiting = true
            asked()
            return NSApplication.TerminateReply.terminateLater.rawValue
        }
        let implementation = imp_implementationWithBlock(answer)
        if class_addMethod(delegate, selector, implementation, "Q@:@") {
            return true
        }
        guard let method = class_getInstanceMethod(delegate, selector) else { return false }
        method_setImplementation(method, implementation)
        return true
    }
}
