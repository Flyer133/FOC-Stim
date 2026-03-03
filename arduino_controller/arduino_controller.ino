// =============================================================================
// arduino_controller.ino
// FOC-Stim Dual Box Controller
//
// Controls two FOC-Stim devices from a single Arduino board.
// Routines are defined in routines.h using a simple command language.
//
// HARDWARE SETUP (Arduino Mega 2560):
//   Serial  (USB)      -> Debug console / routine selection
//   Serial1 (pins 19/18) -> FOC-Stim Box A (TX1=18, RX1=19)
//   Serial2 (pins 17/16) -> FOC-Stim Box B (TX2=16, RX2=17)
//
// IMPORTANT: Arduino Mega is 5V logic, FOC-Stim STM32 is 3.3V logic.
//            Use bidirectional level shifters on TX/RX lines!
//
// SERIAL CONSOLE:
//   Open Serial Monitor at 115200 baud.
//   Type the routine number to start, 's' to stop.
//
// TO ADD NEW ROUTINES:
//   Edit routines.h - follow the existing examples.
// =============================================================================

#include "focstim_language.h"
#include "routines.h"

// =============================================================================
// Configuration
// =============================================================================

// Serial ports for FOC-Stim boxes (change for different Arduino boards)
#define SERIAL_BOX_A  Serial1
#define SERIAL_BOX_B  Serial2

// Baud rate for FOC-Stim communication
#define FOCSTIM_BAUD  115200

// Baud rate for debug console (USB)
#define DEBUG_BAUD    115200

// =============================================================================
// Global objects
// =============================================================================

FocStimBox boxA(SERIAL_BOX_A, "Box A");
FocStimBox boxB(SERIAL_BOX_B, "Box B");
RoutineEngine engine(boxA, boxB);

// =============================================================================
// Setup
// =============================================================================

void setup() {
  // Debug console
  Serial.begin(DEBUG_BAUD);
  while (!Serial && millis() < 3000) {
    ; // Wait for USB serial (up to 3 seconds)
  }

  // FOC-Stim serial ports
  boxA.begin(FOCSTIM_BAUD);
  boxB.begin(FOCSTIM_BAUD);

  delay(500); // Let serial ports stabilize

  printBanner();
  printMenu();
}

// =============================================================================
// Main loop
// =============================================================================

void loop() {
  // Process routine engine
  if (engine.isRunning()) {
    engine.update();

    // Check if routine just finished
    if (!engine.isRunning()) {
      Serial.println(F("\n--- Routine terminee ---"));
      printMenu();
    }
  }

  // Process user input from debug console
  if (Serial.available()) {
    handleUserInput();
  }
}

// =============================================================================
// Serial console UI
// =============================================================================

void printBanner() {
  Serial.println(F(""));
  Serial.println(F("========================================"));
  Serial.println(F("   FOC-Stim - Controleur Double Boitier"));
  Serial.println(F("========================================"));
  Serial.println(F(""));
  Serial.println(F("Box A -> Serial1 (pins 18/19)"));
  Serial.println(F("Box B -> Serial2 (pins 16/17)"));
  Serial.println(F(""));
}

void printMenu() {
  Serial.println(F("--- Routines disponibles ---"));
  for (size_t i = 0; i < NUM_ROUTINES; i++) {
    Serial.print(F("  "));
    Serial.print(i + 1);
    Serial.print(F(". "));
    Serial.println(ROUTINES[i].name);
  }
  Serial.println(F(""));
  Serial.println(F("Tapez le numero pour demarrer, 's' pour arreter."));
  Serial.print(F("> "));
}

void handleUserInput() {
  char c = Serial.read();

  // Ignore whitespace
  if (c == '\n' || c == '\r' || c == ' ') return;

  if (c == 's' || c == 'S') {
    // Stop current routine
    if (engine.isRunning()) {
      engine.stop();
      Serial.println(F("STOP"));
      Serial.println(F("--- Routine arretee ---"));
    } else {
      Serial.println(F("Aucune routine en cours."));
    }
    printMenu();
    return;
  }

  if (c == 'h' || c == 'H' || c == '?') {
    printBanner();
    printMenu();
    return;
  }

  // Try to parse routine number
  int routineIdx = c - '1'; // '1' -> 0, '2' -> 1, etc.

  if (routineIdx >= 0 && routineIdx < (int)NUM_ROUTINES) {
    if (engine.isRunning()) {
      engine.stop();
      Serial.println(F("(routine precedente arretee)"));
      delay(100);
    }

    const Routine& r = ROUTINES[routineIdx];
    Serial.print(F("\n>>> Demarrage: "));
    Serial.println(r.name);
    Serial.print(F("    ("));
    Serial.print(r.numSteps);
    Serial.println(F(" etapes)"));
    Serial.println(F("    Tapez 's' pour arreter.\n"));

    engine.loadRoutine(r.steps, r.numSteps);
  } else {
    Serial.println(F("Choix invalide. Tapez 'h' pour l'aide."));
    Serial.print(F("> "));
  }
}
