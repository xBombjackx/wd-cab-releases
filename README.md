# Werewolf Dynamics — WD Cab / WD Amp (v0.5.0 Beta)
![Downloads](https://img.shields.io/github/downloads/xBombjackx/wd-cab-releases/total)

A guitar and bass amp head, front-end pedal and Pre-EQ rig, reactive speaker cabinet, virtual mic, console mic preamp, and studio room plugin — built around a live speaker motor. Available as **VST3** and **CLAP** for Windows (64-bit) and Linux (`x86_64` Beta), plus a live **WebAssembly** browser version.

**[Try WD Cab v0.5.0 Beta Live in Your Browser](https://xbombjackx.github.io/wd-cab-releases/)** · **[Download v0.5.0 Beta](https://github.com/xBombjackx/wd-cab-releases/releases/tag/v0.5.0)** · **[itch.io Page](https://xbombjackx.itch.io/wd-cab)**

<img src="assets/wd-cab-front.png" width="900" alt="WD Cab / WD Amp v0.5.0 faceplate">

---

## Two Ways to Run It (`WD AMP` vs. `CAB ONLY`)

- **`WD AMP` (Default — Raw Guitar or Bass DI):** Drop **WD Cab** straight onto a dry DI track for a full recorded rig: guitar pickup and cable input load (`WD Load`), noise gate, `Green` and `Horse` overdrives, 5-band Pre-EQ, seven built-in amp heads, pre-power-amp Studio FX Loop, live speaker motor, dual cabinets, virtual mics, console mic preamps, and studio room.
- **`CAB ONLY` (Toggle `WD AMP` Off in Header):** Bypasses the built-in amp head so you can run **WD Cab** after another amp head plugin (with its own cab IR off) or a hardware reactive load / preamp line out. Includes `6L6 · Tight` / `EL34 · Loose` amp damping, `5–120 W` wattage headroom, `4 Ω / 8 Ω / 16 Ω` impedance matching, and `Input Cal` (`-18` to `+18 dB`).

---

## What's Inside

- **Seven Built-In Amp Heads:** **Blackface**, **Plexi** (jumpered `High Vol` + `Norm Vol`), **British**, **Citrus** (`Body` + `HF Trim`), **Modern** (`Tight`), 3-knob **Nordic** (`Lo Gain` / `Hi Gain` / `Gain` + `KT88`), and **Solid** (active `Contour` + `Bite`, plus Rear Panel tube/MOSFET **Hybrid** mode), with `AUTO GAIN`, `LOCK` head across presets, and `Standard` / `HQ` quality (automatic `HQ` on offline DAW renders).
- **Front-End Pedals, 5-Band Pre-EQ & Studio FX Loop:** Keyed guitar noise gate (`Chug` / `Natural`), `Green` (`Classic` / `Hot`) and `Horse` (`Gold` / `Silver`) overdrives, 5-band Pre-EQ, and pre-power-amp **Spring** tank, **BBD** chorus/delay, and **Tape** echo.
- **Full-Pane Rear Panel (`REAR`):** Gain-stage, clipper, voicing, tone-stack position, power-tube, negative-feedback, `B+ Sag`, and `Variac` trims; `WD Load` guitar pickup, wiring, treble-bleed, and cable controls; `Auto / 4 / 8 / 16 Ω` amp output tap and `Parallel / Series` cab wiring; and per-cab `Box Tune`, `Cone Q`, `Lo Res`, `Hi Res`, `0–10 ms` `Delay`, `PRE / POST` cut order, `ALIGN`, and `Δ` Color Delta audition.
- **Live Speaker Motor & 13 Enclosures × 16 Mix-and-Match Speakers:** Real-time cone excursion, voice-coil heating, complex speaker impedance `Z(f)`, and per-cab cone breakup across 13 cabinets and 16 swappable speakers.
- **Custom `8192`-Tap `.wav` User IR Loader:** Browse or drag-and-drop `2048 / 4096 / 8192`-tap @ 48 kHz `.wav` IRs onto Cab A or Cab B (resampled up to 384 kHz and saved inside DAW projects and `.wdcab` files) while keeping the speaker motor and console mic preamps active.
- **2D Virtual Mics & 6 Console Mic Preamps:** Eight mics (`57`, `121`, `47`, `421`, `Wall`, `160`, `906`, `414`) with Front/Rear placement, cone position, distance, angle, SPL drive, and six console mic preamps (`Clean`, `73`, `12`, `76`, `REDD`, `Porta`).
- **Studio Room & Room Smash:** Four spaces (**Iso Booth**, **Wood Room**, **Chamber**, **Tiled Garage**) with `0–100 ms` Pre-Delay, Low/High Cut, pan routing (`Follow` / `Center` / `Opposite`), equal-power Room Mix, and level-matched Room Smash.
- **Workflow:** Instant **`A | B | COPY`** compare (saved in DAW sessions), **20 factory rigs**, double-click numeric entry on any knob, and portable **`.wdcab` / `.xml`** presets shared identically between native plugins and the browser demo.

---

## Release Highlights

- **v0.5.0 (Beta):** Seven built-in amp heads (`Blackface`, `Plexi`, `British`, `Citrus`, `Modern`, 3-knob `Nordic`, `Solid` + `Hybrid`), `WD AMP` default startup with 1-click `CAB ONLY`, front-end gate/overdrives/5-band Pre-EQ, `AUTO GAIN`, `LOCK` head, `Standard`/`HQ` quality, full-pane `REAR` panel, `Auto / 4 / 8 / 16 Ω` parallel/series cab wiring, 20 factory rigs, richer cabinet reflections and mic realism, recalibrated speaker heating, equal-power Room Mix, and smoother control sweeps. See the **[full v0.5.0 Beta release notes](https://github.com/xBombjackx/wd-cab-releases/releases/tag/v0.5.0)**.
- **v0.4.1:** Mix-and-match 16 speaker drivers across 13 cabinets, Front/Rear mic placement, Dual-Cab Phase Align, bidirectional Cab A/B Micro-Delay, Linux `x86_64` Beta builds, and DAW keystroke pass-through fixes.
- **v0.4.0 & v0.3.0:** Pre-power-amp Studio FX Loop (`Spring`, `BBD`, `Tape`), expanded `WD Load`, Pre/Post mic-preamp cab cuts, per-cab Color Delta (`Δ`), `A | B | COPY` compare, portable `.wdcab` presets, `8192`-tap User IRs, and Room Pre-Delay / Low-High Cut.

---

## Install

### Windows (10 / 11 64-bit)
1. Download `WDCab-v0.5.0-Windows-VST3-CLAP.zip` from **[GitHub Releases](https://github.com/xBombjackx/wd-cab-releases/releases/tag/v0.5.0)**.
2. Unzip and copy **one** plugin format:
   - **VST3:** Copy the `WD Cab.vst3` folder into `C:\Program Files\Common Files\VST3\WD Cab.vst3`
   - **CLAP:** Copy `WD Cab.clap` into `C:\Program Files\Common Files\CLAP\WD Cab.clap` (or `%LOCALAPPDATA%\Programs\Common\CLAP\WD Cab.clap`)
3. Rescan plugins in your DAW (`Werewolf Dynamics -> WD Cab`, 44.1 kHz – 384 kHz). Beta builds are not code-signed yet, so Windows SmartScreen may warn on first download.

### Linux (`x86_64` Beta)
Requires 64-bit Linux (`glibc 2.35+`, e.g., Ubuntu 22.04+) and `libwebkit2gtk-4.1-0` for the UI.
1. Download `WDCab-v0.5.0-Linux-x86_64-VST3-CLAP.tar.gz` from **[GitHub Releases](https://github.com/xBombjackx/wd-cab-releases/releases/tag/v0.5.0)**.
2. Extract and copy `vst3/WD Cab.vst3` into `~/.vst3/` or `clap/WD Cab.clap` into `~/.clap/`.

---

## Also from Werewolf Dynamics

- **[Werewolf Dynamics — Analog & Digital Suite](https://github.com/xBombjackx/werewolf-dynamics-releases)** — studio modules (VST3, CLAP, AU) with live browser demos, free.
- **[WD Film](https://github.com/xBombjackx/wdfilm-releases)** — analog film darkroom, DaVinci Resolve OpenFX plugin, OBS Studio filter, and WebGPU browser version.

---

## License

Freeware Beta — free for personal and commercial music production. See [`LICENSE.txt`](LICENSE.txt) and [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt).

Built with [JUCE](https://juce.com), [CLAP](https://github.com/free-audio/clap), and the Steinberg VST 3 SDK. VST is a registered trademark of Steinberg Media Technologies GmbH.
