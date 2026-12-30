/* SLAB Studio chrome: theme switch, stem mixer, private library, about. */
const STEMS = ["vocals", "drums", "bass", "guitar", "piano", "other"];
const EFFECTS = ["pitch", "stretch", "screw", "chop", "tape_stop", "spin_up", "scratch", "pan", "saturate", "bass"];

const state = {
  candy: localStorage.getItem("slab-candy") || "purple",
  channels: Object.fromEntries(STEMS.map((name) => [name, {volume: 0.85, pan: 0, mute: false, solo: false, effect: ""}])),
  master: 0.9,
  playing: false,
  nodes: null,
};

function $(id) { return document.getElementById(id); }

function applyCandy(name) {
  state.candy = name;
  document.documentElement.dataset.candy = name;
  localStorage.setItem("slab-candy", name);
}

function brand() {
  document.documentElement.classList.add("slab-studio");
  document.title = "SLAB Studio";
  applyCandy(state.candy);
  const brand = document.querySelector(".brand");
  if (brand) {
    brand.href = "#slab";
    brand.removeAttribute("target");
    brand.innerHTML = `<img src="/slab-logo.svg" alt="" width="36" height="36"><strong>SLAB Studio</strong><span class="edition" id="flash-edition">syrup</span>`;
  }
  const about = document.querySelector("#settings-about .about");
  if (about) {
    about.innerHTML = `<img src="/slab-logo.svg" alt="" width="56" height="56"><div><b>SLAB Studio</b><small id="about-version" dir="ltr"></small></div>`;
  }
  const logo = document.querySelector('link[rel="icon"]');
  if (logo) logo.href = "/slab-logo.svg";
}

function dock() {
  if ($("slab-dock")) return;
  const bar = document.createElement("div");
  bar.id = "slab-dock";
  bar.innerHTML = `
    <button type="button" data-slab="mixer">Stem mixer</button>
    <button type="button" data-slab="library">Reference library</button>
    <button type="button" data-slab="about">About</button>
    <label class="slab-candy-label">Candy <select id="slab-candy"><option value="purple">Purple</option><option value="red">Red</option><option value="blue">Blue</option></select></label>
    <span class="figures slab-license">HTDemucs 6-stem · MIT · DeFormer non-commercial</span>`;
  const top = document.querySelector(".top");
  top?.append(bar);
  const panel = document.createElement("section");
  panel.id = "slab-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "SLAB Studio");
  document.body.append(panel);
  bar.addEventListener("click", (event) => {
    const name = event.target.dataset?.slab;
    if (name) openPanel(name);
  });
  $("slab-candy").value = state.candy;
  $("slab-candy").onchange = (event) => applyCandy(event.target.value);
}

function placePanel() {
  const panel = $("slab-panel");
  const top = document.querySelector(".top");
  const play = document.querySelector(".playbar");
  if (!panel || !top) return;
  const gap = 8;
  panel.style.top = `${Math.round(top.getBoundingClientRect().bottom + gap)}px`;
  const bottom = play ? Math.max(gap, window.innerHeight - play.getBoundingClientRect().top + gap) : 86;
  panel.style.bottom = `${Math.round(bottom)}px`;
}

function openPanel(name) {
  const panel = $("slab-panel");
  panel.classList.add("open");
  if (name === "mixer") drawMixer(panel);
  if (name === "library") drawLibrary(panel);
  if (name === "about") drawAbout(panel);
  placePanel();
}

function closePanel() {
  $("slab-panel")?.classList.remove("open");
  stopDemo();
}

