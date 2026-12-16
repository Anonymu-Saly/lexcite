import { format, toHTML, toText } from "./oscola.js";

const BR = [["square", "[Year]"], ["round", "(Year)"]];
const T = (key, label, extra = {}) => ({ key, label, kind: "text", ...extra });
const AUTH = { key: "authors", label: "Name(s)", kind: "authors", wide: true, hint: "For an organisation, leave the first name empty and put its name under Surname." };
const withReport = (d) => d.form !== "neutral";
const withNeutral = (d) => d.form !== "report";

const TYPES = {
  case: { label: "Case", fields: [
    T("name", "Case name", { wide: true, ph: "Corr v IBC Vehicles Ltd" }),
    { key: "form", label: "How is it cited?", kind: "select", wide: true, options: [["both", "Neutral citation and law report"], ["report", "Law report only (usually before 2001)"], ["neutral", "Neutral citation only"]] },
    T("nYear", "Neutral citation year", { ph: "2008", show: withNeutral }),
    T("nCourt", "Court", { ph: "UKHL or EWCA Civ", show: withNeutral }),
    T("nNumber", "Number", { ph: "13", show: withNeutral }),
    T("nDivision", "Division (optional)", { ph: "QB", show: withNeutral }),
    { key: "rBracket", label: "Law report year", kind: "select", options: BR, wide: true, show: withReport, hint: "Use [Year] when the year identifies the volume, and (Year) when volumes are numbered on their own." },
    T("rYear", "Report year", { ph: "2008", show: withReport }),
    T("rVolume", "Volume (if any)", { ph: "1", show: withReport }),
    T("rSeries", "Report series", { ph: "AC, WLR, All ER", show: withReport }),
    T("rPage", "First page", { ph: "884", show: withReport }),
    T("court", "Court (optional)", { ph: "HL, CA", show: (d) => d.form === "report" }),
    { key: "pinKind", label: "Pinpoint type", kind: "select", options: [["paragraph", "Paragraph"], ["page", "Page"]] },
    T("pin", "Pinpoint (optional)", { ph: "42 or 42-45", hint: "Paragraph numbers are put in [square brackets] for you." }),
  ] },
  act: { label: "Act", fields: [
    T("title", "Title of the Act", { wide: true, ph: "Human Rights Act" }),
    T("year", "Year", { ph: "1998" }),
    T("pin", "Pinpoint (optional)", { ph: "s 6(1)" }),
  ] },
  book: { label: "Book", fields: [
    { key: "role", label: "The name(s) below are", kind: "select", wide: true, options: [["author", "Author(s)"], ["editor", "Editor(s)"]] },
    AUTH,
    T("title", "Title", { wide: true, ph: "Contract Law" }),
    T("edition", "Edition (optional)", { ph: "12th" }),
    T("publisher", "Publisher", { ph: "Pearson" }),
    T("year", "Year", { ph: "2020" }),
    T("extra", "Extra detail (optional)", { ph: "vol 2" }),
    T("pin", "Pinpoint (optional)", { ph: "45 or para 2.87" }),
  ] },
  article: { label: "Journal article", fields: [
    AUTH,
    T("title", "Article title", { wide: true, ph: "In Defence of Due Deference" }),
    { key: "yBracket", label: "Year brackets", kind: "select", options: [["round", "(Year)"], ["square", "[Year]"]], wide: true, hint: "Use [Year] when the year identifies the volume, and (Year) when volumes are numbered on their own." },
    T("year", "Year", { ph: "2009" }),
    T("volume", "Volume", { ph: "72", show: (d) => d.yBracket === "round" }),
    T("issue", "Issue (optional)", { ph: "1", show: (d) => d.yBracket === "round" }),
    T("journal", "Journal abbreviation", { ph: "MLR", hint: "Use the standard abbreviation." }),
    T("page", "First page", { ph: "554" }),
    T("pin", "Pinpoint (optional)", { ph: "560 or 560-61" }),
  ] },
};
const DEFAULTS = { case: { form: "both", rBracket: "square", pinKind: "paragraph" }, act: {}, book: { role: "author" }, article: { yBracket: "round" } };

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "value" || k.startsWith("on") || typeof v === "boolean") n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
};

const KEY = "lexcite-library-v1";
const load = () => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(x) ? x.filter((i) => i && TYPES[i.type] && i.data) : [];
  } catch { return []; }
};
let type = "case";
const fresh = (k) => {
  const d = { ...DEFAULTS[k] };
  if (k === "book" || k === "article") d.authors = [{ given: "", family: "" }];
  return d;
};
let data = fresh(type);
let library = load();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(library)); } catch { toast("Could not save in this browser."); }
  $("#count").textContent = library.length;
}
let timer;
function toast(msg) {
  const n = $("#toast");
  n.textContent = msg;
  n.classList.add("on");
  clearTimeout(timer);
  timer = setTimeout(() => n.classList.remove("on"), 1800);
}
async function copy(segs) {
  const html = toHTML(segs), text = toText(segs);
  try {
    if (window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      })]);
    } else {
      await navigator.clipboard.writeText(text);
    }
    toast("Copied");
  } catch { toast("Could not copy. Select the text and copy it by hand."); }
}

