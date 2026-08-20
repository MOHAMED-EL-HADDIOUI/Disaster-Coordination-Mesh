---
name: Disaster mesh safety model
description: Durable product constraint for the disaster coordination tool.
---

The coordination console must preserve uncertainty at every transport boundary: local, queued, relayed, and acknowledged are distinct states, and simulated transport must never be presented as real delivery.

**Why:** In disaster response, false confidence about a message or handoff can be more harmful than a visible delay.

**How to apply:** Any future SMS, Bluetooth, Wi-Fi Direct, or LoRa adapter should map its real acknowledgements into the existing state model and retain a clear offline fallback.