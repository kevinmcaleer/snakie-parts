# Snakie parts

The parts catalogue for [Snakie](https://github.com/kevinmcaleer/Snakie), the MicroPython editor. Each folder in `parts/` is one part: a board, sensor, motor driver or battery, with its pins, photos and, where it has one, a driver.

Snakie reads `index.json` to list the parts and downloads a part's folder when you use it. You don't need to use this repository directly: in Snakie, make a part and press **Publish**.

## Tiers

| Tier | What it means | How a part gets there |
| --- | --- | --- |
| **Verified** | Checked by Snakie's maintainer. | Its id is listed in `verified.yml`. Only the maintainer can change that file. |
| **Community** | Shared by someone, passed the automatic checks, not yet looked at by a person. Snakie labels these and asks before installing their drivers. | Merged automatically when the checks pass. |

A part cannot set its own tier: `tier` or `verified` in `parts.yml` is refused.

## What a part needs

Only a **name** and **one pin**. Everything else is optional, and Snakie shows a completeness score with the next thing to add: photos of the front and back, pin names, a description, the maker, a driver or library, its size, a short how-to and a 3D model.

## Layout

```
parts/<id>/
  parts.yml        the part (folder name = id: lowercase letters, numbers, dashes)
  image.png        front photo (PNG, JPEG or WebP)
  back.jpg         back photo, if any
  help.md          short how-to, if any
  blocks.yml       blocks the part adds, if any
  model.stl        3D model (STL or GLB), if any
  driver.py        a bundled MicroPython driver, if any
credits.yml        who added what to each part (written by the merge job)
usage.json         how many published projects use each part (written by a nightly job, when there is one)
verified.yml       ids of verified parts
photo-credits.yml  maker photos used with permission (not CC BY)
hidden.yml         ids taken out of the listings after reports
index.json         built automatically after every change
tools/             the checker and index builder
```

## Automatic checks

Every pull request is checked by **Check part**, which runs with a read-only token and treats everything in the contribution as data. A pull request is merged automatically only when:

- it adds or changes exactly one folder under `parts/` and nothing else,
- the part passes every check,
- its author has at most 3 parts waiting.

**Adding to a part goes live; changing what people rely on waits.** A new photo, 3D model, how-to, pin or description is merged as soon as it passes the checks. Changing an existing pin's name, number or bus, the I2C address, the voltage or the driver waits until the part's author or a maintainer agrees, because projects are already wired to it; they can agree in Snakie or by approving the pull request.

Anything else waits for a person: its check still goes green when its parts pass, and the merge job leaves a note saying it is waiting for a maintainer. The checks:

- `parts.yml` has a name and at least one pin, and its `id` matches the folder name
- file names are plain, at most one folder deep, and of an allowed type (photos, STL/GLB, YAML, Markdown, `.py`/`.mpy`, JSON, text)
- photos up to 3 MB, 3D models up to 8 MB, text and drivers up to 256 KB, up to 20 MB and 40 files a part
- photos are what their name says (checked from their bytes); SVGs contain no scripts, event handlers, embedded HTML or remote loads
- every file `parts.yml` mentions is in the folder
- drivers come only over https from GitHub, GitLab, Codeberg, micropython.org or PyPI, or from a `.py` file in the folder, and never overwrite `main.py`, `boot.py` or `code.py` on the board

The rules live in Snakie (`src/shared/part-catalogue-check.ts`) so Snakie can run the same checks before you publish. `tools/part-checker.mjs` is generated from there with `npm run parts:checker`.

## Credit

When your change is merged, the merge job adds you to `credits.yml` with what you added ("3D model by Priya"), and Snakie and kevsrobots.com show it on the part page. Whoever made a part is its author. To change or remove your credit name, report the part.

## Old names

A part can list other ids it has been known by under `aliases:` (BetterCAD's `pi-zero-2-w` for `raspberry-pi-zero-2w`), so files and projects that use the old name still find it. An alias can't be another part's id or alias. See [CONTRACT.md](CONTRACT.md) for how the tools read the catalogue.

## Reporting a part

Open an issue with the part's id and what is wrong: wrong pinout, unsafe driver, a photo that isn't theirs, spam. A reported part can be moved to `hidden.yml` while someone looks; its history stays.

## Licence

Parts and their photos are shared under [CC BY 4.0](LICENSE.md), except the maker photos listed in [photo-credits.yml](photo-credits.yml), which are used with the maker's permission and are not licensed for reuse. The other photos in the first set of parts are public-domain photos; report a part if you think one isn't. By publishing a part you confirm its photos are yours or free to share under that licence. The checker and workflows in `tools/` and `.github/` are MIT, like Snakie.
