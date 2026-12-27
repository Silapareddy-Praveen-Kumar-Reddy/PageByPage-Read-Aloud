const $ = id => document.getElementById(id);
const synth = window.speechSynthesis;
const SAMPLE = ["This is a sample page. Press Play and I will read it to you. Tap any sentence to start from there.", "When you are ready, open your own PDF. Large books are fine, because only a few pages are prepared at a time."];
let doc = null, key = "", total = 1, page = 1, index = 0, sentences = SAMPLE.flatMap(split), playing = false, run = 0, load = 0, lock = null;
const cache = new Map();

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("pagebypage", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("books");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveBook(file) {
  try { (await database()).transaction("books", "readwrite").objectStore("books").put(file, "last"); } catch {}
}

async function lastBook() {
  try {
    const db = await database();
    return await new Promise(resolve => {
      const request = db.transaction("books").objectStore("books").get("last");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
  } catch { return null; }
}

function split(text) {
  return (text.match(/[^.!?।]+(?:[.!?।]+["'”’)]*(?=\s|$)|$)|[^.!?।]*[.!?।]/g) || [])
    .flatMap(s => s.trim().match(/.{1,220}(?:\s|$)|.{1,220}/g) || [])
    .map(s => s.trim()).filter(Boolean);
}

function textDoc(paragraphs) {
  const pages = [];
  let current = [], size = 0;
  for (const paragraph of paragraphs) {
    current.push(/[.!?।:"”’)]$/.test(paragraph) ? paragraph : paragraph + ".");
    size += paragraph.length;
    if (size > 1200) { pages.push(current); current = []; size = 0; }
  }
  if (current.length) pages.push(current);
  if (!pages.length) pages.push([]);
  return {
    plain: true,
    numPages: pages.length,
    destroy() {},
    getPage: n => Promise.resolve({ getTextContent: () => Promise.resolve({ items: pages[n - 1].map(str => ({ str, hasEOL: true })) }) })
  };
}

function lines(number) {
  if (!cache.has(number)) {
    const owner = doc;
    cache.set(number, owner.getPage(number).then(p => p.getTextContent()).then(content => {
      const out = [];
      let line = "";
      for (const item of content.items) {
        line += item.str;
        if (item.hasEOL) { out.push(line.trim()); line = ""; }
      }
      out.push(line.trim());
      return out.filter(Boolean);
    }));
  }
  return cache.get(number);
}

const shape = line => (line || "").replace(/\d+/g, "#");

async function pageSentences(number) {
  const own = await lines(number);
  if (doc.plain) return split(own.join(" ").replace(/\s+/g, " "));
  const near = await Promise.all([number - 1, number + 1].filter(n => n >= 1 && n <= total).map(lines));
  const body = own.filter((line, i) => {
    const edge = i === 0 || i === own.length - 1;
    if (!edge) return true;
    if (/^(page\s*)?(\d+|[ivxl]+)$/i.test(line)) return false;
    return !near.some(other => shape(other[i === 0 ? 0 : other.length - 1]) === shape(line));
  });
  return split(body.join("\n").replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2").replace(/\s+/g, " "));
}

function render() {
  $("text").replaceChildren(...sentences.map((s, i) => {
    const span = document.createElement("span");
    span.textContent = s + " ";
    span.onclick = () => { index = i; mark(); if (playing) speak(); };
    return span;
  }));
  if (!sentences.length) $("text").textContent = "No readable text on this page. It may be blank or a scanned image.";
  $("page").value = page;
  $("page").max = total;
  $("total").textContent = "of " + total;
  mark();
}

function mark() {
  [...$("text").children].forEach((el, i) => el.classList.toggle("on", i === index));
  const current = $("text").children[index];
  if (current && playing) current.scrollIntoView({ block: "center", behavior: "smooth" });
  if (key) store.set(key, { page, index });
}

async function goTo(number, at = 0) {
  if (!doc) return;
  const ticket = ++load;
  run++;
  synth?.cancel();
  page = Math.min(Math.max(1, Math.trunc(number) || 1), total);
  index = at;
  $("status").textContent = "Loading page " + page + "…";
  try {
    const result = await pageSentences(page);
    if (ticket !== load) return;
    sentences = result;
    index = Math.min(at, Math.max(0, sentences.length - 1));
    render();
    $("status").textContent = sentences.length ? "" : "Page " + page + " has no text. Scanned books need OCR first.";
    for (const n of cache.keys()) if (n < page - 1 || n > page + 2) cache.delete(n);
    for (const n of [page + 1, page + 2]) if (n <= total) lines(n).catch(() => cache.delete(n));
    if (playing) sentences.length ? speak() : skip();
  } catch {
    cache.clear();
    if (ticket === load) { stop(); $("status").textContent = "Couldn't read page " + page + ". Try another page."; }
  }
}

function skip() {
  if (page < total) goTo(page + 1);
  else { stop(); $("status").textContent = "Finished."; }
}

function speak() {
  const ticket = ++run;
  synth.cancel();
  if (!sentences[index]) return stop();
  const u = new SpeechSynthesisUtterance(sentences[index]);
  const voice = synth.getVoices().find(v => v.voiceURI === $("voice").value);
  if (voice) { u.voice = voice; u.lang = voice.lang; }
  u.rate = Number($("rate").value);
  u.pitch = Number($("pitch").value);
  u.onend = () => {
    if (ticket !== run || !playing) return;
    if (index < sentences.length - 1) { index++; mark(); speak(); }
    else if (doc) skip();
    else { index = 0; stop(); mark(); }
  };
  u.onerror = e => {
    if (ticket !== run || e.error === "interrupted" || e.error === "canceled") return;
    stop();
    $("status").textContent = "The voice didn't start. Try another voice, or open this page in Chrome or Edge.";
  };
  mark();
  synth.speak(u);
}

async function play() {
  if (!synth) { $("status").textContent = "This browser can't speak. Open the page in Chrome or Edge."; return; }
  playing = true;
  $("play").textContent = "Pause";
  speak();
  try { lock = await navigator.wakeLock?.request("screen"); } catch {}
}

function stop() {
  playing = false;
  run++;
  synth?.cancel();
  $("play").textContent = "Play";
  lock?.release().catch(() => {});
  lock = null;
}

async function openText(title, paragraphs, id) {
  stop();
  load++;
  doc?.destroy();
  doc = textDoc(paragraphs);
  showFile(title);
  cache.clear();
  total = doc.numPages;
  key = "pos:text:" + id;
  const saved = store.get(key);
  await goTo(Math.min(saved?.page || 1, total), saved?.index || 0);
  $("status").textContent = sentences.length ? "Reading: " + title : "No readable text found.";
}

async function openTextFile(file) {
  stop();
  $("status").textContent = "Opening " + file.name + "…";
  try {
    const text = await file.text();
    let title = file.name, paragraphs;
    if (/\.html?$/i.test(file.name) || file.type === "text/html") {
      const article = globalThis.__pbpExtract(new DOMParser().parseFromString(text, "text/html"));
      title = article.title || file.name;
      paragraphs = article.paragraphs;
    } else {
      paragraphs = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    }
    await openText(title, paragraphs, file.name + ":" + file.size);
  } catch {
    $("status").textContent = "Couldn't open that file.";
  }
}

async function open(file) {
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return openTextFile(file);
  stop();
  const ticket = ++load;
  $("status").textContent = "Opening " + file.name + "…";
  try {
    const next = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    if (ticket !== load) return next.destroy();
    doc?.destroy();
    doc = next;
    showFile(file.name);
    cache.clear();
    total = doc.numPages;
    key = "pos:" + file.name + ":" + file.size;
    const saved = store.get(key);
    const start = Math.min(saved?.page || 1, total);
    let first = start;
    while (first <= Math.min(total, start + 29) && !(await pageSentences(first)).length) {
      if (ticket !== load) return;
      first++;
    }
    if (ticket !== load) return;
    const found = first <= Math.min(total, start + 29);
    await goTo(found ? first : start, first === start ? saved?.index || 0 : 0);
    saveBook(file);
    if (!found) $("status").textContent = "No text found in 30 pages. This looks like a scanned PDF, which needs OCR first.";
    else if (first > start) $("status").textContent = "Skipped " + (first - start) + " page(s) without text, such as the cover.";
  } catch (e) {
    $("status").textContent = e?.name === "PasswordException" ? "This PDF is password protected. Remove the password and open it again." : "Couldn't open that file. Check that it is a valid PDF.";
  }
}

function showFile(name) {
  $("currentName").textContent = name;
  $("currentName").title = name;
  $("current").hidden = false;
}

async function clearBook() {
  stop();
  load++;
  const old = key;
  doc?.destroy();
  doc = null;
  key = "";
  cache.clear();
  total = 1;
  page = 1;
  index = 0;
  sentences = SAMPLE.flatMap(split);
  $("current").hidden = true;
  if (old) { try { localStorage.removeItem(old); } catch {} }
  try { (await database()).transaction("books", "readwrite").objectStore("books").delete("last"); } catch {}
  render();
  $("status").textContent = "File removed. Open another file, or press Play to hear the sample.";
}

function voices() {
  const chosen = $("voice").value || store.get("voice");
  const langs = (navigator.languages || [navigator.language || "en"]).map(l => l.toLowerCase());
  const rank = v => { const l = v.lang.toLowerCase().replace("_", "-"); const i = langs.findIndex(x => x === l); if (i >= 0) return i; const j = langs.findIndex(x => x.split("-")[0] === l.split("-")[0]); return j >= 0 ? 50 + j : 1000; };
  const names = (() => { try { return new Intl.DisplayNames(["en"], { type: "language" }); } catch { return null; } })();
  allVoices = synth.getVoices().map(v => ({ v, label: v.name + " (" + v.lang + ")", hay: (v.name + " " + v.lang + " " + (names ? (() => { try { return names.of(v.lang); } catch { return ""; } })() : "")).toLowerCase(), rank: rank(v) })).sort((a, b) => a.rank - b.rank);
  renderVoices(chosen);
}
function renderVoices(chosen) {
  const q = $("voiceSearch").value.trim().toLowerCase();
  chosen = chosen || $("voice").value || store.get("voice");
  const words = q.split(/\s+/).filter(Boolean);
  const shown = allVoices.filter(o => words.every(w => o.hay.includes(w)));
  $("voice").replaceChildren(...shown.map(o => new Option(o.label, o.v.voiceURI)));
  const pick = shown.find(o => o.v.voiceURI === chosen) || (q ? shown[0] : shown.find(o => o.v.lang === "en-IN") || shown.find(o => o.v.lang.startsWith("en")) || shown[0]);
  if (pick) $("voice").value = pick.v.voiceURI;
  $("voiceCount").textContent = q ? shown.length + " of " + allVoices.length + " voices" : "";
}
let allVoices = [];
$("voiceSearch").oninput = () => renderVoices($("voice").value);

$("file").onchange = e => { if (e.target.files[0]) open(e.target.files[0]); e.target.value = ""; };
$("clear").onclick = clearBook;
$("play").onclick = () => playing ? stop() : play();
$("prev").onclick = () => goTo(page - 1);
$("next").onclick = () => goTo(page + 1);
$("page").onchange = e => doc ? goTo(Number(e.target.value)) : e.target.value = 1;
function label() {
  $("rateOut").textContent = Number($("rate").value).toFixed(2) + "×";
  $("pitchOut").textContent = Number($("pitch").value).toFixed(2);
}
for (const name of ["rate", "pitch"]) {
  $(name).value = store.get(name) || "1";
  $(name).oninput = label;
  $(name).onchange = () => { store.set(name, $(name).value); if (playing) speak(); };
}
label();
$("toggle").onclick = () => {
  $("settings").hidden = !$("settings").hidden;
  $("toggle").setAttribute("aria-expanded", String(!$("settings").hidden));
};
$("test").onclick = () => {
  if (!synth) return;
  stop();
  const u = new SpeechSynthesisUtterance("This is how I will read your book.");
  const voice = synth.getVoices().find(v => v.voiceURI === $("voice").value);
  if (voice) { u.voice = voice; u.lang = voice.lang; }
  u.rate = Number($("rate").value);
  u.pitch = Number($("pitch").value);
  synth.speak(u);
};
$("reset").onclick = () => {
  for (const name of ["rate", "pitch"]) { $(name).value = "1"; store.set(name, "1"); }
  label();
  if (playing) speak();
};
$("voice").onchange = () => { store.set("voice", $("voice").value); if (playing) speak(); };
if (synth) { voices(); synth.onvoiceschanged = voices; window.addEventListener("pagehide", () => synth.cancel()); }
render();
async function pending() {
  try { return (await chrome.storage.session.get("captured")).captured || null; } catch { return null; }
}

async function showCapture(c) {
  let host = "";
  try { host = " (" + new URL(c.url).hostname + ")"; } catch {}
  $("captureTitle").textContent = (c.title || "This page") + host;
  $("readSelection").hidden = !c.selection || c.selection.length < 20;
  $("capture").hidden = false;
  const done = () => { $("capture").hidden = true; chrome.storage.session.remove("captured").catch(() => {}); };
  $("readPage").onclick = () => { done(); openText(c.title || "This page", c.paragraphs, c.url); };
  $("readSelection").onclick = () => { done(); openText("Selected text", c.selection.split(/\r?\n/).map(line => line.trim()).filter(Boolean), c.url + "#selection"); };
  $("dismiss").onclick = done;
}

pending().then(c => {
  if (c?.paragraphs?.length) showCapture(c);
  return lastBook();
}).then(file => { if (file && !doc && !load) open(file); });
const closeSettings = () => {
  $("settings").hidden = true;
  $("toggle").setAttribute("aria-expanded", "false");
};
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSettings(); });
document.addEventListener("click", e => { if (!e.target.closest("footer")) closeSettings(); });

try { chrome.storage.onChanged.addListener((c, area) => { if (area === "session" && c.captured?.newValue?.paragraphs?.length) showCapture(c.captured.newValue); }); } catch {}
