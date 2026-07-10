import { Events } from './EventBus.js';

// Trims pixel ratio then plane geometry subdivision (segments control
// the vertex-wave distortion smoothness in plane-vertex.glsl) under load,
// restoring gradually once frame time recovers.
const PIXEL_RATIO_THRESHOLD_MS = 18;
const SEGMENTS_THRESHOLD_MS = 22;
const RECOVERY_FRAME_TIME_MS = 14;
const SAMPLES_BEFORE_RECOVERY = 3;

const PIXEL_RATIO_STEPS = [Math.min(devicePixelRatio || 1, 2), 1.5, 1];
const SEGMENT_STEPS = [20, 10, 4];

export class QualityManager {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.pixelRatioStepIndex = 0;
    this.segmentStepIndex = 0;
    this._goodSamples = 0;

    this.eventBus.on(Events.PERFORMANCE_SAMPLE, (stats) => this._onSample(stats));
  }

  getSettings() {
    return {
      pixelRatio: PIXEL_RATIO_STEPS[this.pixelRatioStepIndex],
      segments: SEGMENT_STEPS[this.segmentStepIndex],
      level: this._levelName(),
    };
  }

  _levelName() {
    const degradation = this.pixelRatioStepIndex + this.segmentStepIndex;
    if (degradation === 0) return 'ultra';
    if (degradation <= 1) return 'high';
    if (degradation <= 3) return 'medium';
    return 'low';
  }

  _onSample(stats) {
    const frameTime = stats.avgFrameTime;
    let changed = false;

    if (frameTime > SEGMENTS_THRESHOLD_MS && this.segmentStepIndex < SEGMENT_STEPS.length - 1) {
      this.segmentStepIndex++;
      changed = true;
    }
    if (frameTime > PIXEL_RATIO_THRESHOLD_MS && this.pixelRatioStepIndex < PIXEL_RATIO_STEPS.length - 1) {
      this.pixelRatioStepIndex++;
      changed = true;
    }

    if (changed) {
      this._goodSamples = 0;
    } else if (frameTime < RECOVERY_FRAME_TIME_MS) {
      this._goodSamples++;
      if (this._goodSamples >= SAMPLES_BEFORE_RECOVERY) {
        changed = this._restoreOneStep();
        this._goodSamples = 0;
      }
    } else {
      this._goodSamples = 0;
    }

    if (changed) {
      this.eventBus.emit(Events.QUALITY_CHANGED, this.getSettings());
    }
  }

  _restoreOneStep() {
    if (this.pixelRatioStepIndex > 0) {
      this.pixelRatioStepIndex--;
      return true;
    }
    if (this.segmentStepIndex > 0) {
      this.segmentStepIndex--;
      return true;
    }
    return false;
  }
}
