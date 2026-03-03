// =============================================================================
// focstim_language.h
// Simple scripting language for FOC-Stim routines
//
// This file defines a DSL (Domain-Specific Language) that makes it easy to
// create stimulation routines without knowing the low-level protocol.
//
// USAGE EXAMPLE:
//   const Step my_routine[] = {
//     CMD_START  (BOX_A, MODE_3PHASE),
//     CMD_SET    (BOX_A, AX_CARRIER_FREQ, 800,  50),
//     CMD_SET    (BOX_A, AX_PULSE_FREQ,   30,   50),
//     CMD_SET    (BOX_A, AX_AMPLITUDE,    0.1,  100),
//     CMD_WAIT   (3000),
//     CMD_RAMP   (BOX_A, AX_AMPLITUDE, 0.1, 0.3, 5000),
//     CMD_STOP   (BOX_A),
//     CMD_END    (),
//   };
//
// =============================================================================

#ifndef FOCSTIM_LANGUAGE_H
#define FOCSTIM_LANGUAGE_H

#include "focstim_protocol.h"

// =============================================================================
// Target boxes
// =============================================================================

#define BOX_A    0
#define BOX_B    1
#define BOX_BOTH 2

// =============================================================================
// Output modes (from constants.proto: OutputMode)
// =============================================================================

#define MODE_3PHASE       2  // OUTPUT_THREEPHASE - standard 3-electrode mode
#define MODE_4PHASE       3  // OUTPUT_FOURPHASE (deprecated)
#define MODE_4PHASE_ELEC  4  // OUTPUT_FOURPHASE_INDIVIDUAL_ELECTRODES (V4 only)

// =============================================================================
// Axis identifiers (from constants.proto: AxisType)
// =============================================================================

// Position parameters (control where stimulation is felt)
#define AX_ALPHA          1   // AXIS_POSITION_ALPHA
#define AX_BETA           2   // AXIS_POSITION_BETA
#define AX_GAMMA          3   // AXIS_POSITION_GAMMA (4-phase only)

// Amplitude
#define AX_AMPLITUDE      11  // AXIS_WAVEFORM_AMPLITUDE_AMPS (peak current)

// Carrier & pulse parameters
#define AX_CARRIER_FREQ   20  // AXIS_CARRIER_FREQUENCY_HZ (typically 300-2000 Hz)
#define AX_PULSE_WIDTH    21  // AXIS_PULSE_WIDTH_IN_CYCLES
#define AX_PULSE_RISE     22  // AXIS_PULSE_RISE_TIME_CYCLES
#define AX_PULSE_FREQ     23  // AXIS_PULSE_FREQUENCY_HZ
#define AX_PULSE_RANDOM   24  // AXIS_PULSE_INTERVAL_RANDOM_PERCENT

// Calibration 3-phase
#define AX_CAL3_CENTER    30  // AXIS_CALIBRATION_3_CENTER
#define AX_CAL3_UP        31  // AXIS_CALIBRATION_3_UP
#define AX_CAL3_LEFT      32  // AXIS_CALIBRATION_3_LEFT

// Calibration 4-phase
#define AX_CAL4_A         41  // AXIS_CALIBRATION_4_A
#define AX_CAL4_B         42  // AXIS_CALIBRATION_4_B
#define AX_CAL4_C         43  // AXIS_CALIBRATION_4_C
#define AX_CAL4_D         44  // AXIS_CALIBRATION_4_D

// Individual electrode power (V4 only)
#define AX_ELEC_1         50  // AXIS_ELECTRODE_1_POWER
#define AX_ELEC_2         51  // AXIS_ELECTRODE_2_POWER
#define AX_ELEC_3         52  // AXIS_ELECTRODE_3_POWER
#define AX_ELEC_4         53  // AXIS_ELECTRODE_4_POWER

// =============================================================================
// Step types
// =============================================================================

enum StepType : uint8_t {
  STEP_START,   // Start signal generation on a box
  STEP_STOP,    // Stop signal generation on a box
  STEP_SET,     // Set an axis value (instant or interpolated)
  STEP_WAIT,    // Pause for a duration (with keep-alive)
  STEP_RAMP,    // Gradually change an axis value over time
  STEP_LOOP,    // Loop back to a previous step
  STEP_END      // End of routine
};

// =============================================================================
// Step structure
// =============================================================================

struct Step {
  StepType type;
  uint8_t  box;       // BOX_A, BOX_B, or BOX_BOTH
  uint8_t  axis;      // AX_* constant
  float    value;     // target value (or start value for RAMP)
  float    value2;    // end value for RAMP
  uint32_t duration;  // milliseconds (interpolation time, wait, or ramp duration)
  int16_t  param;     // extra: output mode for START, loop count for LOOP
};

