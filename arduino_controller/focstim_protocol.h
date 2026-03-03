// =============================================================================
// focstim_protocol.h
// FOC-Stim communication protocol for Arduino controller
//
// Implements the full protocol stack:
//   - CRC16-CCITT (matching FOC-Stim firmware)
//   - HDLC framing (transmit + receive/drain)
//   - Protobuf encoding for supported messages
//   - FocStimBox class for high-level device control
//
// Compatible with FOC-Stim V1 (B-G431B-ESC1) and V4 (custom PCB)
// Serial: 115200 baud, 8N1
//
// NOTE: If connecting Arduino (5V logic) to FOC-Stim (3.3V logic),
//       use a bidirectional level shifter on TX/RX lines.
// =============================================================================

#ifndef FOCSTIM_PROTOCOL_H
#define FOCSTIM_PROTOCOL_H

#include <Arduino.h>
#include <string.h>

// PROGMEM support: on AVR, store CRC table in flash to save RAM
#ifdef __AVR__
  #include <avr/pgmspace.h>
  #define CRC_READ(addr) pgm_read_word(addr)
#else
  #ifndef PROGMEM
    #define PROGMEM
  #endif
  #define CRC_READ(addr) (*(addr))
#endif

// =============================================================================
// CRC16-CCITT
// Identical table to the FOC-Stim firmware (lib/hdlc/CRC16_CCITT.cpp)
// =============================================================================

static const uint16_t CRC16_TAB[] PROGMEM = {
  0x0000, 0x1189, 0x2312, 0x329B, 0x4624, 0x57AD, 0x6536, 0x74BF,
  0x8C48, 0x9DC1, 0xAF5A, 0xBED3, 0xCA6C, 0xDBE5, 0xE97E, 0xF8F7,
  0x1081, 0x0108, 0x3393, 0x221A, 0x56A5, 0x472C, 0x75B7, 0x643E,
  0x9CC9, 0x8D40, 0xBFDB, 0xAE52, 0xDAED, 0xCB64, 0xF9FF, 0xE876,
  0x2102, 0x308B, 0x0210, 0x1399, 0x6726, 0x76AF, 0x4434, 0x55BD,
  0xAD4A, 0xBCC3, 0x8E58, 0x9FD1, 0xEB6E, 0xFAE7, 0xC87C, 0xD9F5,
  0x3183, 0x200A, 0x1291, 0x0318, 0x77A7, 0x662E, 0x54B5, 0x453C,
  0xBDCB, 0xAC42, 0x9ED9, 0x8F50, 0xFBEF, 0xEA66, 0xD8FD, 0xC974,
  0x4204, 0x538D, 0x6116, 0x709F, 0x0420, 0x15A9, 0x2732, 0x36BB,
  0xCE4C, 0xDFC5, 0xED5E, 0xFCD7, 0x8868, 0x99E1, 0xAB7A, 0xBAF3,
  0x5285, 0x430C, 0x7197, 0x601E, 0x14A1, 0x0528, 0x37B3, 0x263A,
  0xDECD, 0xCF44, 0xFDDF, 0xEC56, 0x98E9, 0x8960, 0xBBFB, 0xAA72,
  0x6306, 0x728F, 0x4014, 0x519D, 0x2522, 0x34AB, 0x0630, 0x17B9,
  0xEF4E, 0xFEC7, 0xCC5C, 0xDDD5, 0xA96A, 0xB8E3, 0x8A78, 0x9BF1,
  0x7387, 0x620E, 0x5095, 0x411C, 0x35A3, 0x242A, 0x16B1, 0x0738,
  0xFFCF, 0xEE46, 0xDCDD, 0xCD54, 0xB9EB, 0xA862, 0x9AF9, 0x8B70,
  0x8408, 0x9581, 0xA71A, 0xB693, 0xC22C, 0xD3A5, 0xE13E, 0xF0B7,
  0x0840, 0x19C9, 0x2B52, 0x3ADB, 0x4E64, 0x5FED, 0x6D76, 0x7CFF,
  0x9489, 0x8500, 0xB79B, 0xA612, 0xD2AD, 0xC324, 0xF1BF, 0xE036,
  0x18C1, 0x0948, 0x3BD3, 0x2A5A, 0x5EE5, 0x4F6C, 0x7DF7, 0x6C7E,
  0xA50A, 0xB483, 0x8618, 0x9791, 0xE32E, 0xF2A7, 0xC03C, 0xD1B5,
  0x2942, 0x38CB, 0x0A50, 0x1BD9, 0x6F66, 0x7EEF, 0x4C74, 0x5DFD,
  0xB58B, 0xA402, 0x9699, 0x8710, 0xF3AF, 0xE226, 0xD0BD, 0xC134,
  0x39C3, 0x284A, 0x1AD1, 0x0B58, 0x7FE7, 0x6E6E, 0x5CF5, 0x4D7C,
  0xC60C, 0xD785, 0xE51E, 0xF497, 0x8028, 0x91A1, 0xA33A, 0xB2B3,
  0x4A44, 0x5BCD, 0x6956, 0x78DF, 0x0C60, 0x1DE9, 0x2F72, 0x3EFB,
  0xD68D, 0xC704, 0xF59F, 0xE416, 0x90A9, 0x8120, 0xB3BB, 0xA232,
  0x5AC5, 0x4B4C, 0x79D7, 0x685E, 0x1CE1, 0x0D68, 0x3FF3, 0x2E7A,
  0xE70E, 0xF687, 0xC41C, 0xD595, 0xA12A, 0xB0A3, 0x8238, 0x93B1,
  0x6B46, 0x7ACF, 0x4854, 0x59DD, 0x2D62, 0x3CEB, 0x0E70, 0x1FF9,
  0xF78F, 0xE606, 0xD49D, 0xC514, 0xB1AB, 0xA022, 0x92B9, 0x8330,
  0x7BC7, 0x6A4E, 0x58D5, 0x495C, 0x3DE3, 0x2C6A, 0x1EF1, 0x0F78
};