function drawAbout(panel) {
  panel.innerHTML = `
    <button type="button" class="quiet" id="slab-close">Close</button>
    <h2 class="slab-neon">SLAB Studio</h2>
    <div class="slab-about">
      <p>SLAB Studio is a local music desk for Southern soul, R&amp;B, hip-hop, blues, and chopped-and-screwed records.</p>
      <p>It is based on ACE Music V1 Flash. The engine, models, and upstream app stay credited here.</p>
      <p><a href="https://github.com/ACE-Music/ACE-Music-V1-Flash" target="_blank" rel="noopener">ACE Music V1 Flash</a> · Apache 2.0 code · model weights under the ACE Music v1 Flash Community License.</p>
      <p>See LICENSE, docs/ACKNOWLEDGEMENTS.md, and NOTICE.</p>
    </div>`;
  $("slab-close").onclick = closePanel;
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function drawLibrary(panel) {
  panel.innerHTML = `<button type="button" class="quiet" id="slab-close">Close</button>
    <h2 class="slab-neon">Reference library</h2>
    <p class="slab-lead">Your songs stay in Application Support on this Mac. They are never committed or uploaded. Owned songs can feed a later LoRA; Phase 1 does not train.</p>
    <form id="slab-import" class="slab-library">
      <input type="file" id="slab-file" accept="audio/*" required>
      <input id="slab-title" placeholder="Title">
      <input id="slab-bpm" placeholder="BPM" type="number">
      <input id="slab-key" placeholder="Key">
      <input id="slab-genre" placeholder="Genre">
      <select id="slab-rights"><option value="owned">Owned</option><option value="licensed">Licensed</option><option value="unknown">Unknown</option></select>
      <button class="primary" type="submit">Import</button>
    </form>
    <div id="slab-songs" class="slab-library"></div>`;
  $("slab-close").onclick = closePanel;
  $("slab-import").onsubmit = async (event) => {
    event.preventDefault();
    const file = $("slab-file").files[0];
    const bytes = new Uint8Array(await file.arrayBuffer());
    await fetch("/api/slab/library/import", {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({
        filename: file.name,
        data_base64: bytesToBase64(bytes),
        title: $("slab-title").value,
        bpm: $("slab-bpm").value ? Number($("slab-bpm").value) : null,
        key: $("slab-key").value,
        genre: $("slab-genre").value,
        rights: $("slab-rights").value,
      }),
    });
    refreshLibrary();
  };
  refreshLibrary();
}

async function refreshLibrary() {
  const box = $("slab-songs");
  if (!box) return;
  const data = await fetch("/api/slab/library").then((r) => r.json()).catch(() => ({songs: []}));
  box.innerHTML = (data.songs || []).map((song) => `
    <article class="slab-card"><div><b>${escapeHtml(song.title)}</b><div class="figures">${song.bpm || "?"} BPM · ${escapeHtml(song.key || "no key")} · ${escapeHtml(song.genre || "no genre")} · ${escapeHtml(song.rights)}</div></div>
    <span class="figures">${song.lora_ready ? "LoRA-ready later" : "not for training"}</span></article>`).join("") || `<p class="figures">No songs imported yet.</p>`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[ch]));
}

