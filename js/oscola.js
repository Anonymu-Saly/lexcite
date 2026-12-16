const clean = (v) => String(v ?? "").trim().replace(/\s+/g, " ");
const t = (text) => ({ t: text });
const em = (text) => ({ t: text, i: true });
const dashes = (s) => s.replace(/(\d)\s*[-–—]\s*(\d)/g, "$1–$2");
const smart = (s) =>
  s.replace(/(^|[\s(\[{])"/g, "$1“").replace(/"/g, "”").replace(/(^|[\s(\[{])'/g, "$1‘").replace(/'/g, "’");
const initials = (g) => clean(g).split(/[\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("");
const edition = (e) => {
  const v = clean(e).replace(/\s*(edition|edn\.?)$/i, "");
  return v ? `${v} edn` : "";
};

// "42" -> [42]   "42-45" -> [42]–[45]   "42, 45" -> [42], [45]
function paras(raw) {
  return clean(raw).split(/\s*,\s*/).filter(Boolean).map((p) => {
    const r = /^\[?(\d+)\]?\s*[-–—]\s*\[?(\d+)\]?$/.exec(p);
    if (r) return `[${r[1]}]–[${r[2]}]`;
    const n = /^\[?(\d+)\]?$/.exec(p);
    return n ? `[${n[1]}]` : p;
  }).join(", ");
}

// Footnotes: full first names. Bibliography: "Surname I", then "I Surname".
// Two or three authors are all named; four or more become "First and others".
function names(list, bib) {
  const p = (list || []).filter((a) => clean(a.family));
  if (!p.length) return "";
  const fn = (a) => (clean(a.given) ? `${clean(a.given)} ${clean(a.family)}` : clean(a.family));
  const bn = (a, first) =>
    !clean(a.given) ? clean(a.family) : first ? `${clean(a.family)} ${initials(a.given)}` : `${initials(a.given)} ${clean(a.family)}`;
  const out = bib ? p.map((a, i) => bn(a, i === 0)) : p.map(fn);
  if (out.length >= 4) return `${out[0]} and others`;
  return out.length === 1 ? out[0] : `${out.slice(0, -1).join(", ")} and ${out[out.length - 1]}`;
}

export function format(type, d) {
  const need = [];
  const req = (v, label) => { if (!clean(v)) need.push(label); };
  let foot = [], bib = [], category = "secondary";

  if (type === "case") {
    category = "cases";
    req(d.name, "case name");
    const neutral = d.form !== "report", report = d.form !== "neutral";
    let nCite = "", rCite = "";
    if (neutral) {
      req(d.nYear, "neutral citation year"); req(d.nCourt, "court"); req(d.nNumber, "number");
      nCite = `[${clean(d.nYear)}] ${clean(d.nCourt)} ${clean(d.nNumber)}` + (clean(d.nDivision) ? ` (${clean(d.nDivision)})` : "");
    }
    if (report) {
      req(d.rYear, "report year"); req(d.rSeries, "report series"); req(d.rPage, "first page");
      const [o, c] = d.rBracket === "round" ? "()" : "[]";
      rCite = `${o}${clean(d.rYear)}${c}${clean(d.rVolume) ? " " + clean(d.rVolume) : ""} ${clean(d.rSeries)} ${clean(d.rPage)}`
        + (d.form === "report" && clean(d.court) ? ` (${clean(d.court)})` : "");
    }
    const ref = [nCite, rCite].filter(Boolean).join(", ");
    const pin = clean(d.pin) ? " " + (d.pinKind === "page" ? dashes(clean(d.pin)) : paras(d.pin)) : "";
    foot = [em(clean(d.name)), t(` ${ref}${pin}.`)];
    bib = [t(`${clean(d.name)} ${ref}`)];
  } else if (type === "act") {
    category = "legislation";
    req(d.title, "title"); req(d.year, "year");
    const base = `${clean(d.title)} ${clean(d.year)}`;
    foot = [t(`${base}${clean(d.pin) ? ", " + clean(d.pin) : ""}.`)];
    bib = [t(base)];
  } else if (type === "book") {
    if (!(d.authors || []).some((a) => clean(a.family))) need.push("author");
    req(d.title, "title"); req(d.publisher, "publisher"); req(d.year, "year");
    const count = (d.authors || []).filter((a) => clean(a.family)).length;
    const role = d.role === "editor" ? (count > 1 ? " (eds)" : " (ed)") : "";
    const info = [clean(d.extra), edition(d.edition), `${clean(d.publisher)} ${clean(d.year)}`].filter(Boolean).join(", ");
    const pin = clean(d.pin) ? " " + dashes(clean(d.pin)) : "";
    foot = [t(`${names(d.authors, false)}${role}, `), em(clean(d.title)), t(` (${info})${pin}.`)];
    bib = [t(`${names(d.authors, true)}${role}, `), em(clean(d.title)), t(` (${info})`)];
  } else if (type === "article") {
    if (!(d.authors || []).some((a) => clean(a.family))) need.push("author");
    req(d.title, "title"); req(d.year, "year"); req(d.journal, "journal abbreviation"); req(d.page, "first page");
    if (d.yBracket === "round") req(d.volume, "volume");
    const [o, c] = d.yBracket === "round" ? "()" : "[]";
    const vol = d.yBracket === "round" && clean(d.volume) ? ` ${clean(d.volume)}${clean(d.issue) ? `(${clean(d.issue)})` : ""}` : "";
    const cite = `${o}${clean(d.year)}${c}${vol} ${clean(d.journal)} ${clean(d.page)}`;
    const title = `‘${smart(clean(d.title))}’`;
    const pin = clean(d.pin) ? `, ${dashes(clean(d.pin))}` : "";
    foot = [t(`${names(d.authors, false)}, ${title} ${cite}${pin}.`)];
    bib = [t(`${names(d.authors, true)}, ${title} ${cite}`)];
  }
  return { ok: need.length === 0, missing: need, footnote: foot, bibliography: bib, category };
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const toHTML = (segs) => segs.map((s) => (s.i ? `<em>${esc(s.t)}</em>` : esc(s.t))).join("");
export const toText = (segs) => segs.map((s) => s.t).join("");
