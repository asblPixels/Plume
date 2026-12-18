import Speech
import AVFoundation
import Capacitor
import UIKit

@objc(PlumeSpeechPlugin)
public class PlumeSpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PlumeSpeechPlugin"
    public let jsName = "PlumeSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configureMicrophone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]
    private var session: String?
    private var pending: CAPPluginCall?
    private var configuring = false
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var tapInstalled = false
    private var audioActive = false
    private var finishTimer: DispatchWorkItem?
    private var lastText = ""
    private var timerGeneration = 0

    public override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(background),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    @objc private func background() {
        if let id = session { finish(id, "end", "background") }
    }

    private func event(_ id: String, _ kind: String, _ value: String) {
        notifyListeners("speech", data: ["session": id, "kind": kind, "value": value])
    }

    private func current(_ id: String) -> Bool { session == id }

    private func stopAudio() {
        engine?.stop()
        if tapInstalled { engine?.inputNode.removeTap(onBus: 0); tapInstalled = false }
        engine = nil
        if audioActive {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            audioActive = false
        }
    }

    private func finish(_ id: String, _ kind: String?, _ value: String) {
        guard current(id) else { return }
        session = nil
        timerGeneration += 1
        finishTimer?.cancel()
        finishTimer = nil
        stopAudio()
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        recognizer = nil
        if let kind = kind { event(id, kind, value) }
        pending?.resolve(["started": false])
        pending = nil
    }

    private func timer(_ id: String, after: Double, action: @escaping (PlumeSpeechPlugin) -> Void) {
        finishTimer?.cancel()
        timerGeneration += 1
        let generation = timerGeneration
        let work = DispatchWorkItem { [weak self] in
            guard let self = self, self.current(id), self.timerGeneration == generation else { return }
            action(self)
        }
        finishTimer = work
        DispatchQueue.main.asyncAfter(deadline: .now() + after, execute: work)
    }

    // Demander les deux autorisations avant la dictée, sans activer AVAudioEngine.
    @objc public func configureMicrophone(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.session == nil, !self.configuring else {
                call.resolve(["granted": false]); return
            }
            self.configuring = true
            SFSpeechRecognizer.requestAuthorization { status in
                DispatchQueue.main.async {
                    guard status == .authorized else {
                        self.configuring = false
                        call.resolve(["granted": false]); return
                    }
                    AVAudioSession.sharedInstance().requestRecordPermission { allowed in
                        DispatchQueue.main.async {
                            self.configuring = false
                            call.resolve(["granted": allowed])
                        }
                    }
                }
            }
        }
    }

    @objc public func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let id = call.getString("session") ?? ""
            let locale = Locale(identifier: call.getString("lang") ?? "fr-BE")
            guard !id.isEmpty, self.session == nil, !self.configuring else {
                call.resolve(["started": false]); return
            }
            guard ["fr", "nl", "en", "de"].contains(locale.languageCode ?? "") else {
                self.event(id, "error", "language"); call.resolve(["started": false]); return
            }
            // Ne jamais lancer une requête qui pourrait utiliser le réseau.
            guard let speech = SFSpeechRecognizer(locale: locale), speech.supportsOnDeviceRecognition else {
                self.event(id, "error", "language"); call.resolve(["started": false]); return
            }
            self.session = id
            self.pending = call
            self.recognizer = speech
            SFSpeechRecognizer.requestAuthorization { status in
                DispatchQueue.main.async {
                    guard self.current(id) else { return }
                    guard status == .authorized else { self.finish(id, "error", "microphone"); return }
                    AVAudioSession.sharedInstance().requestRecordPermission { allowed in
                        DispatchQueue.main.async {
                            guard self.current(id) else { return }
                            guard allowed else { self.finish(id, "error", "microphone"); return }
                            self.begin(id, locale.identifier)
                        }
                    }
                }
            }
        }
    }

    private func begin(_ id: String, _ locale: String) {
        guard current(id), let speech = recognizer,
              speech.supportsOnDeviceRecognition, speech.isAvailable else {
            finish(id, "error", "offline"); return
        }
        do {
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.record, mode: .measurement, options: [])
            try audio.setActive(true)
            audioActive = true
            let engine = AVAudioEngine()
            self.engine = engine
            let request = SFSpeechAudioBufferRecognitionRequest()
            self.request = request
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            lastText = ""
            let node = engine.inputNode
            let format = node.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                finish(id, "error", "microphone"); return
            }
            node.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }
            tapInstalled = true
            task = speech.recognitionTask(with: request) { [weak self] result, error in
                DispatchQueue.main.async {
                    guard let self = self, self.current(id) else { return }
                    if let result = result {
                        let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
                        if result.isFinal {
                            if !text.isEmpty { self.event(id, "text", text) }
                            self.finish(id, "end", "segment")
                            return
                        }
                        if !text.isEmpty && text != self.lastText && self.engine != nil {
                            self.lastText = text
                            self.timer(id, after: 2.5) { plugin in
                                plugin.stopAudio()
                                plugin.request?.endAudio()
                                plugin.timer(id, after: 5) { $0.finish(id, "error", "engine") }
                            }
                        }
                    }
                    if error != nil { self.finish(id, "error", "engine") }
                }
            }
            engine.prepare()
            try engine.start()
            event(id, "ready", locale.replacingOccurrences(of: "_", with: "-"))
            pending?.resolve(["started": true])
            pending = nil
            timer(id, after: 45) { $0.finish(id, "end", "silence") }
        } catch {
            finish(id, "error", "microphone")
        }
    }

    @objc public func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let id = call.getString("session") { self.finish(id, nil, "") }
            call.resolve()
        }
    }

    deinit { NotificationCenter.default.removeObserver(self) }
}

@objc(PlumeBridgeViewController)
class PlumeBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PlumeSpeechPlugin())
    }
}
