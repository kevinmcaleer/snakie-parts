# VL53L4CX time-of-flight distance sensor

Measures distance by timing a pulse of invisible laser light. It is small,
quick and works in the dark.

## Wiring

| Pin | Connect to |
|-----|------------|
| VIN | 3V3 |
| GND | GND |
| SDA | SDA (I²C) |
| SCL | SCL (I²C) |
| XSHUT | leave unconnected, or a GPIO to switch the sensor off (low) |
| GPIO | leave unconnected (goes low when a measurement is ready) |

A STEMMA QT / Qwiic cable carries the first four for you.

## Quick start

Add the `vl53l4cx` library to the board, then:

```python
from machine import I2C, Pin
from vl53l4cx import VL53L4CX

i2c = I2C(0, sda=Pin(4), scl=Pin(5))   # Pico pins, check your board
sensor = VL53L4CX(i2c)

while True:
    print(sensor.distance_mm(), "mm")  # -1 when nothing is in range
```

## How far it sees

This library reads one distance, up to about **1.3 m**, using the mode the
VL53L4CX shares with the VL53L4CD. The 6 m range quoted for this chip needs ST's
own C library, which doesn't run in MicroPython.

## Tips

- Peel off the clear film over the sensor before first use.
- **Always -1**: nothing within range, or the target is dark or shiny.
- `sensor.set_timing_budget(100)` gives steadier readings, more slowly.
- Every sensor starts at address **0x29**. For two on one bus, use XSHUT and
  `set_address()`.
