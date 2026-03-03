// =============================================================================
// routines.h
// User-editable routine definitions for FOC-Stim controller
//
// THIS IS THE FILE YOU EDIT to create new stimulation routines.
//
// Available commands:
//   CMD_START (box, mode)                  - Start signal output
//   CMD_STOP  (box)                        - Stop signal output
//   CMD_SET   (box, axis, value, interp)   - Set axis value (non-blocking)
//   CMD_WAIT  (ms)                         - Pause with keep-alive
//   CMD_RAMP  (box, axis, from, to, ms)    - Gradual change (blocking)
//   CMD_LOOP  (step, count)                - Loop (-1 = infinite)
//   CMD_END   ()                           - End of routine
//
// Boxes: BOX_A, BOX_B, BOX_BOTH
// Modes: MODE_3PHASE, MODE_4PHASE_ELEC
//
// Axes:
//   AX_AMPLITUDE     - Peak current in amps (start low! 0.05-0.3 typical)
//   AX_CARRIER_FREQ  - Carrier frequency in Hz (300-2000)
//   AX_PULSE_FREQ    - Pulse repetition rate in Hz
//   AX_PULSE_WIDTH   - Pulse width in carrier cycles
//   AX_PULSE_RISE    - Pulse rise time in cycles
//   AX_PULSE_RANDOM  - Random variation percentage
//   AX_ALPHA          - Position parameter alpha (0.0 - 1.0)
//   AX_BETA           - Position parameter beta  (0.0 - 1.0)
// =============================================================================

#ifndef FOCSTIM_ROUTINES_H
#define FOCSTIM_ROUTINES_H

#include "focstim_language.h"

// =============================================================================
// Routine 1: Gentle Pulse - Single box, gentle pulsing
// A simple introduction routine with low amplitude
// =============================================================================

const Step routine_gentle_pulse[] = {
  CMD_START (BOX_A, MODE_3PHASE),

  // Configure carrier and pulse parameters
  CMD_SET   (BOX_A, AX_CARRIER_FREQ, 700,  50),
  CMD_SET   (BOX_A, AX_PULSE_FREQ,   25,   50),
  CMD_SET   (BOX_A, AX_PULSE_WIDTH,  5,    50),
  CMD_SET   (BOX_A, AX_PULSE_RISE,   2,    50),

  // Slowly ramp up amplitude
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.0, 0.08, 3000),

  // Hold for 10 seconds
  CMD_WAIT  (10000),

  // Ramp back down
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.08, 0.0, 3000),

  CMD_STOP  (BOX_A),
  CMD_END   (),
};

// =============================================================================
// Routine 2: Dual Box Alternating
// Two boxes alternating in intensity - creates a "ping-pong" sensation
// =============================================================================

const Step routine_dual_alternate[] = {
  CMD_START (BOX_A, MODE_3PHASE),
  CMD_START (BOX_B, MODE_3PHASE),

  // Setup both boxes with same carrier parameters
  CMD_SET   (BOX_BOTH, AX_CARRIER_FREQ, 800,  50),
  CMD_SET   (BOX_BOTH, AX_PULSE_FREQ,   30,   50),
  CMD_SET   (BOX_BOTH, AX_PULSE_WIDTH,  5,    50),
  CMD_SET   (BOX_BOTH, AX_PULSE_RISE,   2,    50),

  // Initial amplitude: A up, B down
  CMD_SET   (BOX_A, AX_AMPLITUDE, 0.10, 50),
  CMD_SET   (BOX_B, AX_AMPLITUDE, 0.02, 50),
  CMD_WAIT  (500),

  // --- Alternating loop (step 9) ---
  // Phase 1: A fades down, B fades up
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.10, 0.02, 1500),
  CMD_RAMP  (BOX_B, AX_AMPLITUDE, 0.02, 0.10, 1500),
  CMD_WAIT  (300),

  // Phase 2: A fades up, B fades down
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.02, 0.10, 1500),
  CMD_RAMP  (BOX_B, AX_AMPLITUDE, 0.10, 0.02, 1500),
  CMD_WAIT  (300),

  // Repeat alternating 10 times
  CMD_LOOP  (9, 10),

  // Wind down
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.10, 0.0, 2000),
  CMD_RAMP  (BOX_B, AX_AMPLITUDE, 0.02, 0.0, 2000),

  CMD_STOP  (BOX_A),
  CMD_STOP  (BOX_B),
  CMD_END   (),
};

