# How the tools read the catalogue

One catalogue of parts for Snakie, kevsrobots.com, BetterCAD and Projects 2.0 (Snakie epic #1445). A part's wiring, photos, 3D model, parts-list entry and code library are one thing with one id, everywhere. This page is the contract each tool builds against.

## The part id

- The **folder name** under `parts/` is the id: lowercase letters, numbers and dashes, 2 to 64 characters (`hc-sr04`, `raspberry-pi-zero-2w`). No maker prefix: the maker is the `manufacturer` field.
- An id never changes. If a part was known by another name, list it under `aliases:` in its `parts.yml`. Tools look a name up as an id first, then as an alias. An alias can't be another part's id or alias; the check refuses it.
- Ids other tools already use:

| BetterCAD | snakie-parts |
| --- | --- |
| `sg90`, `tt-motor`, `hc-sr04`, `pico`, `pico-w` | the same |
| `n20` | `n20-motor` |
| `pi-zero-2-w` | `raspberry-pi-zero-2w` |
| `18650` | `battery-18650` |
| `mg90s`, `mg996r`, `pi4`, `pi5`, `608`, `623` | not in the catalogue yet: send them as new parts |

## The folder

See the README's layout. A part needs a name and one pin; everything else is optional and shows as an invitation ("No 3D model yet, add one"). Credit and tier are never in the folder: `credits.yml` and `verified.yml` at the root hold them.

## The index

`index.json` at the root is rebuilt after every merge. Read it with one cached GET:

```
https://raw.githubusercontent.com/kevinmcaleer/snakie-parts/main/index.json
```

```json
{
  "schema": 1,
  "built": "2026-12-05T16:40:00.000Z",
  "parts": [{
    "id": "rcwl-1601",
    "name": "RCWL-1601 Ultrasonic",
    "tier": "verified",
    "score": { "done": 6, "total": 8 },
    "files": ["help.md", "image.png", "parts.yml"],
    "description": "Ultrasonic distance sensor, 2-400 cm.",
    "manufacturer": "RCWL",
    "family": "Sensor",
    "tags": ["ultrasonic"],
    "image": "image.png",
    "version": "1.0.0",
    "worksWith": ["pico", "esp32", "xiao"],
    "hash": "cd81…",
    "commit": "d94a112b…",
    "updated": "2026-12-02",
    "credits": [{ "name": "Kev", "login": "kevinmcaleer", "made": true, "what": ["the part"] }],
    "usedIn": 214
  }]
}
```

| Field | Meaning |
| --- | --- |
| `tier` | `verified` (listed in `verified.yml`) or `community` |
| `score` | optional items done of those that apply; the gaps are the invitations |
| `files` | every file in the folder; fetch one at `parts/<id>/<file>` on the same host |
| `version` | the part's own version |
| `hash` | fingerprint of the folder's files: when it changes, the part changed |
| `commit`, `updated` | the last commit that changed the folder, and its day |
| `worksWith` | boards it can be wired straight to (`pico`, `esp32`, `xiao`), from its voltage or its `worksWith:` |
| `credits` | who added what; `made: true` marks the part's authors |
| `usedIn` | published kevsrobots.com projects that use it; absent until counted |

New fields are only ever added. `schema` goes up only if a field changes meaning; a tool that sees a schema it doesn't know should keep its last copy and say the catalogue needs a newer version.

## Pinning a part in a project

A project stores, for each catalogue part it uses: `id`, `version`, `hash` and `commit`. Opening it uses that copy. When the index has a different `hash`, the tool offers the update and says what changed; a change to pins it uses is called out first. Fetch exactly the pinned copy from `https://raw.githubusercontent.com/kevinmcaleer/snakie-parts/<commit>/parts/<id>/<file>`.

## Changing a part

Every change is a pull request, opened for you by Snakie or kevsrobots.com ("Improve this part"). Adding to a part merges as soon as it passes the checks. Changing an existing pin, I2C address, voltage or driver waits for the part's author or a maintainer. The merged contributor is added to `credits.yml`.

## Per tool

- **Snakie** reads the index for the Community and Verified tiers, pins catalogue parts in `robot.yml`, shows credits, badges and use counts on the part page, and sends improvements as pull requests.
- **kevsrobots.com** builds `/parts/<id>` pages from the index and the part files. Buy links, prices and discussion stay on kevsrobots, keyed by the same id. Its New part and Edit open Snakie's Improve this part.
- **BetterCAD** keeps its own design-round models, named by the catalogue ids above (or their aliases). A 3D model made in BetterCAD can be sent as the part's `model.stl`.
- **Projects 2.0** lists parts by id in a project's parts list and links each to its kevsrobots.com page.
