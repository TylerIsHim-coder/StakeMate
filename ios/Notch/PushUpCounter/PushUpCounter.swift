import AVFoundation
import Vision

// AVFoundation capture + Vision body pose + shoulder-based rep counting.

final class PushUpCounter: NSObject {
  enum RepPhase {
    case up
    case down
  }

  struct PoseJoint {
    let name: String
    let point: CGPoint
    let confidence: Float
  }

  var onRepCountChange: ((Int) -> Void)?

  private(set) var repCount = 0
  var isCountingEnabled = false {
    didSet {
      if isCountingEnabled && !oldValue {
        reset()
      }
    }
  }
  private var phase: RepPhase = .up
  private var lastRepTime: TimeInterval = 0
  private var peakShoulderY: CGFloat = 0
  private var hasBaseline = false

  private let minRepInterval: TimeInterval = 0.45
  private let downDrop: CGFloat = 0.045
  private let upRecover: CGFloat = 0.02
  private let minConfidence: Float = 0.2

  private let poseRequest = VNDetectHumanBodyPoseRequest()
  private let requestHandler = VNSequenceRequestHandler()

  func reset() {
    repCount = 0
    phase = .up
    lastRepTime = 0
    peakShoulderY = 0
    hasBaseline = false
    onRepCountChange?(0)
  }

  func process(sampleBuffer: CMSampleBuffer, orientation: CGImagePropertyOrientation) {
    do {
      try requestHandler.perform([poseRequest], on: sampleBuffer, orientation: orientation)
    } catch {
      return
    }

    guard let observation = poseRequest.results?.first else { return }
    let joints = extractJoints(from: observation)
    guard !joints.isEmpty else { return }

    updateRepCount(from: joints)
  }

  private func extractJoints(from observation: VNHumanBodyPoseObservation) -> [PoseJoint] {
    let mapping: [(VNHumanBodyPoseObservation.JointName, String)] = [
      (.leftShoulder, "leftShoulder"),
      (.rightShoulder, "rightShoulder"),
      (.leftElbow, "leftElbow"),
      (.rightElbow, "rightElbow"),
      (.leftWrist, "leftWrist"),
      (.rightWrist, "rightWrist"),
    ]

    var joints: [PoseJoint] = []
    for (jointName, label) in mapping {
      guard let recognized = try? observation.recognizedPoint(jointName),
            recognized.confidence >= minConfidence else { continue }
      // Vision coords: origin bottom-left, y increases upward.
      joints.append(PoseJoint(name: label, point: recognized.location, confidence: recognized.confidence))
    }
    return joints
  }

  private func updateRepCount(from joints: [PoseJoint]) {
    let shoulders = joints.filter { $0.name == "leftShoulder" || $0.name == "rightShoulder" }
    guard shoulders.count >= 2 else { return }

    let avgY = shoulders.reduce(0) { $0 + $1.point.y } / CGFloat(shoulders.count)

    if !hasBaseline || avgY > peakShoulderY {
      peakShoulderY = avgY
      hasBaseline = true
    }

    let downThreshold = peakShoulderY - downDrop
    let upThreshold = peakShoulderY - upRecover

    switch phase {
    case .up:
      if avgY < downThreshold {
        phase = .down
      }
    case .down:
      if avgY > upThreshold {
        let now = CACurrentMediaTime()
        if isCountingEnabled && now - lastRepTime >= minRepInterval {
          repCount += 1
          lastRepTime = now
          onRepCountChange?(repCount)
        }
        phase = .up
      }
    }
  }
}