// =============================================================================
// Routine 3: Frequency Sweep
// Sweeps the carrier frequency from low to high on both boxes
// =============================================================================

const Step routine_freq_sweep[] = {
  CMD_START (BOX_BOTH, MODE_3PHASE),

  // Configure pulse parameters
  CMD_SET   (BOX_BOTH, AX_PULSE_FREQ,  35,   50),
  CMD_SET   (BOX_BOTH, AX_PULSE_WIDTH, 5,    50),
  CMD_SET   (BOX_BOTH, AX_PULSE_RISE,  2,    50),

  // Set initial carrier frequency and amplitude
  CMD_SET   (BOX_BOTH, AX_CARRIER_FREQ, 400, 50),
  CMD_SET   (BOX_BOTH, AX_AMPLITUDE, 0.06,   100),
  CMD_WAIT  (1000),

  // Sweep carrier frequency up (step 6)
  CMD_RAMP  (BOX_BOTH, AX_CARRIER_FREQ, 400, 1200, 4000),
  CMD_WAIT  (500),

  // Sweep carrier frequency down
  CMD_RAMP  (BOX_BOTH, AX_CARRIER_FREQ, 1200, 400, 4000),
  CMD_WAIT  (500),

  // Repeat sweep 5 times
  CMD_LOOP  (6, 5),

  // Stop
  CMD_RAMP  (BOX_BOTH, AX_AMPLITUDE, 0.06, 0.0, 2000),
  CMD_STOP  (BOX_BOTH),
  CMD_END   (),
};

// =============================================================================
// Routine 4: Position Rotation
// Rotates the stimulation position in a circle using alpha/beta
// =============================================================================

const Step routine_position_rotate[] = {
  CMD_START (BOX_A, MODE_3PHASE),

  // Setup parameters
  CMD_SET   (BOX_A, AX_CARRIER_FREQ, 750,  50),
  CMD_SET   (BOX_A, AX_PULSE_FREQ,   30,   50),
  CMD_SET   (BOX_A, AX_PULSE_WIDTH,  5,    50),
  CMD_SET   (BOX_A, AX_AMPLITUDE,    0.08, 100),
  CMD_WAIT  (500),

  // Rotate position: 4 quadrants (step 6)
  // Top
  CMD_SET   (BOX_A, AX_ALPHA, 0.5, 800),
  CMD_SET   (BOX_A, AX_BETA,  1.0, 800),
  CMD_WAIT  (1000),

  // Right
  CMD_SET   (BOX_A, AX_ALPHA, 1.0, 800),
  CMD_SET   (BOX_A, AX_BETA,  0.5, 800),
  CMD_WAIT  (1000),

  // Bottom
  CMD_SET   (BOX_A, AX_ALPHA, 0.5, 800),
  CMD_SET   (BOX_A, AX_BETA,  0.0, 800),
  CMD_WAIT  (1000),

  // Left
  CMD_SET   (BOX_A, AX_ALPHA, 0.0, 800),
  CMD_SET   (BOX_A, AX_BETA,  0.5, 800),
  CMD_WAIT  (1000),

  // Repeat rotation 8 times
  CMD_LOOP  (6, 8),

  // Center and stop
  CMD_SET   (BOX_A, AX_ALPHA, 0.5, 200),
  CMD_SET   (BOX_A, AX_BETA,  0.5, 200),
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.08, 0.0, 2000),
  CMD_STOP  (BOX_A),
  CMD_END   (),
};

// =============================================================================
// Routine 5: Synchronized Ramp
// Both boxes ramp together with slightly offset parameters
// =============================================================================