// =============================================================================
// Command macros - the simple language
// =============================================================================

// Start signal on a box with the given output mode.
//   CMD_START(BOX_A, MODE_3PHASE)
#define CMD_START(box, mode) \
  { STEP_START, (box), 0, 0, 0, 0, (mode) }

// Stop signal on a box.
//   CMD_STOP(BOX_A)
#define CMD_STOP(box) \
  { STEP_STOP, (box), 0, 0, 0, 0, 0 }

// Set an axis to a value with interpolation over interp_ms.
// The FOC-Stim smoothly transitions to the target value.
// The engine immediately proceeds to the next step (non-blocking).
//   CMD_SET(BOX_A, AX_AMPLITUDE, 0.15, 100)
//   CMD_SET(BOX_BOTH, AX_CARRIER_FREQ, 800, 50)
#define CMD_SET(box, axis, val, interp_ms) \
  { STEP_SET, (box), (axis), (val), 0, (interp_ms), 0 }

// Wait (pause) for a duration in milliseconds.
// Sends periodic keep-alive messages to prevent timeout.
//   CMD_WAIT(2000)
#define CMD_WAIT(ms) \
  { STEP_WAIT, 0, 0, 0, 0, (ms), 0 }

// Gradually ramp an axis from 'from_val' to 'to_val' over 'ms' milliseconds.
// This is a blocking step: the engine waits until the ramp is complete.
// Sends periodic intermediate values (~every 50ms) for smooth transitions.
//   CMD_RAMP(BOX_A, AX_AMPLITUDE, 0.0, 0.3, 5000)
#define CMD_RAMP(box, axis, from_val, to_val, ms) \
  { STEP_RAMP, (box), (axis), (from_val), (to_val), (ms), 0 }

// Loop back to step 'target_step' (0-indexed) for 'count' iterations.
// Use count = -1 for infinite loop.
//   CMD_LOOP(2, 5)    // repeat from step 2, 5 more times
//   CMD_LOOP(0, -1)   // infinite loop from start
#define CMD_LOOP(target_step, count) \
  { STEP_LOOP, 0, 0, 0, 0, (uint32_t)(target_step), (count) }

// End of routine. Always the last step.
//   CMD_END()
#define CMD_END() \
  { STEP_END, 0, 0, 0, 0, 0, 0 }

// =============================================================================
// Routine descriptor (name + steps)
// =============================================================================

struct Routine {
  const char*  name;
  const Step*  steps;
  size_t       numSteps;
};

// Helper macro to declare a routine entry
#define ROUTINE_ENTRY(routine_name, routine_array) \
  { routine_name, routine_array, sizeof(routine_array) / sizeof(routine_array[0]) }

// =============================================================================
// Routine Engine
// =============================================================================

// How often to send updates during RAMP (ms)
#define RAMP_UPDATE_INTERVAL  50

// How often to send keep-alive during WAIT (ms)
#define KEEPALIVE_INTERVAL   200

class RoutineEngine {
public:
  FocStimBox& boxA;
  FocStimBox& boxB;

  RoutineEngine(FocStimBox& a, FocStimBox& b)
    : boxA(a), boxB(b), running(false), steps(NULL), numSteps(0),
      currentStep(0), stepStarted(false),
      lastAmplitudeA(0), lastAmplitudeB(0) {}

  void loadRoutine(const Step* routine, size_t count) {
    steps = routine;
    numSteps = count;
    currentStep = 0;
    running = true;
    stepStarted = false;
    lastAmplitudeA = 0;
    lastAmplitudeB = 0;
    memset(loopCounters, 0, sizeof(loopCounters));
    lastKeepAlive = millis();
  }

  void stop() {
    if (running) {
      boxA.signalStop();
      boxB.signalStop();
      running = false;
    }
  }

  bool isRunning() const { return running; }
  size_t getCurrentStep() const { return currentStep; }

  // Call this in loop(). Processes the current step and advances when ready.
  void update() {
    if (!running || currentStep >= numSteps) {
      running = false;
      return;
    }

    // Drain incoming data from both boxes
    boxA.drain();
    boxB.drain();

    const Step& s = steps[currentStep];

    switch (s.type) {

      case STEP_START:
        doSignalStart(s.box, s.param);
        advance();
        break;

      case STEP_STOP:
        doSignalStop(s.box);
        advance();
        break;

      case STEP_SET:
        doAxisMoveTo(s.box, s.axis, s.value, s.duration);
        trackAmplitude(s.box, s.axis, s.value);
        advance();
        break;

      case STEP_WAIT:
        processWait(s);
        break;

      case STEP_RAMP:
        processRamp(s);
        break;

      case STEP_LOOP:
        processLoop(s);
        break;

      case STEP_END:
      default:
        running = false;
        break;
    }
  }

private:
  bool running;
  const Step* steps;
  size_t numSteps;
  size_t currentStep;

