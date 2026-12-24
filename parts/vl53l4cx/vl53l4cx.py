# SPDX-FileCopyrightText: 2017 Scott Shawcroft, written for Adafruit Industries
# SPDX-FileCopyrightText: Copyright (c) 2022 Carter Nelson for Adafruit Industries
# SPDX-License-Identifier: MIT
"""VL53L4CX time-of-flight distance sensor for MicroPython.

    from machine import I2C, Pin
    from vl53l4cx import VL53L4CX

    # Example pins for a Raspberry Pi Pico. Check your own board.
    i2c = I2C(0, sda=Pin(4), scl=Pin(5))
    sensor = VL53L4CX(i2c)

    while True:
        print(sensor.distance_mm(), "mm")     # -1 when nothing is in range

Ported from Adafruit's CircuitPython VL53L4CD library. The VL53L4CX runs the
VL53L4CD's simpler mode, which ST supports: the sensor works out one distance by
itself, up to about 1.3 m. The 6 m range and several targets at once that ST
quotes for this chip need their much larger C library.
"""

import struct
import time

__version__ = "1.0.0"

_I2C_ADDRESS = 0x0001
_VHV_TIMEOUT = 0x0008
_CONFIG_START = 0x002D
_GPIO_HV_MUX_CTRL = 0x0030
_GPIO_TIO_STATUS = 0x0031
_RANGE_CONFIG_A = 0x005E
_RANGE_CONFIG_B = 0x0061
_INTERMEASUREMENT = 0x006C
_INTERRUPT_CLEAR = 0x0086
_SYSTEM_START = 0x0087
_RANGE_STATUS = 0x0089
_DISTANCE = 0x0096
_OSC_FREQUENCY = 0x0006
_FIRMWARE_STATUS = 0x00E5
_MODEL_ID = 0x010F

# ST's start-up settings for registers 0x2D to 0x87.
_CONFIG = (
    b"\x12\x00\x00\x11\x02\x00\x02\x08\x00\x08\x10\x01\x01\x00\x00\x00"
    b"\x00\xff\x00\x0f\x00\x00\x00\x00\x00\x20\x0b\x00\x00\x02\x14\x21"
    b"\x00\x00\x05\x00\x00\x00\x00\xc8\x00\x00\x38\xff\x01\x00\x08\x00"
    b"\x00\x01\xcc\x07\x01\xf1\x05\x00\xa0\x00\x80\x08\x38\x00\x00\x00"
    b"\x00\x0f\x89\x00\x00\x00\x00\x00\x00\x00\x01\x07\x05\x06\x06\x00"
    b"\x00\x02\xc7\xff\x9b\x00\x00\x00\x01\x00\x00"
)

# What the sensor reports, turned into ST's published range status codes.
_STATUS = (
    b"\xff\xff\xff\x05\x02\x04\x01\x07\x03\x00\xff\xff"
    b"\x09\xff\xff\xff\xff\xff\x0a\x06\xff\xff\x0b\x0c"
)

_VALID = 0
_VALID_NO_WRAP_CHECK = 6


def range_config(budget_us, macro_period_us):
    """ST's packed timeout for registers A (period x16) and B (x12). Pure."""
    step = macro_period_us >> 6
    count = ((budget_us << 12) + (step >> 1)) // step - 1
    shift = 0
    while count >> 8:
        count >>= 1
        shift += 1
    return (shift << 8) | count


