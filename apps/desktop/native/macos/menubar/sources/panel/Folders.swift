import AppKit

public typealias Choosing = @convention(c) (UnsafeMutableRawPointer, UnsafePointer<CChar>?) -> Void

public enum Folders {
    // invariant: one folder and no file is chosen, in macOS's own panel; the panel opens where macOS last left it, and
    // invariant: nothing hands it a path.
    static func panel() -> NSOpenPanel {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.message = "Choose a folder of Machinefiles. Spwn reads it where it is."
        panel.prompt = "Open Folder"
        return panel
    }

    // invariant: the panel hangs from the app's window and answers once: the folder's path when the owner opens one,
    // invariant: none when they cancel.
    static func choose(_ answer: @escaping (String?) -> Void) {
        let panel = panel()
        let answered: (NSApplication.ModalResponse) -> Void = { pressed in
            answer(pressed == .OK ? panel.url?.path : nil)
        }
        guard let window = NSApp.mainWindow ?? NSApp.keyWindow, window.attachedSheet == nil else {
            return panel.begin(completionHandler: answered)
        }
        panel.beginSheetModal(for: window, completionHandler: answered)
    }
}

@_cdecl("spwn_folder_choose")
public func spwnFolderChoose(_ asked: UnsafeMutableRawPointer, _ heard: @escaping Choosing) {
    DispatchQueue.main.async {
        Folders.choose { path in
            guard let path else { return heard(asked, nil) }
            path.withCString { heard(asked, $0) }
        }
    }
}