// =============================================================================
// Minimal Protobuf Encoder
// Supports: varint, fixed32 (float), length-delimited (submessages)
// =============================================================================

class PbBuffer {
public:
  uint8_t data[128];
  size_t len;

  PbBuffer() : len(0) {}
  void reset() { len = 0; }
  size_t size() const { return len; }
  const uint8_t* buf() const { return data; }

  void writeVarint(uint32_t v) {
    while (v > 0x7F) {
      data[len++] = (v & 0x7F) | 0x80;
      v >>= 7;
    }
    data[len++] = v;
  }

  void writeTag(uint32_t field, uint8_t wireType) {
    writeVarint((field << 3) | wireType);
  }

  // Wire type 0: varint field
  void writeUint32Field(uint32_t field, uint32_t value) {
    writeTag(field, 0);
    writeVarint(value);
  }

  // Wire type 5: 32-bit fixed (IEEE 754 float)
  void writeFloatField(uint32_t field, float value) {
    writeTag(field, 5);
    uint32_t bits;
    memcpy(&bits, &value, sizeof(bits));
    data[len++] = bits & 0xFF;
    data[len++] = (bits >> 8) & 0xFF;
    data[len++] = (bits >> 16) & 0xFF;
    data[len++] = (bits >> 24) & 0xFF;
  }

  // Wire type 2: length-delimited (embedded message)
  void writeSubmessage(uint32_t field, const PbBuffer& inner) {
    writeTag(field, 2);
    writeVarint(inner.size());
    memcpy(data + len, inner.buf(), inner.size());
    len += inner.size();
  }
};

// =============================================================================
// FocStimBox - High-level interface to a single FOC-Stim device
// =============================================================================

// HDLC constants
#define HDLC_FLAG  0x7E  // '~' - frame delimiter
#define HDLC_ESC   0x7D  // '}' - escape character
#define HDLC_XOR   0x20  // XOR mask for escaped bytes

class FocStimBox {
public:
  HardwareSerial& serial;
  const char* name;
  uint32_t nextRequestId;

  FocStimBox(HardwareSerial& s, const char* boxName)
    : serial(s), name(boxName), nextRequestId(1) {}

  void begin(uint32_t baud = 115200) {
    serial.begin(baud);
  }

  // --- High-level commands ---

  void signalStart(uint8_t mode) {
    PbBuffer inner;
    inner.writeUint32Field(1, mode); // RequestSignalStart.mode

    PbBuffer request;
    request.writeUint32Field(1, nextRequestId++); // Request.id
    request.writeSubmessage(502, inner);           // Request.request_signal_start

    PbBuffer rpc;
    rpc.writeSubmessage(2, request); // RpcMessage.request

    sendHdlcFrame(rpc.buf(), rpc.size());
  }

  void signalStop() {
    PbBuffer inner; // RequestSignalStop has no fields

    PbBuffer request;
    request.writeUint32Field(1, nextRequestId++);
    request.writeSubmessage(503, inner);

    PbBuffer rpc;
    rpc.writeSubmessage(2, request);

    sendHdlcFrame(rpc.buf(), rpc.size());
  }

  void axisMoveTo(uint8_t axis, float value, uint32_t interval_ms) {
    PbBuffer inner;
    inner.writeUint32Field(1, axis);        // RequestAxisMoveTo.axis
    inner.writeFloatField(3, value);        // RequestAxisMoveTo.value
    inner.writeUint32Field(4, interval_ms); // RequestAxisMoveTo.interval

    PbBuffer request;
    request.writeUint32Field(1, nextRequestId++);
    request.writeSubmessage(5, inner); // Request.request_axis_move_to

    PbBuffer rpc;
    rpc.writeSubmessage(2, request);

    sendHdlcFrame(rpc.buf(), rpc.size());
  }

  // Drain incoming data to prevent serial buffer overflow.
  // The FOC-Stim sends continuous notifications (currents, battery, etc.)
  void drain() {
    while (serial.available()) {
      serial.read();
    }
  }

private:
  void sendHdlcFrame(const uint8_t* data, size_t len) {
    uint16_t crc = 0xFFFF; // CRC_INIT

    serial.write(HDLC_FLAG);

    for (size_t i = 0; i < len; i++) {
      crc = (crc >> 8) ^ CRC_READ(&CRC16_TAB[(crc ^ data[i]) & 0xFF]);
      hdlcEscapeWrite(data[i]);
    }

    crc ^= 0xFFFF; // CRC_FINALXOR
    hdlcEscapeWrite(crc & 0xFF);
    hdlcEscapeWrite((crc >> 8) & 0xFF);

    serial.write(HDLC_FLAG);
  }

  void hdlcEscapeWrite(uint8_t byte) {
    if (byte == HDLC_FLAG || byte == HDLC_ESC) {
      serial.write(HDLC_ESC);
      serial.write((uint8_t)(byte ^ HDLC_XOR));
    } else {
      serial.write(byte);
    }
  }
};

#endif // FOCSTIM_PROTOCOL_H