class VL53L4CX:
    """A VL53L4CX on an I2C bus. It measures all the time once made."""

    def __init__(self, i2c, address=0x29, timing_budget=50):
        self._i2c = i2c
        self.address = address
        self._ranging = False
        try:
            model = self._read(_MODEL_ID, 2)
        except OSError:
            raise OSError(
                "No VL53L4CX at address 0x%02x. Check SDA, SCL, GND and VIN." % address
            )
        if model != b"\xeb\xaa":
            raise OSError("The chip at address 0x%02x is not a VL53L4CX." % address)
        self._wait(lambda: self._read(_FIRMWARE_STATUS)[0] == 0x03, "start")
        self._write(_CONFIG_START, _CONFIG)
        # One throwaway measurement calibrates the sensor.
        self._write(_SYSTEM_START, b"\x40")
        self._wait(self.data_ready, "calibrate")
        self._clear()
        self.stop()
        self._write(_VHV_TIMEOUT, b"\x09")
        self._write(0x000B, b"\x00")
        self._write(0x0024, b"\x05\x00")
        self.set_timing_budget(timing_budget)
        self.start()

    # --- reading ----------------------------------------------------------

    def distance_mm(self):
        """Wait for the next measurement. Millimetres, or -1 for nothing in range."""
        if not self._ranging:
            self.start()
        self._wait(self.data_ready, "measure")
        status = self.status()
        mm = struct.unpack(">H", self._read(_DISTANCE, 2))[0]
        self._clear()
        return mm if status in (_VALID, _VALID_NO_WRAP_CHECK) else -1

    def distance_cm(self):
        """Wait for the next measurement. Centimetres, or -1 for nothing in range."""
        mm = self.distance_mm()
        return -1 if mm < 0 else mm / 10

    def data_ready(self):
        """True when a new measurement is waiting, so your loop needn't stop."""
        active_low = self._read(_GPIO_HV_MUX_CTRL)[0] & 0x10
        level = self._read(_GPIO_TIO_STATUS)[0] & 0x01
        return level == (0 if active_low else 1)

    def status(self):
        """ST's code for the last measurement: 0 is good, 255 is unknown."""
        raw = self._read(_RANGE_STATUS)[0] & 0x1F
        return _STATUS[raw] if raw < len(_STATUS) else 255

    # --- settings ---------------------------------------------------------

    def start(self):
        """Start measuring. Making the sensor already does this."""
        self._clear()
        self._write(_SYSTEM_START, b"\x21")
        self._ranging = True

    def stop(self):
        """Stop measuring, to save power."""
        self._write(_SYSTEM_START, b"\x00")
        self._ranging = False

    def set_timing_budget(self, ms):
        """How long each measurement takes, 10 to 200 ms. Longer is steadier."""
        if not 10 <= ms <= 200:
            raise ValueError("timing budget must be 10 to 200 ms")
        again = self._ranging
        if again:
            self.stop()
        osc = struct.unpack(">H", self._read(_OSC_FREQUENCY, 2))[0]
        if osc == 0:
            raise OSError("The VL53L4CX gave a bad clock reading. Turn it off and on.")
        macro_us = (2304 * (0x40000000 // osc)) >> 6
        budget_us = int(ms) * 1000 - 2500
        self._write(_INTERMEASUREMENT, b"\x00\x00\x00\x00")  # measure back to back
        self._write(
            _RANGE_CONFIG_A, struct.pack(">H", range_config(budget_us, macro_us * 16))
        )
        self._write(
            _RANGE_CONFIG_B, struct.pack(">H", range_config(budget_us, macro_us * 12))
        )
        if again:
            self.start()

    def set_address(self, address):
        """Move to a new I2C address until the power goes off.

        For two sensors on one bus: hold the second one's XSHUT pin low, change
        the first one's address, then let XSHUT go high.
        """
        self._write(_I2C_ADDRESS, bytes((address & 0x7F,)))
        self.address = address

    # --- plumbing ---------------------------------------------------------

    def _clear(self):
        self._write(_INTERRUPT_CLEAR, b"\x01")

    def _wait(self, ready, what):
        for _ in range(1000):
            if ready():
                return
            time.sleep_ms(1)
        raise OSError("The VL53L4CX took too long to %s." % what)

    def _write(self, reg, data):
        self._i2c.writeto_mem(self.address, reg, data, addrsize=16)

    def _read(self, reg, length=1):
        return self._i2c.readfrom_mem(self.address, reg, length, addrsize=16)
