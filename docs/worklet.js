// AudioWorkletProcessor hosting the WD Cab WebAssembly DSP core (wdcab.wasm).
//
// Runs the full C++20 5-state RK4 speaker motor, dual reactive cabinets,
// 8 virtual microphones (2x oversampled capsule + transformer), 6 console
// mic preamps, and studio room engine in real time on the WebAudio thread,
// streaming 280-float telemetry + live 64-point scope curves back to the UI.

const NUM_PARAMS     = 125;
const TELEM_FLOATS   = 280;
const MAX_WASM_BLOCK = 2048;
const MAX_BLOCK      = MAX_WASM_BLOCK;

// wdcab_apply_prepared_user_ir() result: the IR was built for another sample rate or length.
const PREPARED_IR_MISMATCH = 2;

// Every export the worklet calls. Checked once at init so an ABI mismatch fails loudly
// instead of silently skipping calls on the audio thread.
const REQUIRED_EXPORTS = [
  'wdcab_init', 'wdcab_reset', 'wdcab_set_param', 'wdcab_apply',
  'wdcab_request_smooth_transition', 'wdcab_set_cab_delta',
  'wdcab_io_l', 'wdcab_io_r', 'wdcab_telem', 'wdcab_max_block',
  'wdcab_process', 'wdcab_update_meters_only',
  'wdcab_clear_user_ir', 'wdcab_clear_user_ir_prepared', 'wdcab_apply_prepared_user_ir',
  'wdcab_prepared_ir_rev_ptr', 'wdcab_prepared_ir_ref_ptr', 'wdcab_prepared_ir_mag_ptr',
  'wdcab_prepared_ir_phase_ptr', 'wdcab_prepared_ir_wave_ptr',
  'wdcab_set_external_cab_ir', 'wdcab_poll_cab_ir_request', 'wdcab_cab_ir_request_ptr',
  'wdcab_cab_recipe_epoch', 'wdcab_submit_cab_ir',
];

// Doubles written by wdcab_poll_cab_ir_request(): epoch, sampleRate, model, speaker,
// boxScale, coneDamp, loResDb, hiResDb.
const CAB_IR_REQUEST_DOUBLES = 8;

const PARAM_INDEX = {
  loadEnabled: 0, guitarVol: 1, guitarTone: 2, cableLenM: 3, reactiveMode: 4,
  gateEnabled: 5, gateThresh: 6, gateRelease: 7,
  preampGain: 8, bass: 9, mid: 10, treble: 11,
  powerTube: 12, masterVol: 13, presence: 14, depth: 15, nfbAmount: 16,
  powerScaleW: 17, impRatio: 18, cabEnabled: 19, cabModel: 20, cabBoxScale: 21,
  cabConeDamp: 22, cabALoResDb: 23, cabAHiResDb: 24, cabAHpfHz: 25, cabALpfHz: 26,
  cabAPan: 27, cabALevelDb: 28, micEnabled: 29, micModel: 30, micDistCm: 31,
  micOffAxis: 32, micConePos: 33, micDrive: 34, micPreDrive: 35, micPhase: 36,
  micPreModel: 37, cabBEnabled: 38, cabBModel: 39, cabBBoxScale: 40,
  cabBConeDamp: 41, cabBLoResDb: 42, cabBHiResDb: 43, cabBHpfHz: 44, cabBLpfHz: 45,
  cabBPan: 46, cabBLevelDb: 47, micBEnabled: 48, micBModel: 49, micBDistCm: 50,
  micBOffAxis: 51, micBConePos: 52, micBDrive: 53, micBPreDrive: 54, micBPhase: 55,
  micBPreModel: 56, roomEnabled: 57, roomType: 58, roomPanMode: 59, roomSize: 60,
  roomDistM: 61, roomDamp: 62, roomWidth: 63, roomLevel: 64, inputCal: 65,
  outputDb: 66, power: 67, roomSmash: 68,
  cabBDelayMs: 69, roomPreDelayMs: 70, roomLoCutHz: 71, roomHiCutHz: 72,
  fxLoopEnabled: 73, fxLoopMode: 74, fxLoopTime: 75, fxLoopFeedback: 76, fxLoopMix: 77,
  loadPickupModel: 78, loadWiring: 79, loadBleedType: 80, loadCablePreset: 81,
  loadDielectricLoss: 82, loadCouplingProfile: 83,
  cabACutOrder: 84, cabBCutOrder: 85,
  cabASpeaker: 86, cabBSpeaker: 87, micARear: 88, micBRear: 89,
  cabADelayMs: 90, cabPhaseAlign: 91,
  ampEnabled: 92, ampChassis: 93, ampBright: 94,
  preEqEnabled: 95, preEqHpHz: 96, preEqLowDb: 97, preEqMidDb: 98,
  preEqMidFreqHz: 99, preEqMidQ: 100, preEqHighDb: 101,
  ampOutImpedance: 102, cabAImpedance: 103, cabBImpedance: 104, cabWiring: 105,
  ampGainStages: 106, ampColdClipper: 107, ampStageVoicing: 108, ampToneStackPos: 109,
  ampPowerTubes: 110, ampNfbMode: 111, ampSagAmount: 112, ampVariacVolts: 113,
  gateMode: 114, odEnabled: 115, odModel: 116, odVoicing: 117,
  odDrive: 118, odTone: 119, odLevel: 120, ampMasterAutoGain: 121, ampQuality: 122, ampGain2: 123, ampGain3: 124,
};

