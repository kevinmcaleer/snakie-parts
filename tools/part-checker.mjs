// GENERATED from kevinmcaleer/Snakie 0.94.11 by `npm run parts:checker`.
// Do not edit here: change src/shared/part-*.ts in Snakie and regenerate.
const text = (v) => typeof v === "string" && v.trim() !== "";
const positive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
function allPins(part) {
  const out = [];
  for (const group of [part.headers, part.connectors]) {
    for (const h of Array.isArray(group) ? group : []) {
      if (!h || !Array.isArray(h.pins)) continue;
      for (const p of h.pins) if (p && typeof p === "object") out.push(p);
    }
  }
  return out;
}
const BUS = /* @__PURE__ */ new Set(["i2c", "spi", "uart"]);
function wantsDriver(p, pins) {
  if (hasDriver(p)) return true;
  if (text(p.mcu)) return false;
  if (Array.isArray(p.i2cAddresses) && p.i2cAddresses.length > 0) return true;
  return pins.some(
    (pin) => Array.isArray(pin.capabilities) && pin.capabilities.some((c) => BUS.has(String(c)))
  );
}
function hasDriver(p) {
  return Array.isArray(p.drivers) && p.drivers.length > 0 || !!p.library && (text(p.library.module) || text(p.library.url) || text(p.library.docs));
}
function isPlaceholderPinName(name) {
  if (!text(name)) return true;
  return /^(pin)?[\s_-]*\d+$/i.test(String(name).trim());
}
const ITEMS = [
  {
    id: "photo-front",
    label: "Photo of the front",
    invite: "Add a photo of the front",
    test: (p) => text(p.image) || text(p.imageData)
  },
  {
    id: "pin-names",
    label: "Pin names",
    invite: "Give every pin a name",
    test: (_p, pins) => pins.length > 0 && pins.every((pin) => !isPlaceholderPinName(pin.name))
  },
  {
    id: "description",
    label: "Description",
    invite: "Say what it does in a sentence",
    test: (p) => text(p.description)
  },
  {
    id: "driver",
    label: "Driver or library",
    invite: "Link the driver or library it uses",
    test: (p) => hasDriver(p),
    applies: wantsDriver
  },
  {
    id: "manufacturer",
    label: "Maker",
    invite: "Add who makes it",
    test: (p) => text(p.manufacturer)
  },
  {
    id: "photo-back",
    label: "Photo of the back",
    invite: "Add a photo of the back",
    test: (p) => !!p.rear && (text(p.rear.image) || text(p.rear.imageData))
  },
  {
    id: "dimensions",
    label: "Size",
    invite: "Add its size in millimetres",
    test: (p) => !!p.dimensions && positive(p.dimensions.width) && positive(p.dimensions.height)
  },
  {
    id: "help",
    label: "How-to notes",
    invite: "Write a short how-to",
    test: (p) => text(p.help) || text(p.helpText)
  },
  {
    id: "model-3d",
    label: "3D model",
    invite: "Add a 3D model",
    test: (p) => text(p.mesh)
  }
];
const COMPLETENESS_ITEM_IDS = ITEMS.map((i) => i.id);
function partCompleteness(input) {
  const part = input && typeof input === "object" ? input : {};
  const pins = allPins(part);
  const required = [];
  if (!text(part.name)) required.push("name");
  if (pins.length === 0) required.push("pins");
  const items = ITEMS.filter((i) => !i.applies || i.applies(part, pins)).map(
    ({ id, label, invite, test }) => ({ id, label, invite, done: test(part, pins) })
  );
  const done = items.filter((i) => i.done).length;
  return {
    usable: required.length === 0,
    required,
    items,
    done,
    total: items.length,
    ratio: items.length ? done / items.length : 1,
    missing: items.filter((i) => !i.done)
  };
}
function completenessSummary(c) {
  if (!c.usable) {
    if (c.required.includes("name")) return "Give it a name to get started";
    return "Add at least one pin to get started";
  }
  const head = `${c.done} of ${c.total}`;
  const next = c.missing[0];
  if (!next) return `${head}: complete`;
  return `${head}: ${next.invite.charAt(0).toLowerCase()}${next.invite.slice(1)}`;
}
const PART_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const MB = 1024 * 1024;
const CATALOGUE_LIMITS = {
  image: 3 * MB,
  mesh: 8 * MB,
  text: 256 * 1024,
  folder: 20 * MB,
  files: 40
};
const IMAGE_EXT = ["png", "jpg", "jpeg", "webp", "svg"];
const MESH_EXT = ["stl", "glb"];
const TEXT_EXT = ["yml", "yaml", "md", "py", "json", "txt"];
const BINARY_EXT = ["mpy"];
const ALLOWED_CODE_HOSTS = [
  "github.com",
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
  "gitlab.com",
  "codeberg.org",
  "micropython.org",
  "pypi.org"
];
const TIER_FIELDS = ["tier", "verified", "trusted", "official"];
const PROTECTED_TARGETS = ["main.py", "boot.py", "code.py"];
const ext = (path) => {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
};
const hasExt = (list, e) => list.includes(e);
function safeRelativePath(path) {
  if (!path || path.startsWith("/") || path.includes("\\")) return false;
  const segs = path.split("/");
  if (segs.length > 2) return false;
  return segs.every((s) => s !== "" && s !== "." && s !== ".." && !s.startsWith(".") && /^[A-Za-z0-9._-]+$/.test(s));
}
function sniffImage(head) {
  if (!head || head.length < 12) return null;
  const b = head;
  if (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) return "png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "jpeg";
  const ascii = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "webp";
  return null;
}
function svgProblem(text2) {
  if (text2 === void 0) return "could not be read";
  const t = text2.toLowerCase();
  if (/<script\b/.test(t)) return "contains a script";
  if (/\son[a-z]+\s*=/.test(t)) return "contains an event handler (onload, onclick…)";
  if (/javascript:/.test(t)) return "contains a javascript: link";
  if (/<foreignobject\b/.test(t)) return "contains embedded HTML (foreignObject)";
  if (/<!entity\b/.test(t)) return "declares XML entities";
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//.test(t)) return "loads something from the internet";
  return null;
}
function allowedCodeUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  return ALLOWED_CODE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}
const fmtMB = (n) => `${Math.round(n / MB * 10) / 10} MB`;
function checkCataloguePart(input) {
  const problems = [];
  const add = (p2) => {
    problems.push(p2);
  };
  const { folder } = input;
  const files = Array.isArray(input.files) ? input.files : [];
  const byPath = new Map(files.map((f) => [f.path, f]));
  if (!PART_ID_PATTERN.test(folder)) {
    add({
      code: "folder-name",
      message: `The folder name "${folder}" can only use lowercase letters, numbers and dashes.`
    });
  }
  if (!byPath.has("parts.yml")) {
    add({ code: "no-parts-yml", message: "The folder needs a parts.yml file describing the part." });
  }
  if (files.length > CATALOGUE_LIMITS.files) {
    add({
      code: "folder-too-big",
      message: `The part has ${files.length} files. Up to ${CATALOGUE_LIMITS.files} are allowed.`
    });
  }
  let total = 0;
  for (const f of files) {
    total += f.size;
    if (!safeRelativePath(f.path)) {
      add({
        code: "file-name",
        file: f.path,
        message: `Rename "${f.path}": use letters, numbers, dots, dashes and underscores, at most one folder deep.`
      });
      continue;
    }
    const e = ext(f.path);
    if (hasExt(IMAGE_EXT, e)) {
      if (f.size > CATALOGUE_LIMITS.image) {
        add({
          code: "file-too-big",
          file: f.path,
          message: `${f.path} is ${fmtMB(f.size)}. Photos can be up to ${fmtMB(CATALOGUE_LIMITS.image)}; a smaller copy looks the same in Snakie.`
        });
      }
      if (e === "svg") {
        const why = svgProblem(f.text);
        if (why) add({ code: "svg-unsafe", file: f.path, message: `${f.path} ${why}. Export it as a plain drawing or a PNG.` });
      } else {
        const kind = sniffImage(f.head);
        const want = e === "jpg" ? "jpeg" : e;
        if (kind !== want) {
          add({
            code: "image-mismatch",
            file: f.path,
            message: kind ? `${f.path} is really a ${kind.toUpperCase()} file. Rename it to end in .${kind === "jpeg" ? "jpg" : kind}.` : `${f.path} is not a PNG, JPEG or WebP picture.`
          });
        }
      }
    } else if (hasExt(MESH_EXT, e)) {
      if (f.size > CATALOGUE_LIMITS.mesh) {
        add({
          code: "file-too-big",
          file: f.path,
          message: `${f.path} is ${fmtMB(f.size)}. 3D models can be up to ${fmtMB(CATALOGUE_LIMITS.mesh)}; try exporting with fewer triangles.`
        });
      }
    } else if (hasExt(TEXT_EXT, e) || hasExt(BINARY_EXT, e)) {
      if (f.size > CATALOGUE_LIMITS.text) {
        add({
          code: "file-too-big",
          file: f.path,
          message: `${f.path} is ${Math.round(f.size / 1024)} KB. Text and driver files can be up to ${CATALOGUE_LIMITS.text / 1024} KB.`
        });
      }
    } else {
      add({
        code: "file-type",
        file: f.path,
        message: `${f.path} is not a file type a part can carry (photos, 3D models, YAML, Markdown and MicroPython).`
      });
    }
  }
  if (total > CATALOGUE_LIMITS.folder) {
    add({
      code: "folder-too-big",
      message: `The part is ${fmtMB(total)} in all. Up to ${fmtMB(CATALOGUE_LIMITS.folder)} is allowed.`
    });
  }
  const part = input.part;
  if (byPath.has("parts.yml") && (!part || typeof part !== "object" || Array.isArray(part))) {
    add({ code: "not-a-part", file: "parts.yml", message: "parts.yml could not be read as a part. Open it in Snakie and save it again." });
    return { ok: false, problems };
  }
  if (!part || typeof part !== "object") return { ok: problems.length === 0, problems };
  const p = part;
  if (typeof p.id === "string" && p.id.trim() !== folder) {
    add({
      code: "id-mismatch",
      file: "parts.yml",
      message: `The part's id is "${p.id}" but its folder is "${folder}". They need to match.`
    });
  }
  for (const k of TIER_FIELDS) {
    if (k in p) {
      add({
        code: "tier-field",
        file: "parts.yml",
        message: `Remove "${k}" from parts.yml. A part's tier is set by the catalogue, not by the part.`
      });
    }
  }
  for (const k of ["credits", "authors"]) {
    if (k in p) {
      add({
        code: "credits-field",
        file: "parts.yml",
        message: `Remove "${k}" from parts.yml. Credit is added for you when your change is merged.`
      });
    }
  }
  if ("aliases" in p) {
    const list = Array.isArray(p.aliases) ? p.aliases : null;
    if (!list) add({ code: "alias", file: "parts.yml", message: "aliases should be a list of other ids, like [pi-zero-2-w]." });
    for (const a of list ?? []) {
      if (!PART_ID_PATTERN.test(String(a))) {
        add({ code: "alias", file: "parts.yml", message: `The alias "${String(a)}" can only use lowercase letters, numbers and dashes.` });
      }
    }
  }
  const c = partCompleteness(p);
  if (c.required.includes("name")) add({ code: "needs-name", file: "parts.yml", message: "Give the part a name." });
  if (c.required.includes("pins")) add({ code: "needs-pins", file: "parts.yml", message: "Add at least one pin." });
  const refs = [];
  const str2 = (v) => typeof v === "string" && v.trim() ? v.trim() : null;
  for (const v of [p.image, p.help, p.mesh, p.rear?.image]) {
    const s = str2(v);
    if (s) refs.push(s);
  }
  for (const r of refs) {
    if (!byPath.has(r)) {
      add({ code: "missing-file", file: r, message: `parts.yml mentions ${r}, but it is not in the folder.` });
    }
  }
  const drivers = Array.isArray(p.drivers) ? p.drivers : [];
  for (const d of drivers) {
    if (!d || typeof d !== "object") continue;
    const src = str2(d.source) ?? "";
    const target = str2(d.target) ?? "";
    if (/^[a-z]+:\/\//i.test(src)) {
      if (!allowedCodeUrl(src)) {
        add({
          code: "driver-host",
          file: "parts.yml",
          message: `The driver ${src} is not on an allowed site. Use an https link on ${ALLOWED_CODE_HOSTS.slice(0, 3).join(", ")} or another listed host, or put the .py file in the part folder.`
        });
      }
    } else if (/\.(py|mpy)$/i.test(src) && !/^(module|github|gitlab|pypi):/i.test(src)) {
      if (!byPath.has(src)) {
        add({ code: "missing-file", file: src, message: `The driver ${src} is not in the part folder.` });
      }
    }
    if (target) {
      const norm = target.replace(/\\/g, "/");
      const base = norm.slice(norm.lastIndexOf("/") + 1).toLowerCase();
      const atRoot = !norm.replace(/^\//, "").includes("/");
      if (norm.split("/").includes("..") || atRoot && PROTECTED_TARGETS.includes(base)) {
        add({
          code: "driver-target",
          file: "parts.yml",
          message: `A driver can't be copied to "${target}": it would overwrite someone's own program. Use a folder such as lib/.`
        });
      }
    }
  }
  const lib = p.library && typeof p.library === "object" ? p.library : null;
  const libUrl = lib ? str2(lib.url) : null;
  if (libUrl && !allowedCodeUrl(libUrl)) {
    add({
      code: "link-host",
      file: "parts.yml",
      message: `The library link ${libUrl} needs to be an https link on an allowed code host such as GitHub.`
    });
  }
  const docs = lib ? str2(lib.docs) : null;
  if (docs && !/^https:\/\//i.test(docs)) {
    add({ code: "link-host", file: "parts.yml", message: `The docs link ${docs} needs to start with https://.` });
  }
  return { ok: problems.length === 0, problems };
}
function singlePartChange(paths) {
  const folders = /* @__PURE__ */ new Set();
  const outside = [];
  for (const raw of paths) {
    const m = /^parts\/([^/]+)\/(.+)$/.exec(String(raw));
    if (m && safeRelativePath(m[2])) folders.add(m[1]);
    else outside.push(String(raw));
  }
  const [folder] = [...folders];
  return {
    ok: outside.length === 0 && folders.size === 1,
    folder: folders.size === 1 ? folder : null,
    outside
  };
}
const WORKS_WITH_BOARDS = [
  { id: "pico", label: "Pico" },
  { id: "esp32", label: "ESP32" },
  { id: "xiao", label: "XIAO" }
];
const CONNECTS = /* @__PURE__ */ new Set(["sensor", "input", "output", "motor driver", "breakout", "display"]);
function voltageRange(text2) {
  if (!text2) return null;
  const m = /(\d+(?:\.\d+)?)\s*(?:V\s*)?(?:[-–]|to)\s*(\d+(?:\.\d+)?)\s*V|(\d+(?:\.\d+)?)\s*V/i.exec(text2);
  if (!m) return null;
  if (m[3]) {
    const v = Number(m[3]);
    return [v, v];
  }
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  return lo <= hi ? [lo, hi] : [hi, lo];
}
function worksWith(part) {
  const known = new Set(WORKS_WITH_BOARDS.map((b) => b.id));
  if (part.worksWith?.length) return part.worksWith.map((s) => s.toLowerCase()).filter((s) => known.has(s));
  if (part.mcu || !CONNECTS.has(String(part.family ?? "").toLowerCase())) return [];
  const r = voltageRange(part.voltage);
  if (!r) return [];
  return r[0] <= 3.3 && r[1] >= 3 ? WORKS_WITH_BOARDS.map((b) => b.id) : [];
}
function worksWithLabel(id) {
  return WORKS_WITH_BOARDS.find((b) => b.id === id)?.label ?? id;
}
function idList(parsed) {
  const list = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray(parsed.parts) ? parsed.parts : [];
  return new Set(list.map((x) => String(x).trim()).filter((x) => x !== ""));
}
function tierOf(id, verified) {
  return verified.has(id) ? "verified" : "community";
}
const str$1 = (v) => typeof v === "string" && v.trim() !== "" ? v.trim() : void 0;
function catalogueIndexEntry(folder, part, files, verified) {
  const p = part && typeof part === "object" ? part : {};
  const c = partCompleteness(p);
  const entry = {
    id: folder,
    name: str$1(p.name) ?? folder,
    tier: tierOf(folder, verified),
    score: { done: c.done, total: c.total },
    files: [...files].sort()
  };
  const description = str$1(p.description);
  if (description) entry.description = description;
  const manufacturer = str$1(p.manufacturer);
  if (manufacturer) entry.manufacturer = manufacturer;
  const family = str$1(p.family);
  if (family) entry.family = family;
  if (Array.isArray(p.tags)) {
    const tags = p.tags.map((t) => String(t).trim()).filter((t) => t !== "");
    if (tags.length) entry.tags = tags;
  }
  const image = str$1(p.image);
  if (image && files.includes(image)) entry.image = image;
  const version = str$1(p.version);
  if (version) entry.version = version;
  if (Array.isArray(p.aliases)) {
    const aliases = p.aliases.map((t) => String(t).trim()).filter((t) => t !== "" && t !== folder);
    if (aliases.length) entry.aliases = aliases;
  }
  const ww = worksWith({
    family: str$1(p.family),
    voltage: str$1(p.voltage),
    mcu: str$1(p.mcu),
    worksWith: Array.isArray(p.worksWith) ? p.worksWith.map(String) : void 0
  });
  if (ww.length) entry.worksWith = ww;
  return entry;
}
function buildCatalogueIndex(folders, verified, hidden, built, extras = {}) {
  const parts = folders.filter((f) => !hidden.has(f.folder)).map((f) => {
    const entry = catalogueIndexEntry(f.folder, f.part, f.files, verified);
    if (f.hash) entry.hash = f.hash;
    if (f.commit) entry.commit = f.commit;
    if (f.updated) entry.updated = f.updated;
    const credits = extras.credits?.[f.folder];
    if (credits?.length) entry.credits = credits.map(({ name, login, made, what }) => ({ name, login, made, what }));
    const used = extras.usage?.[f.folder];
    if (typeof used === "number" && used >= 0) entry.usedIn = Math.floor(used);
    return entry;
  }).sort((a, b) => a.name.localeCompare(b.name, "en"));
  return { schema: 1, built, parts };
}
function hashedFile(path) {
  return path !== "" && !path.split("/").some((s) => s === "" || s.startsWith("."));
}
function partHashText(files) {
  return files.filter((f) => hashedFile(f.path)).map((f) => ({ path: f.path.split("\\").join("/"), sha256: f.sha256.toLowerCase() })).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0).map((f) => `${f.sha256}  ${f.path}
`).join("");
}
const obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const arr = (v) => Array.isArray(v) ? v : [];
const same = (a, b) => stable(a) === stable(b);
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v;
    return `{${Object.keys(o).filter((k) => o[k] !== void 0).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}
function pinsOf(part) {
  const out = [];
  const add = (p, where) => {
    const pin = obj(p);
    const name = String(pin.name ?? "").trim();
    if (!name) return;
    out.push({
      name,
      where,
      wiring: stable({
        number: pin.number,
        gpio: pin.gpio,
        type: pin.type,
        capabilities: pin.capabilities,
        signals: pin.signals,
        buses: pin.buses
      }),
      all: stable(pin)
    });
  };
  arr(part.headers).forEach((h, i) => arr(obj(h).pins).forEach((p) => add(p, `header ${i + 1}`)));
  arr(part.connectors).forEach((c) => {
    const con = obj(c);
    arr(con.pins).forEach((p) => add(p, String(con.label ?? con.kind ?? "connector")));
  });
  return out;
}
function byName(pins) {
  const m = /* @__PURE__ */ new Map();
  for (const p of pins) m.set(p.name, [...m.get(p.name) ?? [], p]);
  return m;
}
const isPhoto = (p) => /\.(png|jpe?g|webp|svg)$/i.test(p);
const isModel = (p) => /\.(stl|glb)$/i.test(p);
const isCode = (p) => /\.(py|mpy)$/i.test(p);
function fileWhat(path, part) {
  const rear = obj(part.rear);
  if (isPhoto(path) && (path === rear.image || /^(rear|back)\./i.test(path))) return "back photo";
  if (isPhoto(path)) return "photo";
  if (isModel(path)) return "3D model";
  if (isCode(path)) return "driver";
  if (/^blocks\.ya?ml$/i.test(path)) return "blocks";
  if (/\.md$/i.test(path)) return "how-to";
  return null;
}
const DETAIL_KEYS = ["name", "description", "manufacturer", "family", "tags", "partNumber", "properties", "aliases", "worksWith"];
const SIZE_KEYS = ["dimensions", "mass_g"];
function classifyPartChange(before, after, beforeFiles, afterFiles) {
  const added = /* @__PURE__ */ new Set();
  const held = [];
  const b = obj(before);
  const a = obj(after);
  if (before == null) {
    added.add("the part");
    return { kind: "new", added: [...added], held };
  }
  const oldPins = byName(pinsOf(b));
  const newPins = byName(pinsOf(a));
  for (const [name, olds] of oldPins) {
    const news = newPins.get(name) ?? [];
    if (news.length < olds.length) {
      held.push(
        news.length === 0 ? `It removes or renames the pin ${name}, and projects are wired to it.` : `It removes one of the ${name} pins.`
      );
      continue;
    }
    const left = [...news];
    for (const o of olds) {
      const i = left.findIndex((n) => n.wiring === o.wiring);
      if (i >= 0) {
        if (left[i].all !== o.all) added.add("pinout");
        left.splice(i, 1);
      } else {
        held.push(`It changes what the ${name} pin is (its number, type or bus), which wiring relies on.`);
        left.splice(0, 1);
      }
    }
    if (left.length) added.add("pinout");
  }
  for (const name of newPins.keys()) if (!oldPins.has(name)) added.add("pinout");
  const oldAddr = arr(b.i2cAddresses).map(String);
  const newAddr = new Set(arr(a.i2cAddresses).map(String));
  if (oldAddr.some((x) => !newAddr.has(x))) held.push("It changes the part's I2C address, which code relies on.");
  else if (newAddr.size > oldAddr.length) added.add("details");
  if (b.library !== void 0 && !same(b.library, a.library)) held.push("It changes the part's code library.");
  else if (b.library === void 0 && a.library !== void 0) added.add("driver");
  const oldDrivers = arr(b.drivers).map(stable);
  const newDrivers = new Set(arr(a.drivers).map(stable));
  if (oldDrivers.some((d) => !newDrivers.has(d))) held.push("It changes the driver installed on the board.");
  else if (newDrivers.size > oldDrivers.length) added.add("driver");
  if (b.voltage !== void 0 && !same(b.voltage, a.voltage)) held.push("It changes the part's voltage, which keeps boards safe.");
  else if (b.voltage === void 0 && a.voltage !== void 0) added.add("details");
  if (b.footprint !== void 0 && !same(b.footprint, a.footprint)) held.push("It changes which carriers the board plugs into.");
  if (DETAIL_KEYS.some((k) => !same(b[k], a[k]))) added.add("details");
  if (SIZE_KEYS.some((k) => !same(b[k], a[k]))) added.add("size and weight");
  if (!same(b.rear, a.rear) && a.rear !== void 0) added.add("back photo");
  if (!same(b.mesh, a.mesh) && a.mesh !== void 0) added.add("3D model");
  const oldF = new Map(beforeFiles.map((f) => [f.path, f.sha]));
  const newF = new Map(afterFiles.map((f) => [f.path, f.sha]));
  for (const [path, sha] of newF) {
    if (/^parts\.ya?ml$/i.test(path) || oldF.get(path) === sha) continue;
    const what = fileWhat(path, a);
    if (oldF.has(path) && (what === "driver" || what === "blocks")) {
      held.push(what === "driver" ? `It changes the driver file ${path}.` : "It changes the blocks people build programs from.");
    } else if (what) added.add(what);
  }
  for (const path of oldF.keys()) {
    if (newF.has(path)) continue;
    const what = fileWhat(path, b);
    if (what === "driver" || what === "blocks") held.push(`It removes ${path}.`);
  }
  const kind = held.length ? "changing" : added.size || !same(b, a) ? "additive" : "none";
  if (kind === "additive" && added.size === 0) added.add("details");
  return { kind, added: [...added], held: [...new Set(held)] };
}
const CATALOGUE_MAINTAINERS = ["kevinmcaleer"];
const str = (v) => typeof v === "string" && v.trim() ? v.trim() : void 0;
function readCredits(parsed) {
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [id, list] of Object.entries(parsed)) {
    if (!Array.isArray(list)) continue;
    const credits = [];
    for (const c of list) {
      if (!c || typeof c !== "object") continue;
      const r = c;
      const name = str(r.name) ?? str(r.login);
      if (!name) continue;
      const credit = {
        name,
        what: Array.isArray(r.what) ? r.what.map((w) => String(w).trim()).filter(Boolean) : []
      };
      const login = str(r.login);
      if (login) credit.login = login;
      if (r.made === true) credit.made = true;
      const date = str(r.date) ?? (r.date instanceof Date ? r.date.toISOString().slice(0, 10) : void 0);
      if (date) credit.date = date;
      if (typeof r.pr === "number") credit.pr = r.pr;
      credits.push(credit);
    }
    if (credits.length) out[id] = credits;
  }
  return out;
}
function authorsOf(credits) {
  return [...new Set((credits ?? []).filter((c) => c.made && c.login).map((c) => c.login.toLowerCase()))];
}
function canApproveChange(login, credits) {
  const l = login.toLowerCase();
  return CATALOGUE_MAINTAINERS.includes(l) || authorsOf(credits).includes(l);
}
function addCredit(file, id, who, what, opts) {
  const list = [...file[id] ?? []];
  const i = list.findIndex((c) => c.login?.toLowerCase() === who.login.toLowerCase());
  const words = what.filter((w) => w !== "the part" || opts.made);
  if (i >= 0) {
    const c = list[i];
    list[i] = {
      ...c,
      made: c.made || opts.made || void 0,
      what: [.../* @__PURE__ */ new Set([...c.what, ...words])],
      date: opts.date
    };
    if (!list[i].made) delete list[i].made;
  } else {
    const c = { name: who.name, login: who.login, what: words, date: opts.date };
    if (opts.made) c.made = true;
    if (opts.pr) c.pr = opts.pr;
    list.push(c);
  }
  return { ...file, [id]: list };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function creditLine(credits, max = 3) {
  const parts = [];
  for (const c of credits ?? []) {
    const what = c.made ? "made" : c.what.filter((w) => w !== "the part").slice(0, 2).join(" and ");
    if (!what) continue;
    parts.push(c.made ? `Made by ${c.name}` : `${cap(what)} by ${c.name}`);
  }
  return { text: parts.slice(0, max).join(" · "), more: Math.max(0, parts.length - max) };
}
function aliasClashes(parts) {
  const ids = new Set(parts.map((p) => p.id));
  const owner = /* @__PURE__ */ new Map();
  const out = [];
  for (const p of parts) {
    const aliases = Array.isArray(p.aliases) ? p.aliases.map((a) => String(a).trim()).filter(Boolean) : [];
    for (const a of aliases) {
      if (a === p.id) continue;
      if (ids.has(a)) out.push(`${p.id}: the alias ${a} is already another part's id.`);
      else if (owner.has(a) && owner.get(a) !== p.id) out.push(`${p.id}: the alias ${a} is already used by ${owner.get(a)}.`);
      else owner.set(a, p.id);
    }
  }
  return out;
}
function resolvePartAlias(id, parts) {
  if (parts.some((p) => p.id === id)) return id;
  return parts.find((p) => p.aliases?.includes(id))?.id ?? null;
}
export {
  ALLOWED_CODE_HOSTS,
  CATALOGUE_LIMITS,
  CATALOGUE_MAINTAINERS,
  COMPLETENESS_ITEM_IDS,
  PART_ID_PATTERN,
  WORKS_WITH_BOARDS,
  addCredit,
  aliasClashes,
  allowedCodeUrl,
  authorsOf,
  buildCatalogueIndex,
  canApproveChange,
  catalogueIndexEntry,
  checkCataloguePart,
  classifyPartChange,
  completenessSummary,
  creditLine,
  hashedFile,
  idList,
  isPlaceholderPinName,
  partCompleteness,
  partHashText,
  readCredits,
  resolvePartAlias,
  singlePartChange,
  sniffImage,
  stable,
  svgProblem,
  tierOf,
  voltageRange,
  worksWith,
  worksWithLabel
};