function wheelSvg() {
  const spokes = [];
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8;
    const x2 = 32 + Math.cos(a) * 22;
    const y2 = 32 + Math.sin(a) * 22;
    spokes.push(`<line x1="32" y1="32" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`);
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="#1a1620" stroke="#d4a017" stroke-width="3"/>
    <circle cx="32" cy="32" r="25.5" fill="#2a2433" stroke="#d7dde4" stroke-width="2.4"/>
    <g stroke="#e8eef4" stroke-width="1.15" stroke-linecap="round">${spokes.join("")}</g>
    <circle cx="32" cy="32" r="7.5" fill="#120816" stroke="#e0b84a" stroke-width="2.2"/>
    <circle cx="32" cy="32" r="2.4" fill="#d7dde4"/>
  </svg>`;
}

function drawMixer(panel) {
  panel.innerHTML = `<button type="button" class="quiet" id="slab-close">Close</button>
    <h2 class="slab-neon">Stem mixer</h2>
    <p class="slab-lead">Each stem has a chrome fader, elbow-wheel pan, mute, solo, meter, and an effects slot. Export writes 24-bit 48 kHz WAV files for Logic, lined up from bar 1.</p>
    <div class="slab-mixer" id="slab-mixer"></div>
    <div class="slab-actions">
      <button type="button" class="primary" id="slab-play">Play demo stems</button>
      <button type="button" id="slab-export">Export for Logic</button>
      <span id="slab-export-status" class="figures"></span>
    </div>`;
  $("slab-close").onclick = closePanel;
  const mixer = $("slab-mixer");
  mixer.append(...STEMS.map((name) => strip(name, false)), strip("master", true));
  $("slab-play").onclick = () => (state.playing ? stopDemo() : playDemo());
  $("slab-export").onclick = exportDemo;
}

function strip(name, master) {
  const node = document.createElement("div");
  node.className = `slab-strip${master ? " master" : ""}`;
  const ch = master ? {volume: state.master, pan: 0} : state.channels[name];
  node.innerHTML = `<h3>${name}</h3>
    ${master ? "" : `<div class="slab-knob" data-pan="${name}" title="Pan">${wheelSvg()}<i></i></div>`}
    <div class="slab-fader-row">
      <input class="slab-fader" data-fader="${name}" type="range" min="0" max="1" step="0.01" value="${ch.volume}" aria-label="${name} volume">
      <div class="slab-meter" aria-hidden="true"><b data-meter="${name}"></b></div>
    </div>
    ${master ? "" : `<div class="slab-keys"><button type="button" data-mute="${name}" aria-pressed="${ch.mute}">M</button><button type="button" data-solo="${name}" aria-pressed="${ch.solo}">S</button></div>
    <select class="slab-fx" data-fx="${name}" aria-label="${name} effect"><option value="">No effect</option>${EFFECTS.map((fx) => `<option ${ch.effect === fx ? "selected" : ""}>${fx}</option>`).join("")}</select>`}`;
  node.querySelector(`[data-fader="${name}"]`).oninput = (event) => {
    const value = Number(event.target.value);
    if (master) state.master = value; else state.channels[name].volume = value;
    applyGains();
  };
  const knob = node.querySelector(`[data-pan="${name}"]`);
  if (knob) {
    const setPan = (clientX) => {
      const box = knob.getBoundingClientRect();
      const pan = Math.max(-1, Math.min(1, ((clientX - box.left) / box.width) * 2 - 1));
      state.channels[name].pan = pan;
      knob.querySelector("i").style.transform = `rotate(${pan * 120}deg)`;
      applyGains();
    };
    knob.onpointerdown = (event) => { knob.setPointerCapture(event.pointerId); setPan(event.clientX); };
    knob.onpointermove = (event) => { if (event.buttons) setPan(event.clientX); };
  }
  node.querySelector(`[data-mute="${name}"]`)?.addEventListener("click", (event) => {
    state.channels[name].mute = !state.channels[name].mute;
    event.currentTarget.setAttribute("aria-pressed", String(state.channels[name].mute));
    applyGains();
  });
  node.querySelector(`[data-solo="${name}"]`)?.addEventListener("click", (event) => {
    state.channels[name].solo = !state.channels[name].solo;
    event.currentTarget.setAttribute("aria-pressed", String(state.channels[name].solo));
    applyGains();
  });
  node.querySelector(`[data-fx="${name}"]`)?.addEventListener("change", (event) => {
    state.channels[name].effect = event.target.value;
  });
  return node;
}

function applyGains() {
  if (!state.nodes) return;
  const solo = STEMS.some((name) => state.channels[name].solo);
  for (const name of STEMS) {
    const ch = state.channels[name];
    const silent = ch.mute || (solo && !ch.solo);
    state.nodes.gains[name].gain.value = silent ? 0 : ch.volume * state.master;
    state.nodes.pans[name].pan.value = ch.pan;
  }
}

async function playDemo() {
  const ctx = new AudioContext({sampleRate: 48000});
  const gains = {}, pans = {}, analysers = {};
  await fetch("/api/slab/demo").catch(() => null);
  for (const name of STEMS) {
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    gain.connect(panner).connect(analyser).connect(ctx.destination);
    gains[name] = gain; pans[name] = panner; analysers[name] = analyser;
    try {
      const wav = await fetch(`/api/slab/demo/${name}.wav`).then((r) => r.arrayBuffer());
      const buffer = await ctx.decodeAudioData(wav.slice(0));
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start();
    } catch {
      const osc = ctx.createOscillator();
      osc.frequency.value = {vocals: 220, drums: 70, bass: 55, guitar: 330, piano: 440, other: 523}[name];
      osc.type = name === "drums" ? "square" : "sine";
      osc.connect(gain);
      osc.start();
    }
  }
  state.nodes = {ctx, gains, pans, analysers};
  state.playing = true;
  $("slab-play").textContent = "Stop";
  applyGains();
  meterLoop();
}

function meterLoop() {
  if (!state.playing || !state.nodes) return;
  const data = new Uint8Array(32);
  let master = 0;
  for (const name of STEMS) {
    state.nodes.analysers[name].getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
    master = Math.max(master, peak);
    const bar = document.querySelector(`[data-meter="${name}"]`);
    if (bar) bar.style.height = `${Math.round(peak * 100)}%`;
  }
  const bar = document.querySelector('[data-meter="master"]');
  if (bar) bar.style.height = `${Math.round(master * 100)}%`;
  requestAnimationFrame(meterLoop);
}

function stopDemo() {
  if (state.nodes) {
    state.nodes.ctx.close();
    state.nodes = null;
  }
  state.playing = false;
  const button = $("slab-play");
  if (button) button.textContent = "Play demo stems";
}

async function exportDemo() {
  const status = $("slab-export-status");
  status.textContent = "Writing Logic WAVs…";
  const reply = await fetch("/api/slab/export-demo", {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify({title: "Demo Slab", bpm: 72, key: "Am", channels: state.channels, master: state.master}),
  }).then((r) => r.json()).catch((err) => ({error: String(err)}));
  status.textContent = reply.destination ? `Wrote ${reply.destination}` : (reply.error || "Export failed");
}

function boot() {
  brand();
  dock();
}

document.addEventListener("DOMContentLoaded", boot);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closePanel();
});
window.addEventListener("resize", () => {
  if ($("slab-panel")?.classList.contains("open")) placePanel();
});
