import AppKit
import SwiftUI

// value: how the panel asks the process: one call, its input as a JSON object, and the token its end is handed back
// value: under; and the gestures the process carries out itself, the window opened and Spwn quit.
public typealias Asking = @convention(c) (UnsafePointer<CChar>, UnsafePointer<CChar>, UInt64) -> Void
public typealias Doing = @convention(c) (UInt32) -> Void

public enum Gesture {
    public static let window: UInt32 = 0
    public static let quit: UInt32 = 1
    static let visible: UInt32 = 2
    static let hidden: UInt32 = 3
    static let locked: UInt32 = 4
    static let appHidden: UInt32 = 5
    static let minimized: UInt32 = 6
    static let covered: UInt32 = 7
}

// value: the panel's place under its item: 5 pt under the bar, 8 pt inside the screen at least.
let hanging: CGFloat = 5
let inset: CGFloat = 8

// value: the panel's corner, 18 pt.
let corner: CGFloat = 18

// value: the tallest the panel grows before its content scrolls.
let tallest: CGFloat = 560

// invariant: the panel hangs under the menu bar, its right edge under its item's, whatever the bar's height: an item
// invariant: counts as placed when it sits in the bar's band at the top of its screen, however much shorter than the
// invariant: bar its button is. An item the system has not placed yet, or one it hides past the notch, gives the
// invariant: bar's right end instead, never a place off the screen.
public enum Hanging {
    public static func frame(item: NSRect, screen: NSRect, visible: NSRect, bar: CGFloat, size: NSSize) -> NSRect {
        let band = max(screen.maxY - visible.maxY, bar)
        let placed = item.minY >= screen.maxY - band - hanging && item.maxY <= screen.maxY + hanging
            && item.maxX > screen.minX && item.minX < screen.maxX
        let under = placed ? min(item.minY, visible.maxY) : visible.maxY
        let right = placed ? item.maxX : screen.maxX - inset
        let x = max(screen.minX + inset, min(right - size.width, screen.maxX - inset - size.width))
        return NSRect(x: x, y: under - hanging - size.height, width: size.width, height: size.height)
    }
}

// invariant: the one path a status button is dressed by: the item's mark, lit or dimmed as the item says, its words
// invariant: for a reader of the screen, and never a title, so the bar shows the mark alone and never a number.
extension Item {
    @MainActor
    public func dress(_ button: NSButton) {
        button.image = Glyph.image(form, dimmed: dimmed, next: next, label: label)
        button.title = ""
        button.setAccessibilityLabel(label)
        button.toolTip = label
    }
}

final class Glass: NSPanel {
    override var canBecomeKey: Bool { true }
}

// invariant: one item for the process's life. The host is made once; a second start finds it and makes no second
// invariant: item, so the one app never shows two Spwn items whatever asks it to start again.
@MainActor
final class Host: NSObject {
    static var shared: Host?

    let name: String
    let asking: Asking
    let doing: Doing
    let item: NSStatusItem
    let panel: Glass
    let hosting: NSHostingView<PanelView>
    let scroll = NSScrollView()
    var flights: Flights!
    var last: Glyph.Form = .plain
    var unfolded: [String]
    var acting: String?
    var waiting: [UInt64: (Heard) -> Void] = [:]
    var next: UInt64 = 0
    var outside: Any?
    var keys: Any?
    weak var window: NSWindow?
    var locked = false