  // Per-step state
  bool stepStarted;
  uint32_t stepTimestamp;
  uint32_t lastKeepAlive;
  uint32_t rampLastSend;

  // Track last amplitude per box for keep-alive
  float lastAmplitudeA;
  float lastAmplitudeB;

  // Loop counters (supports up to 8 nested/sequential loops)
  int16_t loopCounters[8];

  void advance() {
    currentStep++;
    stepStarted = false;
  }

  // --- Command dispatch (no lambdas, AVR-compatible) ---

  void doSignalStart(uint8_t box, uint8_t mode) {
    if (box == BOX_A || box == BOX_BOTH) boxA.signalStart(mode);
    if (box == BOX_B || box == BOX_BOTH) boxB.signalStart(mode);
  }

  void doSignalStop(uint8_t box) {
    if (box == BOX_A || box == BOX_BOTH) boxA.signalStop();
    if (box == BOX_B || box == BOX_BOTH) boxB.signalStop();
  }

  void doAxisMoveTo(uint8_t box, uint8_t axis, float value, uint32_t interval) {
    if (box == BOX_A || box == BOX_BOTH) boxA.axisMoveTo(axis, value, interval);
    if (box == BOX_B || box == BOX_BOTH) boxB.axisMoveTo(axis, value, interval);
  }

  // Track amplitude when SET/RAMP commands change it
  void trackAmplitude(uint8_t box, uint8_t axis, float value) {
    if (axis != AX_AMPLITUDE) return;
    if (box == BOX_A || box == BOX_BOTH) lastAmplitudeA = value;
    if (box == BOX_B || box == BOX_BOTH) lastAmplitudeB = value;
  }

  // --- Step processors ---

  void processWait(const Step& s) {
    if (!stepStarted) {
      stepStarted = true;
      stepTimestamp = millis();
      lastKeepAlive = millis();
    }
    uint32_t elapsed = millis() - stepTimestamp;
    if (elapsed >= s.duration) {
      advance();
    } else {
      // Send periodic keep-alive to prevent FOC-Stim timeout
      if (millis() - lastKeepAlive >= KEEPALIVE_INTERVAL) {
        sendKeepAlive();
        lastKeepAlive = millis();
      }
    }
  }

  void processRamp(const Step& s) {
    if (!stepStarted) {
      stepStarted = true;
      stepTimestamp = millis();
      rampLastSend = 0;
      // Send initial value
      doAxisMoveTo(s.box, s.axis, s.value, RAMP_UPDATE_INTERVAL);
      trackAmplitude(s.box, s.axis, s.value);
      rampLastSend = millis();
    }

    uint32_t elapsed = millis() - stepTimestamp;

    if (elapsed >= s.duration) {
      // Send final value to ensure we reach the target
      doAxisMoveTo(s.box, s.axis, s.value2, RAMP_UPDATE_INTERVAL);
      trackAmplitude(s.box, s.axis, s.value2);
      advance();
    } else if (millis() - rampLastSend >= RAMP_UPDATE_INTERVAL) {
      // Send interpolated value
      float t = (float)elapsed / (float)s.duration;
      float val = s.value + t * (s.value2 - s.value);
      uint32_t remaining = s.duration - elapsed;
      uint32_t interp = (RAMP_UPDATE_INTERVAL < remaining)
                        ? RAMP_UPDATE_INTERVAL : remaining;
      doAxisMoveTo(s.box, s.axis, val, interp);
      trackAmplitude(s.box, s.axis, val);
      rampLastSend = millis();
    }
  }

  void processLoop(const Step& s) {
    uint32_t targetStep = s.duration; // target step index stored in duration
    int16_t count = s.param;
    uint8_t loopIdx = currentStep % 8; // map to counter slot

    if (count == -1) {
      // Infinite loop
      currentStep = targetStep;
      stepStarted = false;
    } else {
      if (loopCounters[loopIdx] == 0) {
        // First time reaching this LOOP: initialize counter
        loopCounters[loopIdx] = count;
      }

      if (loopCounters[loopIdx] > 0) {
        loopCounters[loopIdx]--;
        currentStep = targetStep;
        stepStarted = false;
      } else {
        // Loop exhausted: reset and move on
        loopCounters[loopIdx] = 0;
        advance();
      }
    }
  }

  // Re-send last known amplitude to keep the connection alive
  void sendKeepAlive() {
    boxA.axisMoveTo(AX_AMPLITUDE, lastAmplitudeA, KEEPALIVE_INTERVAL);
    boxB.axisMoveTo(AX_AMPLITUDE, lastAmplitudeB, KEEPALIVE_INTERVAL);
  }
};

#endif // FOCSTIM_LANGUAGE_H