const Step routine_sync_ramp[] = {
  CMD_START (BOX_A, MODE_3PHASE),
  CMD_START (BOX_B, MODE_3PHASE),

  // Box A: lower carrier frequency
  CMD_SET   (BOX_A, AX_CARRIER_FREQ, 600,  50),
  CMD_SET   (BOX_A, AX_PULSE_FREQ,   25,   50),
  CMD_SET   (BOX_A, AX_PULSE_WIDTH,  6,    50),
  CMD_SET   (BOX_A, AX_PULSE_RISE,   2,    50),

  // Box B: higher carrier frequency for different feel
  CMD_SET   (BOX_B, AX_CARRIER_FREQ, 900,  50),
  CMD_SET   (BOX_B, AX_PULSE_FREQ,   25,   50),
  CMD_SET   (BOX_B, AX_PULSE_WIDTH,  4,    50),
  CMD_SET   (BOX_B, AX_PULSE_RISE,   1,    50),

  // Both ramp up together (step 10)
  CMD_RAMP  (BOX_BOTH, AX_AMPLITUDE, 0.0, 0.12, 4000),
  CMD_WAIT  (3000),

  // Both ramp down together
  CMD_RAMP  (BOX_BOTH, AX_AMPLITUDE, 0.12, 0.03, 3000),
  CMD_WAIT  (1000),

  // Repeat wave 6 times
  CMD_LOOP  (10, 6),

  // Final ramp down
  CMD_RAMP  (BOX_BOTH, AX_AMPLITUDE, 0.03, 0.0, 2000),

  CMD_STOP  (BOX_A),
  CMD_STOP  (BOX_B),
  CMD_END   (),
};

// =============================================================================
// Routine 6: Random Pulses
// Uses the random interval parameter for unpredictable stimulation
// =============================================================================

const Step routine_random_pulses[] = {
  CMD_START (BOX_A, MODE_3PHASE),
  CMD_START (BOX_B, MODE_3PHASE),

  // Box A: slow random pulses
  CMD_SET   (BOX_A, AX_CARRIER_FREQ,  800,  50),
  CMD_SET   (BOX_A, AX_PULSE_FREQ,    15,   50),
  CMD_SET   (BOX_A, AX_PULSE_WIDTH,   4,    50),
  CMD_SET   (BOX_A, AX_PULSE_RISE,    2,    50),
  CMD_SET   (BOX_A, AX_PULSE_RANDOM,  80,   50),   // 80% random variation

  // Box B: faster random pulses
  CMD_SET   (BOX_B, AX_CARRIER_FREQ,  650,  50),
  CMD_SET   (BOX_B, AX_PULSE_FREQ,    40,   50),
  CMD_SET   (BOX_B, AX_PULSE_WIDTH,   3,    50),
  CMD_SET   (BOX_B, AX_PULSE_RISE,    1,    50),
  CMD_SET   (BOX_B, AX_PULSE_RANDOM,  60,   50),   // 60% random variation

  // Ramp up both
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.0, 0.10, 3000),
  CMD_RAMP  (BOX_B, AX_AMPLITUDE, 0.0, 0.07, 3000),

  // Hold for 20 seconds
  CMD_WAIT  (20000),

  // Ramp down
  CMD_RAMP  (BOX_A, AX_AMPLITUDE, 0.10, 0.0, 3000),
  CMD_RAMP  (BOX_B, AX_AMPLITUDE, 0.07, 0.0, 3000),

  CMD_STOP  (BOX_A),
  CMD_STOP  (BOX_B),
  CMD_END   (),
};

// =============================================================================
// Routine table - Add your routines here
// =============================================================================

const Routine ROUTINES[] = {
  ROUTINE_ENTRY("Pulsation douce (1 boitier)",     routine_gentle_pulse),
  ROUTINE_ENTRY("Alternance double boitier",        routine_dual_alternate),
  ROUTINE_ENTRY("Balayage en frequence",            routine_freq_sweep),
  ROUTINE_ENTRY("Rotation de position",             routine_position_rotate),
  ROUTINE_ENTRY("Rampe synchronisee",               routine_sync_ramp),
  ROUTINE_ENTRY("Impulsions aleatoires",            routine_random_pulses),
};

const size_t NUM_ROUTINES = sizeof(ROUTINES) / sizeof(ROUTINES[0]);

#endif // FOCSTIM_ROUTINES_H