    func observe(_ main: NSWindow) {
        if window == nil {
            window = main
            let center = NotificationCenter.default
            for event in [NSWindow.didChangeOcclusionStateNotification, NSWindow.didMiniaturizeNotification,
                          NSWindow.didDeminiaturizeNotification, NSWindow.willCloseNotification] {
                center.addObserver(self, selector: #selector(changed(_:)), name: event, object: main)
            }
            for event in [NSApplication.didHideNotification, NSApplication.didUnhideNotification] {
                center.addObserver(self, selector: #selector(changed(_:)), name: event, object: nil)
            }
            for event in ["com.apple.screenIsLocked", "com.apple.screenIsUnlocked"] {
                DistributedNotificationCenter.default().addObserver(
                    self, selector: #selector(changed(_:)), name: Notification.Name(event),
                    object: nil, suspensionBehavior: .deliverImmediately
                )
            }
        }
        report()
    }

    @objc func changed(_ note: Notification) {
        switch note.name.rawValue {
        case "com.apple.screenIsLocked": locked = true
        case "com.apple.screenIsUnlocked": locked = false
        default: break
        }
        if note.name == NSWindow.willCloseNotification {
            doing(Gesture.hidden)
        } else {
            report()
        }
    }

    func report() {
        guard !locked else { return doing(Gesture.locked) }
        guard !NSApp.isHidden else { return doing(Gesture.appHidden) }
        guard let window, !window.isMiniaturized else { return doing(Gesture.minimized) }
        guard window.isVisible else { return doing(Gesture.hidden) }
        guard window.occlusionState.contains(.visible) else { return doing(Gesture.covered) }
        doing(Gesture.visible)
    }

    static func start(name: String, unfolded: [String], open: Bool, asking: Asking, doing: Doing) {
        guard shared == nil else { return }
        let host = Host(name: name, unfolded: unfolded, asking: asking, doing: doing)
        shared = host
        if let delegate = NSApp.delegate, let type = object_getClass(delegate) {
            Quitting.ask(on: type) { doing(Gesture.quit) }
        }
        host.refresh()
        if open {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
                MainActor.assumeIsolated { Host.shared?.show() }
            }
        }
    }

    init(name: String, unfolded: [String], asking: Asking, doing: Doing) {
        self.name = name
        self.unfolded = unfolded
        self.asking = asking
        self.doing = doing
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.isVisible = Chosen().on(Chosen.icon)
        panel = Glass(
            contentRect: NSRect(x: 0, y: 0, width: panelWidth, height: 200),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: true
        )
        hosting = NSHostingView(rootView: PanelView(
            drawn: Drawn.of(name: name, heard: [:], unfolded: unfolded),
            acting: nil,
            gestures: Gestures(act: { _, _ in }, fold: { _ in }, window: {}, quit: {})
        ))
        super.init()
        flights = Flights(asking: { [weak self] call, input, answered in self?.ask(call, input, answered) })
        flights.changed = { [weak self] in self?.draw() }
        item.button?.target = self
        item.button?.action = #selector(pressed)
        item.button?.sendAction(on: [.leftMouseDown, .rightMouseDown])
        item.button?.imagePosition = .imageLeading
        panel.isFloatingPanel = true
        panel.level = .popUpMenu
        panel.backgroundColor = .clear
        panel.isOpaque = false
        panel.hasShadow = false
        panel.hidesOnDeactivate = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
        panel.title = name
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.documentView = hosting
        scroll.wantsLayer = true
        scroll.layer?.cornerRadius = corner
        scroll.layer?.cornerCurve = .continuous
        scroll.layer?.masksToBounds = true
        // invariant: the glass alone draws the panel's edge: the window's own shadow follows its square bounds and shows
        // invariant: as a thin outline past the rounded corners.
        let glass = NSGlassEffectView()
        glass.cornerRadius = corner
        glass.contentView = scroll
        panel.contentView = glass
        draw()
    }

    func draw() {
        let drawn = Drawn.of(name: name, heard: flights.heard, unfolded: unfolded, last: last, seen: flights.seen)
        hosting.rootView = PanelView(drawn: drawn, acting: acting, gestures: Gestures(
            act: { [weak self] act, id in self?.act(act, id) },
            fold: { [weak self] machine in self?.fold(machine) },
            window: { [weak self] in
                self?.hide()
                self?.doing(Gesture.window)
            },
            quit: { [weak self] in self?.doing(Gesture.quit) }
        ))
        if !drawn.item.dimmed {
            last = drawn.item.form
        }
        if let button = item.button {
            drawn.item.dress(button)
        }
        fit()
    }

    func fit() {
        let size = hosting.fittingSize
        hosting.frame = NSRect(x: 0, y: 0, width: panelWidth, height: size.height)
        let height = min(size.height, tallest)
        var frame = panel.frame
        frame.origin.y += frame.height - height
        frame.size = NSSize(width: panelWidth, height: height)
        panel.setFrame(frame, display: panel.isVisible)
        hosting.scroll(.zero)
    }

    func ask(_ call: String, _ input: [String: String], _ answered: @escaping (Heard) -> Void) {
        next += 1
        waiting[next] = answered
        let written = (try? JSONSerialization.data(withJSONObject: input)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        call.withCString { name in written.withCString { asking(name, $0, next) } }
    }

    func heard(_ token: UInt64, _ heard: Heard) {
        waiting.removeValue(forKey: token)?(heard)
    }

    func refresh(owing: Bool = false) {
        flights.refresh(unfolded: unfolded, owing: owing)
        draw()
    }

    func fold(_ machine: String) {
        if let at = unfolded.firstIndex(of: machine) {
            unfolded.remove(at: at)
        } else {
            unfolded.append(machine)
            flights.read(machine)
        }
        draw()
    }

    // invariant: an act is asked of the engine by the need's id alone, and the engine's answer is drawn as it said it:
    // invariant: the panel never runs, writes or shows the call a need carries.
    func act(_ act: Act, _ id: String) {
        acting = act == .fix ? "Fixing \(id)" : "Clearing \(id)"
        draw()
        ask(act == .fix ? Call.fix : Call.clear, ["id": id]) { [weak self] heard in
            switch heard {
            case let .answer(data):
                let says = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["says"] as? String
                self?.acting = says.map { "Fixed: \($0)" } ?? (act == .fix ? "Fixed" : "Cleared")
            case let .failure(said):
                self?.acting = said.when
            case let .absent(why), let .lost(why):
                self?.acting = why
            }
            self?.refresh(owing: true)
        }
    }

    // invariant: an icon the owner turned off leaves the bar with its panel; the item stays, to come back at a press.
    func shows(_ on: Bool) {
        if !on, panel.isVisible {
            hide()
        }
        item.isVisible = on
    }

    @objc func pressed() {
        panel.isVisible ? hide() : show()
    }

    func show() {
        guard let button = item.button, let window = button.window,
              let screen = window.screen ?? NSScreen.main else { return }
        refresh()
        panel.setFrame(Hanging.frame(
            item: window.convertToScreen(button.convert(button.bounds, to: nil)),
            screen: screen.frame,
            visible: screen.visibleFrame,
            bar: NSStatusBar.system.thickness,
            size: NSSize(width: panelWidth, height: panel.frame.height)
        ), display: true)
        panel.orderFrontRegardless()
        panel.makeKey()
        unfocus()
        DispatchQueue.main.async {
            MainActor.assumeIsolated { Host.shared?.unfocus() }
        }
        button.highlight(true)
        outside = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { _ in
            MainActor.assumeIsolated { Host.shared?.hide() }
        }
        keys = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
            guard event.keyCode == 53 else { return event }
            MainActor.assumeIsolated { Host.shared?.hide() }
            return nil
        }
    }

    // invariant: the panel opens with no control focused, so none wears the ring before a key is pressed; Tab reaches the
    // invariant: first one.
    func unfocus() {
        guard panel.isVisible else { return }
        panel.makeFirstResponder(nil)
    }

    func hide() {
        panel.orderOut(nil)
        item.button?.highlight(false)
        acting = nil
        if let outside { NSEvent.removeMonitor(outside) }
        if let keys { NSEvent.removeMonitor(keys) }
        outside = nil
        keys = nil
    }
}