// ---------- the form ----------
function authorsWidget() {
  const wrap = el("div");
  const draw = () => {
    wrap.replaceChildren();
    data.authors.forEach((a, i) => {
      const g = el("input", { placeholder: "First name(s)", value: a.given, "aria-label": "First name" });
      const s = el("input", { placeholder: "Surname", value: a.family, "aria-label": "Surname" });
      g.oninput = () => { a.given = g.value; refresh(); };
      s.oninput = () => { a.family = s.value; refresh(); };
      const x = el("button", { type: "button", class: "x", title: "Remove", "aria-label": "Remove name" }, "×");
      x.onclick = () => {
        data.authors.splice(i, 1);
        if (!data.authors.length) data.authors.push({ given: "", family: "" });
        draw(); refresh();
      };
      wrap.append(el("div", { class: "arow" }, g, s, x));
    });
    const add = el("button", { type: "button", class: "link" }, "+ Add another name");
    add.onclick = () => { data.authors.push({ given: "", family: "" }); draw(); refresh(); };
    wrap.append(add);
  };
  draw();
  return wrap;
}

function field(f) {
  const id = "f-" + f.key;
  const box = el("div", { class: "field" + (f.wide ? " wide" : "") });
  box._show = f.show;
  box.append(el("label", { for: id }, f.label));
  let c;
  if (f.kind === "authors") {
    c = authorsWidget();
  } else if (f.kind === "select") {
    c = el("select", { id });
    f.options.forEach(([v, l]) => c.append(el("option", { value: v }, l)));
    c.value = data[f.key] ?? f.options[0][0];
    data[f.key] = c.value;
    c.onchange = () => { data[f.key] = c.value; refresh(); };
  } else {
    c = el("input", { id, placeholder: f.ph || "", value: data[f.key] || "", autocomplete: "off" });
    c.oninput = () => { data[f.key] = c.value; refresh(); };
  }
  box.append(c);
  if (f.hint) box.append(el("div", { class: "hint" }, f.hint));
  return box;
}

function renderForm() {
  const grid = el("div", { class: "fields" });
  TYPES[type].fields.forEach((f) => grid.append(field(f)));
  $("#form").replaceChildren(grid);
  refresh();
}

function renderTypes() {
  const box = $("#types");
  box.replaceChildren();
  for (const [k, v] of Object.entries(TYPES)) {
    const b = el("button", { class: "chip" + (k === type ? " on" : ""), type: "button" }, v.label);
    b.onclick = () => { type = k; data = fresh(k); renderTypes(); renderForm(); };
    box.append(b);
  }
}

// ---------- the preview ----------
function block(title, segs) {
  const p = el("p", { class: "cite" });
  p.innerHTML = toHTML(segs);
  const b = el("button", { class: "btn", type: "button" }, "Copy " + title.toLowerCase());
  b.onclick = () => copy(segs);
  return el("div", { class: "pv" }, el("h3", {}, title), p, b);
}

function renderPreview() {
  const r = format(type, data);
  const box = $("#preview");
  box.replaceChildren(el("h2", {}, "Preview"));
  if (r.ok) box.append(block("Footnote", r.footnote), block("Bibliography", r.bibliography));
  else box.append(el("p", { class: "empty" }, "Still needed: " + r.missing.join(", ") + "."));
  const save = el("button", { class: "btn main", type: "button", disabled: !r.ok }, "Save to library");
  save.onclick = () => {
    library.unshift({ id: Date.now().toString(36), type, data: structuredClone(data) });
    persist();
    toast("Saved to library");
    data = fresh(type);
    renderForm();
  };
  const clear = el("button", { class: "btn", type: "button" }, "Clear");
  clear.onclick = () => { data = fresh(type); renderForm(); };
  box.append(el("div", { class: "row" }, save, clear));
}

function refresh() {
  document.querySelectorAll("#form .field").forEach((b) => { b.hidden = b._show ? !b._show(data) : false; });
  renderPreview();
}

// ---------- the library ----------
function renderLibrary() {
  const box = $("#library");
  box.replaceChildren();
  if (!library.length) {
    box.append(el("p", { class: "card empty" }, "Nothing saved yet. Build a citation on the Cite tab and press Save to library."));
    return;
  }
  for (const item of library) {
    const r = format(item.type, item.data);
    const p = el("p", { class: "cite" });
    p.innerHTML = toHTML(r.footnote);
    const a = el("button", { class: "btn", type: "button" }, "Copy footnote");
    a.onclick = () => copy(r.footnote);
    const b = el("button", { class: "btn", type: "button" }, "Copy bibliography");
    b.onclick = () => copy(r.bibliography);
    const d = el("button", { class: "btn", type: "button" }, "Delete");
    d.onclick = () => {
      if (!confirm("Delete this citation?")) return;
      library = library.filter((x) => x !== item);
      persist();
      renderLibrary();
    };
    box.append(el("div", { class: "card item" }, el("span", { class: "tag" }, TYPES[item.type].label), p, el("div", { class: "row" }, a, b, d)));
  }
}

document.querySelectorAll(".nav button").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll(".nav button").forEach((x) => x.classList.toggle("on", x === b));
    $("#cite").hidden = b.dataset.view !== "cite";
    $("#library").hidden = b.dataset.view !== "library";
    if (b.dataset.view === "library") renderLibrary();
  };
});

$("#count").textContent = library.length;
renderTypes();
renderForm();

// Offline support: skipped on localhost so your edits always show while you build.
if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) {
  navigator.serviceWorker.register("sw.js");
}
