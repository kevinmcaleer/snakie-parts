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

Anything else waits for a person: its check still goes green when its parts pass, and the merge job leaves a note saying it is waiting for a maintainer. The checks:

- `parts.yml` has a name and at least one pin, and its `id` matches the folder name
- file names are plain, at most one folder deep, and of an allowed type (photos, STL/GLB, YAML, Markdown, `.py`/`.mpy`, JSON, text)
- photos up to 3 MB, 3D models up to 8 MB, text and drivers up to 256 KB, up to 20 MB and 40 files a part
- photos are what their name says (checked from their bytes); SVGs contain no scripts, event handlers, embedded HTML or remote loads
- every file `parts.yml` mentions is in the folder
- drivers come only over https from GitHub, GitLab, Codeberg, micropython.org or PyPI, or from a `.py` file in the folder, and never overwrite `main.py`, `boot.py` or `code.py` on the board

The rules live in Snakie (`src/shared/part-catalogue-check.ts`) so Snakie can run the same checks before you publish. `tools/part-checker.mjs` is generated from there with `npm run parts:checker`.

## Reporting a part

Open an issue with the part's id and what is wrong: wrong pinout, unsafe driver, a photo that isn't theirs, spam. A reported part can be moved to `hidden.yml` while someone looks; its history stays.

## Licence

Parts and their photos are shared under [CC BY 4.0](LICENSE.md), except the maker photos listed in [photo-credits.yml](photo-credits.yml), which are used with the maker's permission and are not licensed for reuse. The other photos in the first set of parts are public-domain photos; report a part if you think one isn't. By publishing a part you confirm its photos are yours or free to share under that licence. The checker and workflows in `tools/` and `.github/` are MIT, like Snakie.