function stubImports(module) {
  const imports = {};
  for (const d of WebAssembly.Module.imports(module)) {
    imports[d.module] = imports[d.module] || {};
    imports[d.module][d.name] = d.kind === 'function' ? () => 0 : undefined;
  }
  return imports;
}

function findMissingExports(exports) {
  if (!exports) return ['(no exports)'];
  const missing = [];
  for (const name of REQUIRED_EXPORTS) {
    if (typeof exports[name] !== 'function') missing.push(name);
  }
  if (!exports.memory || !exports.memory.buffer) missing.push('memory');
  return missing;
}

function parseStrictSlot(s) {
  return (typeof s === 'number' && Number.isInteger(s) && (s === 0 || s === 1)) ? s : -1;
}

function parseSafeSr(sr) {
  const n = Number(sr);
  return (Number.isFinite(n) && n > 0) ? n : 48000;
}

function isTypedView(v) {
  return ArrayBuffer.isView(v) && typeof v.subarray === 'function' && v.length > 0;
}

class WdCabWorklet extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.ready = false;
    this.failed = false;
    this.controlsDirty = false;
    this.smoothTransitionPending = false;
    this.pending = [];
    this.telemCountdown = 0;
    this.telemBuf = new Float32Array(TELEM_FLOATS);
    this.idleRestPublished = false;
    this.lastSagDb = NaN;
    // External cabinet-IR synthesis: off until the main thread opts in ('externalCabIr').
    // While on, a changed cab recipe posts one 'cabIrRequest' and keeps the previous IR
    // playing until the main thread answers with a matching 'cabIr'.
    this.externalCabIr = false;
    this.cabIrRequestedEpoch = [0, 0];
    this.cabIrRequestMsg = [0, 1].map(slot => ({
      type: 'cabIrRequest', slot, epoch: 0, sampleRate: 0,
      model: 0, speaker: 0, boxScale: 1, coneDamp: 1, loResDb: 0, hiResDb: 0,
    }));
    const fsWorklet = (typeof sampleRate === 'number' && Number.isFinite(sampleRate) && sampleRate > 0) ? sampleRate : 48000;
    this.fs = fsWorklet;
    this.maxBlock = MAX_WASM_BLOCK;
    this.telemPeriodQuanta = Math.max(6, Math.round(fsWorklet / (128 * 30))); // ~30 Hz telemetry/scope updates across sample rates
    const optResetSeq = options && options.processorOptions && typeof options.processorOptions.resetSeq === 'number' && Number.isFinite(options.processorOptions.resetSeq) ? options.processorOptions.resetSeq : 0;
    this.resetSeq = optResetSeq;
    this.port.onmessage = e => this.handle(e.data);

    const module = options && options.processorOptions ? options.processorOptions.module : null;
    WebAssembly.instantiate(module, module instanceof WebAssembly.Module ? stubImports(module) : {}).then(instance => {
      const wasm = instance ? instance.exports : null;
      const missing = findMissingExports(wasm);
      if (missing.length > 0) {
        throw new Error('wdcab.wasm ABI mismatch, missing export(s): ' + missing.join(', '));
      }
      // STANDALONE_WASM reactor entry point: runs static constructors.
      if (typeof wasm._initialize === 'function') {
        wasm._initialize();
      }
      this.wasm = wasm;
      this.wasm.wdcab_init(sampleRate);
      const maxBlock = this.wasm.wdcab_max_block();
      this.maxBlock = (Number.isInteger(maxBlock) && maxBlock > 0) ? maxBlock : MAX_WASM_BLOCK;
      // Functionally no-ops, but they make the engine compile these lazily-compiled exports
      // now instead of inside the first user-IR message on the audio thread.
      this.wasm.wdcab_apply_prepared_user_ir(-1, 0, 0, fsWorklet, 0, 0, 0, 0, 0);
      this.wasm.wdcab_clear_user_ir(0);
      this.wasm.wdcab_clear_user_ir_prepared(0, 0, 0, fsWorklet);
      this.wasm.wdcab_poll_cab_ir_request(0);
      this.wasm.wdcab_cab_recipe_epoch(0);
      this.wasm.wdcab_submit_cab_ir(-1, 0, fsWorklet, 0, 0, 1, 1, 0, 0, 0, 0);
      this.cabIrReq = this.wasm.wdcab_cab_ir_request_ptr() >> 3;
      this.refreshViews();
      this.ioL   = this.wasm.wdcab_io_l() >> 2;
      this.ioR   = this.wasm.wdcab_io_r() >> 2;
      this.telem = this.wasm.wdcab_telem() >> 2;
      const queued = this.pending.splice(0);
      for (const msg of queued) {
        this.dispatch(msg);
        if (this.failed) return;
      }
      if (this.controlsDirty) {
        this.apply();
      }
      this.wasm.wdcab_update_meters_only();
      this.refreshViews();
      this.lastSagDb = this.f32[this.telem + 2];
      this.ready = true;
      this.port.postMessage({ type: 'ready' });
    }).catch(err => {
      this.ready = false;
      this.failed = true;
      this.pending.length = 0;
      this.port.postMessage({ type: 'error', fatal: true, msgType: 'init', error: String(err && err.message ? err.message : err) });
    });
  }

  refreshViews() {
    if (!this.f32 || this.f32.buffer !== this.wasm.memory.buffer) {
      this.f32 = new Float32Array(this.wasm.memory.buffer);
      this.f64 = new Float64Array(this.wasm.memory.buffer);
    }
  }

  setExternalCabIr(enabled) {
    this.externalCabIr = !!enabled;
    this.wasm.wdcab_set_external_cab_ir(this.externalCabIr ? 1 : 0);
    this.cabIrRequestedEpoch[0] = 0;
    this.cabIrRequestedEpoch[1] = 0;
  }

  // Posts one request per changed recipe; the message objects are reused, so nothing is
  // allocated here.
  requestPendingCabIrs() {
    for (let slot = 0; slot < 2; slot++) {
      if (this.wasm.wdcab_poll_cab_ir_request(slot) !== 1) continue;
      this.refreshViews();
      const f64 = this.f64;
      const base = this.cabIrReq;
      const epoch = f64[base];
      if (epoch === this.cabIrRequestedEpoch[slot]) continue;
      this.cabIrRequestedEpoch[slot] = epoch;
      const req = this.cabIrRequestMsg[slot];
      req.epoch      = epoch;
      req.sampleRate = f64[base + 1];
      req.model      = f64[base + 2];
      req.speaker    = f64[base + 3];
      req.boxScale   = f64[base + 4];
      req.coneDamp   = f64[base + 5];
      req.loResDb    = f64[base + 6];
      req.hiResDb    = f64[base + 7];
      this.port.postMessage(req);
    }
  }

  handle(msg) {
    if (this.failed) return;
    if (!this.ready) {
      this.pending.push(msg);
      return;
    }
    this.dispatch(msg);
  }

  // A throw here is usually a Wasm trap. Without this catch it is lost and the UI assumes
  // the message was applied. A failed user-IR load only fails that slot; anything else
  // leaves the engine in an unknown state, so the worklet goes silent and reports it.
  dispatch(msg) {
    try {
      this.handleMessage(msg);
    } catch (err) {
      const msgType = (msg && typeof msg.type === 'string') ? msg.type : 'unknown';
      const fatal = msgType !== 'applyPreparedUserIr';
      if (fatal) {
        this.ready = false;
        this.failed = true;
        this.pending.length = 0;
      }
      this.port.postMessage({
        type: 'error',
        fatal,
        msgType,
        slot: parseStrictSlot(msg ? msg.slot : -1),
        seq: (msg && Number.isInteger(msg.seq)) ? msg.seq : 0,
        error: msgType + ': ' + String(err && err.message ? err.message : err),
      });
    }
  }

  canCopyF32(ptr, count) {
    if (!(ptr > 0) || !(count > 0)) return false;
    return (ptr >> 2) + count <= this.f32.length;
  }

  rejectUserIr(slot, seq, reason) {
    this.port.postMessage({ type: 'userIrRejected', slot, seq, reason, sampleRate: this.fs });
  }

  handleMessage(msg) {
    if (!msg) return;

    if (msg.type === 'controls') {
      this.idleRestPublished = false;
      let anyWritten = false;
      if (msg.params && typeof msg.params.length === 'number' && msg.params.length > 0) {
        const p = msg.params;
        const len = Math.min(NUM_PARAMS, Math.floor(p.length));
        for (let i = 0; i < len; i++) {
          const v = Number(p[i]);
          if (Number.isFinite(v)) {
            this.wasm.wdcab_set_param(i, v);
            anyWritten = true;
          }
        }
      }
      if (Array.isArray(msg.entries)) {
        for (let i = 0; i < msg.entries.length; i++) {
          const entry = msg.entries[i];
          if (!Array.isArray(entry) || entry.length < 2) continue;
          const k = entry[0];
          const v = Number(entry[1]);
          const idx = typeof k === 'number' ? k : PARAM_INDEX[k];
          if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < NUM_PARAMS && Number.isFinite(v)) {
            this.wasm.wdcab_set_param(idx, v);
            anyWritten = true;
          }
        }
      }
      if (anyWritten) {
        this.controlsDirty = true;
      }
      if (msg.smoothTransition) {
        this.smoothTransitionPending = true;
      }
    } else if (msg.type === 'setCabDelta') {
      this.idleRestPublished = false;
      const slot = parseStrictSlot(msg.slot);
      if (slot >= 0) {
        this.wasm.wdcab_set_cab_delta(slot, msg.enabled ? 1 : 0);
      }
    } else if (msg.type === 'param') {
      this.idleRestPublished = false;
      const idx = msg.idx;
      const val = Number(msg.val);
      if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < NUM_PARAMS && Number.isFinite(val)) {
        this.wasm.wdcab_set_param(idx, val);
        this.controlsDirty = true;
      }
    } else if (msg.type === 'reset') {
      this.idleRestPublished = false;
      if (this.controlsDirty) {
        this.apply();
      }
      this.wasm.wdcab_reset();
      this.wasm.wdcab_update_meters_only();
      this.refreshViews();
      this.lastSagDb = this.f32[this.telem + 2];
      if (typeof msg.resetSeq === 'number' && Number.isFinite(msg.resetSeq)) {
        this.resetSeq = msg.resetSeq;
      }
    } else if (msg.type === 'applyPreparedUserIr') {
      // The IR is always prepared on the main thread; the worklet only copies and swaps it.
      this.idleRestPublished = false;
      const slot = parseStrictSlot(msg.slot);
      if (slot < 0) return;
      const seq = Number.isInteger(msg.seq) ? msg.seq : 0;
      const irLen = (typeof msg.irLen === 'number' && Number.isInteger(msg.irLen)) ? msg.irLen : 0;
      const sr = parseSafeSr(msg.sampleRate);
      const irRev = msg.irRev;
      const ref48k = msg.ref48k;
      const magDb = msg.magDb;
      const phaseRad = msg.phaseRad;
      const wave = msg.wave;
      if (!isTypedView(irRev) || irLen <= 0) {
        this.rejectUserIr(slot, seq, 'invalid');
        return;
      }
      const revPtr = this.wasm.wdcab_prepared_ir_rev_ptr();
      const refPtr = this.wasm.wdcab_prepared_ir_ref_ptr();
      const magPtr = this.wasm.wdcab_prepared_ir_mag_ptr();
      const phasePtr = this.wasm.wdcab_prepared_ir_phase_ptr();
      const wavePtr = this.wasm.wdcab_prepared_ir_wave_ptr();
      this.refreshViews();
      const nRev = Math.min(irLen, irRev.length, 16384);
      if (!this.canCopyF32(revPtr, nRev)) {
        this.rejectUserIr(slot, seq, 'invalid');
        return;
      }
      this.f32.set(irRev.subarray(0, nRev), revPtr >> 2);
      let nRef = 0;
      if (isTypedView(ref48k) && refPtr) {
        const candRef = Math.min(ref48k.length, 8192);
        if (this.canCopyF32(refPtr, candRef)) {
          nRef = candRef;
          this.f32.set(ref48k.subarray(0, nRef), refPtr >> 2);
        }
      }
      let useMag = 0;
      if (isTypedView(magDb) && magDb.length >= 64 && this.canCopyF32(magPtr, 64)) {
        this.f32.set(magDb.subarray(0, 64), magPtr >> 2);
        useMag = magPtr;
      }
      let usePhase = 0;
      if (isTypedView(phaseRad) && phaseRad.length >= 64 && this.canCopyF32(phasePtr, 64)) {
        this.f32.set(phaseRad.subarray(0, 64), phasePtr >> 2);
        usePhase = phasePtr;
      }
      let useWave = 0;
      if (isTypedView(wave) && wave.length >= 128 && this.canCopyF32(wavePtr, 128)) {
        this.f32.set(wave.subarray(0, 128), wavePtr >> 2);
        useWave = wavePtr;
      }
      const rc = this.wasm.wdcab_apply_prepared_user_ir(
        slot,
        revPtr,
        nRev,
        sr,
        nRef > 0 ? refPtr : 0,
        nRef,
        useMag,
        usePhase,
        useWave
      );
      if (rc !== 1) {
        this.rejectUserIr(slot, seq, rc === PREPARED_IR_MISMATCH ? 'mismatch' : 'invalid');
      }
    } else if (msg.type === 'clearUserIr') {
      this.idleRestPublished = false;
      const slot = parseStrictSlot(msg.slot);
      if (slot >= 0) {
        const irLen = (typeof msg.irLen === 'number' && Number.isInteger(msg.irLen)) ? msg.irLen : 0;
        let cleared = false;
        if (isTypedView(msg.procIrRev) && irLen > 0) {
          const revPtr = this.wasm.wdcab_prepared_ir_rev_ptr();
          this.refreshViews();
          const nRev = Math.min(irLen, msg.procIrRev.length, 16384);
          if (this.canCopyF32(revPtr, nRev)) {
            this.f32.set(msg.procIrRev.subarray(0, nRev), revPtr >> 2);
            this.wasm.wdcab_clear_user_ir_prepared(slot, revPtr, nRev, parseSafeSr(msg.sampleRate));
            cleared = true;
          }
        }
        if (!cleared) {
          this.wasm.wdcab_clear_user_ir(slot);
        }
      }
    } else if (msg.type === 'externalCabIr') {
      // Apply queued controls first so the switch-over starts from a fully synthesized IR.
      if (this.controlsDirty) {
        this.apply();
      }
      this.setExternalCabIr(!!msg.enabled);
    } else if (msg.type === 'cabIr') {
      // Answer to a 'cabIrRequest'. A stale one (the recipe moved on) is dropped; the newer
      // request is already on its way.
      const slot = parseStrictSlot(msg.slot);
      if (slot < 0 || !this.externalCabIr) return;
      const epoch = Number(msg.epoch);
      const irLen = (typeof msg.irLen === 'number' && Number.isInteger(msg.irLen)) ? msg.irLen : 0;
      if (!Number.isFinite(epoch) || epoch !== this.wasm.wdcab_cab_recipe_epoch(slot)) return;
      let rc = 0;
      if (isTypedView(msg.irRev) && irLen > 0 && irLen <= msg.irRev.length && irLen <= 16384) {
        const revPtr = this.wasm.wdcab_prepared_ir_rev_ptr();
        this.refreshViews();
        if (this.canCopyF32(revPtr, irLen)) {
          this.f32.set(msg.irRev.subarray(0, irLen), revPtr >> 2);
          rc = this.wasm.wdcab_submit_cab_ir(
            slot, epoch, Number(msg.sampleRate),
            Number(msg.model) | 0, Number(msg.speaker) | 0,
            Number(msg.boxScale), Number(msg.coneDamp), Number(msg.loResDb), Number(msg.hiResDb),
            revPtr, irLen);
        }
      }
      if (rc !== 1 && this.wasm.wdcab_poll_cab_ir_request(slot) === 1) {
        // The awaited IR was unusable: fall back to synthesizing in the engine.
        this.setExternalCabIr(false);
        this.port.postMessage({ type: 'cabIrFallback', slot });
      } else if (rc === 1) {
        this.idleRestPublished = false;
      }
    }
  }

  apply(msg) {
    if (msg) {
      this.handleMessage(msg);
      return;
    }
    this.wasm.wdcab_apply();
    this.controlsDirty = false;
    if (this.externalCabIr) {
      this.requestPendingCabIrs();
    }
    if (this.smoothTransitionPending) {
      this.smoothTransitionPending = false;
      this.wasm.wdcab_request_smooth_transition();
    }
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const out   = outputs[0];
    if (!out || out.length === 0 || !out[0]) return true;
    const n = out[0].length;

    if (!this.ready) {
      for (let ch = 0; ch < out.length; ch++) {
        if (out[ch]) out[ch].fill(0);
      }
      return true;
    }

    if (this.controlsDirty) {
      this.apply();
    }

    const inChCount   = (input && input.length > 0) ? input.length : 0;
    const wasmInCount = Math.min(inChCount, 2);
    const outChCount  = out.length;

    const maxBlock = this.maxBlock;

    for (let offset = 0; offset < n; offset += maxBlock) {
      const chunkLen = Math.min(maxBlock, n - offset);
      this.refreshViews();
      const f32 = this.f32;

      f32.fill(0, this.ioL, this.ioL + chunkLen);
      f32.fill(0, this.ioR, this.ioR + chunkLen);

      if (inChCount <= 2) {
        const inL = (inChCount > 0 && input[0]) ? input[0] : null;
        const inR = (inChCount > 1 && input[1]) ? input[1] : null;
        if (inL && offset < inL.length) {
          const copyL = Math.min(chunkLen, inL.length - offset);
          f32.set(inL.subarray(offset, offset + copyL), this.ioL);
        }
        if (inR && offset < inR.length) {
          const copyR = Math.min(chunkLen, inR.length - offset);
          f32.set(inR.subarray(offset, offset + copyR), this.ioR);
        }
      } else {
        const scale = 1.0 / Math.sqrt(Math.ceil(inChCount * 0.5));
        const oddLast = (inChCount & 1) === 1;
        for (let ch = 0; ch < inChCount; ch++) {
          const src = input[ch];
          if (!src || offset >= src.length) continue;
          const copyN = Math.min(chunkLen, src.length - offset);
          if (oddLast && ch === inChCount - 1) {
            const cGain = scale * Math.SQRT1_2;
            for (let i = 0; i < copyN; i++) {
              const raw = src[offset + i];
              const s = Number.isFinite(raw) ? raw : 0.0;
              const v = s * cGain;
              f32[this.ioL + i] += v;
              f32[this.ioR + i] += v;
            }
          } else if ((ch & 1) === 0) {
            for (let i = 0; i < copyN; i++) {
              const raw = src[offset + i];
              const s = Number.isFinite(raw) ? raw : 0.0;
              f32[this.ioL + i] += s * scale;
            }
          } else {
            for (let i = 0; i < copyN; i++) {
              const raw = src[offset + i];
              const s = Number.isFinite(raw) ? raw : 0.0;
              f32[this.ioR + i] += s * scale;
            }
          }
        }
      }

      this.wasm.wdcab_process(chunkLen, wasmInCount, outChCount);

      this.refreshViews();
      const outF32 = this.f32;
      out[0].set(outF32.subarray(this.ioL, this.ioL + chunkLen), offset);
      if (out[1]) {
        out[1].set(outF32.subarray(this.ioR, this.ioR + chunkLen), offset);
      }
      for (let ch = 2; ch < out.length; ch++) {
        if (out[ch]) out[ch].fill(0, offset, offset + chunkLen);
      }
    }

    if (--this.telemCountdown <= 0) {
      this.telemCountdown = this.telemPeriodQuanta; // ~30 Hz active; 0 Hz when silent & settled
      this.wasm.wdcab_update_meters_only();
      this.refreshViews();
      const f32 = this.f32;
      const telemBase = this.telem;
      const telemBuf = this.telemBuf;
      for (let i = 0; i < 20; i++) {
        telemBuf[i] = f32[telemBase + i];
      }
      telemBuf[276] = f32[telemBase + 276];
      telemBuf[277] = f32[telemBase + 277];
      telemBuf[278] = f32[telemBase + 278];
      telemBuf[279] = f32[telemBase + 279];

      const sagDb = telemBuf[2];
      const sagSettled = sagDb < 0.02 || (Number.isFinite(this.lastSagDb) && Math.abs(sagDb - this.lastSagDb) < 5.0e-4);
      this.lastSagDb = sagDb;
      const settledAtRest =
        telemBuf[14] <= -89.5 && // inPeakDb
        telemBuf[15] <= -89.5 && // outPeakDb
        telemBuf[17] === 0 &&    // inClip
        telemBuf[18] === 0 &&    // outClip
        telemBuf[16] < 0.05 &&   // gateDepthDb
        telemBuf[7]  < 0.005 &&  // coneExcursionMm
        sagSettled &&            // sagReductionDb settled at quiescent rail
        Math.abs(telemBuf[6] - 25.0) < 0.15 && // voiceCoilTempC
        telemBuf[277] < 0.001 && // lowChugEnv
        telemBuf[278] < 0.001 && // midRiffEnv
        telemBuf[279] < 0.001;   // hiPickEnv

      if (settledAtRest && this.idleRestPublished) {
        return true;
      }
      this.idleRestPublished = settledAtRest;
      this.port.postMessage({ type: 'telemetry', data: telemBuf, metersOnly: true, resetSeq: this.resetSeq, blockSize: n });
    }
    return true;
  }
}

registerProcessor('wd-cab', WdCabWorklet);
