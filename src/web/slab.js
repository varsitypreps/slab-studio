/* SLAB Studio chrome: theme switch, stem mixer, private library, about. */
const STEMS = ["vocals", "drums", "bass", "guitar", "piano", "other"];
const EFFECTS = ["pitch", "stretch", "screw", "chop", "tape_stop", "spin_up", "scratch", "pan", "saturate", "bass"];
const FX_PARAMS = {
  pitch: [{key: "semitones", label: "Semitones", min: -12, max: 12, step: 1, value: 0}],
  stretch: [{key: "ratio", label: "Length", min: 0.5, max: 2, step: 0.01, value: 1}],
  screw: [{key: "speed", label: "Speed", min: 0.5, max: 1, step: 0.01, value: 0.75}],
  chop: [
    {key: "repeats", label: "Repeats", min: 1, max: 8, step: 1, value: 2},
    {key: "division", label: "Grid", min: 0.0625, max: 1, step: 0.0625, value: 0.5},
    {key: "start_beat", label: "Start beat", min: 0, max: 16, step: 0.25, value: 0},
  ],
  tape_stop: [{key: "seconds", label: "Seconds", min: 0.2, max: 4, step: 0.05, value: 1.2}],
  spin_up: [{key: "seconds", label: "Seconds", min: 0.2, max: 4, step: 0.05, value: 1.2}],
  scratch: [{key: "cycles", label: "Cycles", min: 1, max: 12, step: 1, value: 4}],
  pan: [{key: "position", label: "Place", min: -1, max: 1, step: 0.01, value: 0}],
  saturate: [{key: "drive", label: "Drive", min: 1, max: 6, step: 0.05, value: 1.8}],
  bass: [{key: "gain_db", label: "Bass dB", min: 0, max: 12, step: 0.1, value: 4}],
};
const GRID = [
  {label: "1/4", value: 1},
  {label: "1/8", value: 0.5},
  {label: "1/16", value: 0.25},
  {label: "1/32", value: 0.125},
];

const SUGGESTED_PRESET = {
  vocals: "lead_vocal",
  drums: "drums",
  bass: "bass",
  guitar: "guitar",
  piano: "piano",
  other: "generic",
};

function blankHumanizer(stem) {
  return {
    enabled: false,
    preset: SUGGESTED_PRESET[stem] || "generic",
    timing_ms: 8,
    drift_cents: 3,
    vibrato_cents: 4,
    vibrato_hz: 5,
    dynamics: 0.16,
    attack: 0.08,
    sustain: 0.04,
    groove: 0.25,
    wet: 1,
    seed: 1,
    bypass: false,
    groove_stem: "",
    mode: "poly",
    ab: "B",
    user_preset: "",
    custom: false,
  };
}

function blankChannel(stem) {
  return {volume: 0.85, pan: 0, mute: false, solo: false, effect: "", params: {}, humanizer: blankHumanizer(stem)};
}

const state = {
  candy: localStorage.getItem("slab-candy") || "purple",
  channels: Object.fromEntries(STEMS.map((name) => [name, blankChannel(name)])),
  masterChannel: {effect: "", params: {}},
  master: 0.9,
  playing: false,
  song: null,
  demo: false,
  selected: "vocals",
  automation: {},
  lane: "volume",
  clipHeld: false,
  includeMaster: true,
  nodes: null,
};

function $(id) { return document.getElementById(id); }

function engine() { return window.SlabEngine; }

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
    <button type="button" data-slab="humanizer">Humanizer</button>
    <button type="button" data-slab="sampler">Sampler</button>
    <button type="button" data-slab="visuals">Visuals</button>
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
  window.SlabSampler?.close();
  window.SlabVisuals?.close();
  panel.classList.add("open");
  if (name === "mixer") drawMixer(panel);
  if (name === "humanizer") window.SlabHumanizer?.draw(panel);
  if (name === "sampler") { stopPlayback(false); window.SlabSampler?.draw(panel); }
  if (name === "visuals") { stopPlayback(false); window.SlabVisuals?.draw(panel); }
  if (name === "library") drawLibrary(panel);
  if (name === "about") drawAbout(panel);
  placePanel();
}

function closePanel() {
  window.SlabSampler?.close();
  window.SlabVisuals?.close();
  $("slab-panel")?.classList.remove("open");
  stopPlayback(false);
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

function songBpm() {
  return Number(state.song?.bpm) || 72;
}

function effectChain(channel, bpm) {
  if (!channel?.effect) return [];
  const params = {...(channel.params || {})};
  if (channel.effect === "chop" && params.bpm == null) params.bpm = bpm;
  return [{effect: channel.effect, params}];
}

function lanesFor(name) {
  if (!state.automation[name]) state.automation[name] = {};
  return state.automation[name];
}

function mixerPayload() {
  const bpm = songBpm();
  const channels = {};
  for (const name of STEMS) {
    const ch = state.channels[name];
    channels[name] = {
      volume: ch.volume,
      pan: ch.pan,
      mute: ch.mute,
      solo: ch.solo,
      effect: ch.effect,
      params: ch.params,
      effects: effectChain(ch, bpm),
      humanizer: ch.humanizer?.enabled ? {...ch.humanizer} : null,
    };
  }
  return {
    song: state.song?.id || "",
    demo: state.demo,
    title: state.song?.title || "Demo slab",
    bpm,
    key: state.song?.key || "",
    channels,
    master: state.master,
    master_effect: state.masterChannel.effect,
    master_params: state.masterChannel.params,
    master_effects: effectChain(state.masterChannel, bpm),
    automation: state.automation,
    include_master: state.includeMaster,
  };
}

async function drawMixer(panel) {
  panel.innerHTML = `<button type="button" class="quiet" id="slab-close">Close</button>
    <h2 class="slab-neon">Stem mixer</h2>
    <p class="slab-lead">Load a generated or imported song. Every stem starts on one clock. Effects preview with the same DSP that Logic export writes.</p>
    <div class="slab-songbar">
      <label>Song <select id="slab-song"></select></label>
      <button type="button" id="slab-load">Load stems</button>
      <label class="slab-file">Import song <input type="file" id="slab-song-file" accept="audio/*"></label>
      <button type="button" id="slab-separate">Separate HTDemucs 6s</button>
      <button type="button" id="slab-demo">Demo stems</button>
      <span id="slab-song-status" class="figures"></span>
    </div>
    <div class="slab-transport">
      <button type="button" class="primary" id="slab-play">Play</button>
      <button type="button" id="slab-stop">Stop</button>
      <label class="slab-loop"><input type="checkbox" id="slab-loop"> Loop</label>
      <input type="range" id="slab-seek" min="0" max="1" step="0.01" value="0" aria-label="Seek">
      <span id="slab-time" class="figures">0.00</span>
      <span id="slab-tempo" class="figures"></span>
    </div>
    <div class="slab-mixer" id="slab-mixer"></div>
    <div class="slab-desk" id="slab-desk"></div>
    <div class="slab-actions">
      <label class="slab-loop"><input type="checkbox" id="slab-master-file" checked> Include master mix</label>
      <button type="button" id="slab-export">Export for Logic</button>
      <button type="button" id="slab-clip-reset">Reset clip</button>
      <span id="slab-export-status" class="figures"></span>
    </div>
    <div class="slab-master-readout figures" id="slab-master-readout">Peak — · RMS — · LUFS — · Clip clear</div>`;
  $("slab-close").onclick = closePanel;
  const mixer = $("slab-mixer");
  mixer.append(...STEMS.map((name) => strip(name, false)), strip("master", true));
  $("slab-play").onclick = () => (state.playing ? pausePlayback() : playLoaded());
  $("slab-stop").onclick = () => stopPlayback(true);
  $("slab-loop").onchange = (event) => {
    const position = currentPosition();
    if (state.nodes) state.nodes.loop = event.target.checked;
    if (state.playing) startSources(position);
  };
  $("slab-seek").oninput = (event) => {
    const next = Math.max(0, Math.min(Number(event.target.value), state.nodes?.duration || 0));
    if (state.playing) startSources(next);
    else if (state.nodes) state.nodes.offset = next;
    paintTime();
  };
  $("slab-load").onclick = () => loadSelectedSong();
  $("slab-demo").onclick = () => loadDemo();
  $("slab-separate").onclick = () => separateCurrent();
  $("slab-song-file").onchange = (event) => importAndSeparate(event.target.files[0]);
  $("slab-export").onclick = exportLoaded;
  $("slab-clip-reset").onclick = () => { state.clipHeld = false; paintMaster(); };
  $("slab-master-file").onchange = (event) => { state.includeMaster = event.target.checked; };
  drawDesk();
  await refreshSongs();
  const ready = [...($("slab-song")?.options || [])].find((option) => option.dataset.ready === "1");
  if (ready) {
    $("slab-song").value = ready.value;
    await loadSelectedSong();
  }
}

function strip(name, master) {
  const node = document.createElement("div");
  node.className = `slab-strip${master ? " master" : ""}`;
  node.dataset.strip = name;
  const ch = master ? {volume: state.master, pan: 0, effect: state.masterChannel.effect} : state.channels[name];
  node.innerHTML = `<h3>${name}</h3>
    ${master ? "" : `<div class="slab-knob" data-pan="${name}" title="Pan">${wheelSvg()}<i></i></div>`}
    <div class="slab-fader-row">
      <input class="slab-fader" data-fader="${name}" type="range" min="0" max="1" step="0.01" value="${ch.volume}" aria-label="${name} volume">
      <div class="slab-meter" aria-hidden="true"><b data-meter="${name}"></b></div>
    </div>
    ${master ? `<div class="slab-clip" data-clip="master" title="Clip">CLIP</div>` : `<div class="slab-keys"><button type="button" data-mute="${name}" aria-pressed="${state.channels[name].mute}">M</button><button type="button" data-solo="${name}" aria-pressed="${state.channels[name].solo}">S</button></div>`}
    <select class="slab-fx" data-fx="${name}" aria-label="${name} effect"><option value="">No effect</option>${EFFECTS.map((fx) => `<option value="${fx}" ${ch.effect === fx ? "selected" : ""}>${fx}</option>`).join("")}</select>`;
  node.addEventListener("click", () => {
    state.selected = name;
    drawDesk();
  });
  node.querySelector(`[data-fader="${name}"]`).oninput = (event) => {
    const value = Number(event.target.value);
    if (master) state.master = value;
    else {
      state.channels[name].volume = value;
      dropLanePoint(name, "volume", value);
    }
    applyGains();
    queueMasterPreview();
  };
  const knob = node.querySelector(`[data-pan="${name}"]`);
  if (knob) {
    knob.querySelector("i").style.transform = `rotate(${state.channels[name].pan * 120}deg)`;
    const setPan = (clientX) => {
      const box = knob.getBoundingClientRect();
      const pan = Math.max(-1, Math.min(1, ((clientX - box.left) / box.width) * 2 - 1));
      state.channels[name].pan = pan;
      knob.querySelector("i").style.transform = `rotate(${pan * 120}deg)`;
      dropLanePoint(name, "pan", pan);
      applyGains();
      queueMasterPreview();
    };
    knob.onpointerdown = (event) => { knob.setPointerCapture(event.pointerId); setPan(event.clientX); };
    knob.onpointermove = (event) => { if (event.buttons) setPan(event.clientX); };
  }
  node.querySelector(`[data-mute="${name}"]`)?.addEventListener("click", (event) => {
    event.stopPropagation();
    state.channels[name].mute = !state.channels[name].mute;
    event.currentTarget.setAttribute("aria-pressed", String(state.channels[name].mute));
    applyGains();
    queueMasterPreview();
  });
  node.querySelector(`[data-solo="${name}"]`)?.addEventListener("click", (event) => {
    event.stopPropagation();
    state.channels[name].solo = !state.channels[name].solo;
    event.currentTarget.setAttribute("aria-pressed", String(state.channels[name].solo));
    applyGains();
    queueMasterPreview();
  });
  node.querySelector(`[data-fx="${name}"]`)?.addEventListener("change", (event) => {
    event.stopPropagation();
    const channel = engine().channelFor(state, name);
    if (!channel) return;
    channel.effect = event.target.value;
    channel.params = defaultParams(channel.effect);
    state.selected = name;
    drawDesk();
    queuePreview(name);
  });
  return node;
}

function defaultParams(effect) {
  const params = {};
  for (const spec of FX_PARAMS[effect] || []) params[spec.key] = spec.value;
  if (effect === "chop") params.bpm = songBpm();
  return params;
}

function drawDesk() {
  const desk = $("slab-desk");
  if (!desk) return;
  const name = state.selected;
  const channel = engine().channelFor(state, name) || state.masterChannel;
  const specs = FX_PARAMS[channel.effect] || [];
  const lanes = name === "master" ? (state.automation.master || {}) : lanesFor(name);
  desk.innerHTML = `
    <div class="slab-params">
      <b>${escapeHtml(name)}</b>
      <span class="figures">${channel.effect || "no effect"} · ${songBpm()} BPM</span>
      ${specs.map((spec) => `<label>${spec.label}
        <input type="range" data-param="${spec.key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${channel.params?.[spec.key] ?? spec.value}">
        <span data-param-value="${spec.key}">${channel.params?.[spec.key] ?? spec.value}</span></label>`).join("")}
      ${channel.effect === "chop" ? `<label>Grid <select id="slab-grid">${GRID.map((item) => `<option value="${item.value}" ${Number(channel.params?.division) === item.value ? "selected" : ""}>${item.label}</option>`).join("")}</select></label>` : ""}
    </div>
    <div class="slab-auto">
      <label>Lane <select id="slab-lane">
        <option value="volume">Volume</option>
        <option value="pan">Pan</option>
        <option value="fx">Effect</option>
      </select></label>
      <button type="button" id="slab-drop">Drop point</button>
      <button type="button" id="slab-clear-lane">Clear lane</button>
      <div class="slab-points" id="slab-points"></div>
    </div>`;
  $("slab-lane").value = state.lane;
  $("slab-lane").onchange = (event) => { state.lane = event.target.value; paintPoints(); };
  $("slab-drop").onclick = () => {
    const lane = state.lane;
    const value = lane === "volume" ? (name === "master" ? state.master : state.channels[name]?.volume ?? 1)
      : lane === "pan" ? (state.channels[name]?.pan ?? 0)
      : Number(channel.params?.[primaryKey(channel.effect)] ?? 0);
    dropLanePoint(name, lane, value, true);
    paintPoints();
    applyGains();
    queuePreview(name);
  };
  $("slab-clear-lane").onclick = () => {
    const target = name === "master" ? (state.automation.master ||= {}) : lanesFor(name);
    if (state.lane === "fx") target.fx = {};
    else target[state.lane] = [];
    paintPoints();
    applyGains();
    queuePreview(name);
  };
  desk.querySelectorAll("[data-param]").forEach((input) => {
    input.oninput = (event) => {
      const key = event.target.dataset.param;
      const value = Number(event.target.value);
      channel.params[key] = value;
      const label = desk.querySelector(`[data-param-value="${key}"]`);
      if (label) label.textContent = String(value);
      if (state.lane === "fx") dropLanePoint(name, "fx", value);
      queuePreview(name);
    };
  });
  $("slab-grid")?.addEventListener("change", (event) => {
    channel.params.division = Number(event.target.value);
    const slider = desk.querySelector('[data-param="division"]');
    if (slider) slider.value = event.target.value;
    queuePreview(name);
  });
  paintPoints();
}

function primaryKey(effect) {
  return (FX_PARAMS[effect] || [])[0]?.key;
}

function dropLanePoint(name, lane, value, force) {
  const target = name === "master" ? (state.automation.master ||= {}) : lanesFor(name);
  const key = lane === "fx" ? "fx" : lane;
  const existing = lane === "fx" ? (target.fx?.[primaryKey(engine().channelFor(state, name)?.effect)] || []) : (target[key] || []);
  if (!force && !existing.length) return;
  const point = {t: Number(currentPosition().toFixed(3)), v: Number(value)};
  if (lane === "fx") {
    const param = primaryKey(engine().channelFor(state, name)?.effect);
    if (!param) return;
    target.fx ||= {};
    target.fx[param] = [...(target.fx[param] || []).filter((item) => item.t !== point.t), point];
  } else {
    target[key] = [...(target[key] || []).filter((item) => item.t !== point.t), point];
  }
}

function paintPoints() {
  const box = $("slab-points");
  if (!box) return;
  const name = state.selected;
  const target = name === "master" ? (state.automation.master || {}) : (state.automation[name] || {});
  const param = primaryKey(engine().channelFor(state, name)?.effect);
  const points = state.lane === "fx" ? (target.fx?.[param] || []) : (target[state.lane] || []);
  box.innerHTML = points.length
    ? points.map((point) => `<span class="figures">${point.t.toFixed(2)}s → ${point.v}</span>`).join("")
    : `<span class="figures">No points. The fader or knob plays straight through.</span>`;
}

async function refreshSongs() {
  const select = $("slab-song");
  if (!select) return;
  const data = await fetch("/api/slab/songs").then((r) => r.json()).catch(() => ({songs: []}));
  select.innerHTML = (data.songs || []).map((song) => `<option value="${song.id}" data-ready="${song.ready ? "1" : "0"}">${escapeHtml(song.title)} · ${song.ready ? "stems ready" : (song.stems_status || "no stems")}</option>`).join("") || `<option value="">No songs yet</option>`;
}

let songLoadId = 0;
async function loadSelectedSong() {
  const id = $("slab-song")?.value;
  if (!id) return;
  const status = $("slab-song-status");
  status.textContent = "Loading stems…";
  const request = ++songLoadId;
  const song = await fetch(`/api/slab/songs/${id}`).then((r) => r.json());
  if (request !== songLoadId) return;
  if (!song.ready) {
    stopPlayback(true);
    if (state.nodes) { state.nodes.buffers = {}; state.nodes.dry = {}; state.nodes.fx = {}; state.nodes.wet = {}; state.nodes.mixBuffer = null; state.nodes.duration = 0; }
    state.song = song;
    state.demo = false;
    status.textContent = "This song has no stems yet. Separate it with HTDemucs 6s.";
    paintTempo();
    return;
  }
  await loadStemSet(song, false);
}

async function loadDemo() {
  const demo = await fetch("/api/slab/demo").then((r) => r.json());
  await loadStemSet({id: "", title: demo.title, bpm: demo.bpm, key: demo.key, ready: true}, true);
}

async function loadStemSet(song, demo) {
  stopPlayback(true);
  const loadId = ++songLoadId;
  const status = $("slab-song-status");
  status.textContent = "Decoding stems…";
  const ctx = ensureContext();
  const buffers = {};
  let frames = 0;
  for (const name of STEMS) {
    const url = demo ? `/api/slab/demo/${name}.wav` : `/api/slab/songs/${song.id}/stems/${name}.wav`;
    const wav = await fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${name}`);
      return r.arrayBuffer();
    });
    buffers[name] = await ctx.decodeAudioData(wav.slice(0));
    frames = Math.max(frames, buffers[name].length);
  }
  if (loadId !== songLoadId) return;
  for (const name of STEMS) buffers[name] = padBuffer(ctx, buffers[name], frames);
  state.song = song;
  state.demo = demo;
  state.automation = {};
  for (const name of STEMS) {
    state.channels[name].humanizer = blankHumanizer(name);
  }
  window.SlabHumanizer?.resetNotes();
  ensureGraph(ctx);
  state.nodes.buffers = buffers;
  state.nodes.dry = {...buffers};
  state.nodes.fx = {...buffers};
  state.nodes.wet = {};
  state.nodes.duration = frames / ctx.sampleRate;
  state.nodes.mixBuffer = null;
  state.nodes.offset = 0;
  $("slab-seek").max = String(state.nodes.duration || 1);
  status.textContent = `${song.title} · ${STEMS.length} stems loaded`;
  paintTempo();
  paintTime();
  drawDesk();
}

function padBuffer(ctx, buffer, frames) {
  if (buffer.length === frames && buffer.sampleRate === ctx.sampleRate) return buffer;
  const out = ctx.createBuffer(2, frames, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const source = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1));
    out.copyToChannel(source.subarray(0, Math.min(source.length, frames)), channel);
  }
  return out;
}

function ensureContext() {
  if (state.nodes?.ctx) return state.nodes.ctx;
  const ctx = new AudioContext({sampleRate: 48000});
  state.nodes = {ctx, gains: {}, pans: {}, analysers: {}, sources: {}, buffers: {}, dry: {}, fx: {}, wet: {}, duration: 0, offset: 0, origin: 0, loop: false, previewTimer: 0};
  return ctx;
}

function ensureGraph(ctx) {
  if (state.nodes.masterGain) return;
  const masterGain = ctx.createGain();
  const masterAnalyser = ctx.createAnalyser();
  masterAnalyser.fftSize = 2048;
  masterGain.connect(masterAnalyser).connect(ctx.destination);
  state.nodes.masterGain = masterGain;
  state.nodes.masterAnalyser = masterAnalyser;
  for (const name of STEMS) {
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    gain.connect(panner).connect(analyser).connect(masterGain);
    state.nodes.gains[name] = gain;
    state.nodes.pans[name] = panner;
    state.nodes.analysers[name] = analyser;
  }
}

function currentPosition() {
  if (!state.nodes) return 0;
  if (!state.playing) return state.nodes.offset || 0;
  return engine().positionAt(state.nodes.origin, true, state.nodes.offset, state.nodes.duration, state.nodes.loop, state.nodes.ctx.currentTime);
}

function applyGains() {
  if (!state.nodes?.masterGain) return;
  const solo = STEMS.some((name) => state.channels[name].solo);
  const now = state.nodes.ctx.currentTime;
  const position = currentPosition();
  for (const name of STEMS) {
    const ch = state.channels[name];
    const silent = ch.mute || (solo && !ch.solo);
    const lanes = state.automation[name] || {};
    const volume = engine().valueAt(lanes.volume, position, ch.volume);
    const pan = engine().valueAt(lanes.pan, position, ch.pan);
    state.nodes.gains[name].gain.setTargetAtTime(silent ? 0 : volume, now, 0.01);
    state.nodes.pans[name].pan.setTargetAtTime(pan, now, 0.01);
  }
  state.nodes.masterGain.gain.setTargetAtTime(state.master, now, 0.01);
}

function stopSources() {
  if (!state.nodes) return;
  for (const name of STEMS) {
    try { state.nodes.sources[name]?.stop(); } catch { /* already stopped */ }
    state.nodes.sources[name] = null;
  }
  try { state.nodes.mixSource?.stop(); } catch { /* already stopped */ }
  state.nodes.mixSource = null;
}

function startSources(offset) {
  const nodes = state.nodes;
  if (!nodes?.buffers || !STEMS.every((name) => nodes.buffers[name])) return;
  stopSources();
  const masterFx = Boolean(state.masterChannel.effect && nodes.mixBuffer);
  nodes.duration = masterFx ? nodes.mixBuffer.duration : Math.max(...STEMS.map(name => nodes.buffers[name].duration));
  if ($("slab-seek")) $("slab-seek").max = String(nodes.duration);
  const plan = engine().schedulePlan(nodes.ctx.currentTime + 0.04, offset, nodes.duration, $("slab-loop")?.checked ?? nodes.loop);
  nodes.loop = plan.loop;
  nodes.offset = plan.offset;
  nodes.origin = plan.when;
  if (masterFx) {
    const source = nodes.ctx.createBufferSource();
    source.buffer = nodes.mixBuffer;
    source.loop = plan.loop;
    source.loopStart = 0;
    source.loopEnd = Math.min(plan.loopEnd, nodes.mixBuffer.duration);
    // The rendered master already includes the master fader and master effect.
    source.connect(nodes.masterAnalyser);
    source.start(plan.when, Math.min(plan.offset, Math.max(0, nodes.mixBuffer.duration - 0.001)));
    nodes.mixSource = source;
  } else {
    for (const name of STEMS) {
      const source = nodes.ctx.createBufferSource();
      source.buffer = plan.loop ? padBuffer(nodes.ctx, nodes.buffers[name], Math.round(nodes.duration * nodes.ctx.sampleRate)) : nodes.buffers[name];
      source.loop = plan.loop;
      source.loopStart = plan.loopStart;
      source.loopEnd = plan.loopEnd;
      source.connect(nodes.gains[name]);
      if (plan.offset < source.buffer.duration) source.start(plan.when, plan.offset);
      nodes.sources[name] = source;
    }
  }
  state.playing = true;
  if ($("slab-play")) $("slab-play").textContent = "Pause";
  applyGains();
  if (!meterFrame) meterLoop();
}

async function playLoaded() {
  if (!state.nodes?.buffers || !STEMS.every((name) => state.nodes.buffers[name])) {
    $("slab-song-status").textContent = "Load a song with stems first.";
    return;
  }
  await state.nodes.ctx.resume();
  if (state.masterChannel.effect) await renderMasterPreview();
  startSources(state.nodes.offset || 0);
}

function pausePlayback() {
  if (!state.nodes) return;
  state.nodes.offset = currentPosition();
  stopSources();
  state.playing = false;
  if ($("slab-play")) $("slab-play").textContent = "Play";
  paintTime();
}

function stopPlayback(reset) {
  if (!state.nodes) return;
  stopSources();
  state.playing = false;
  if (reset) state.nodes.offset = 0;
  if ($("slab-play")) $("slab-play").textContent = "Play";
  paintTime();
}

let meterFrame = 0;
function meterLoop() {
  meterFrame = 0;
  if (!state.nodes) return;
  const data = new Float32Array(state.nodes.masterAnalyser?.fftSize || 256);
  for (const name of STEMS) {
    const analyser = state.nodes.analysers[name];
    if (!analyser) continue;
    const stem = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(stem);
    const reading = engine().measure(stem);
    const bar = document.querySelector(`[data-meter="${name}"]`);
    if (bar) bar.style.height = `${Math.round(Math.min(1, reading.peak) * 100)}%`;
  }
  if (state.nodes.masterAnalyser) {
    state.nodes.masterAnalyser.getFloatTimeDomainData(data);
    const reading = engine().measure(data);
    state.clipHeld = engine().holdClip(state.clipHeld, reading.peak);
    const bar = document.querySelector('[data-meter="master"]');
    if (bar) bar.style.height = `${Math.round(Math.min(1, reading.peak) * 100)}%`;
    paintMaster(reading);
  }
  if (state.playing) applyGains();
  paintTime();
  if (state.playing && !state.nodes.loop && currentPosition() >= (state.nodes.duration || 0) - 0.02) {
    stopPlayback(true);
    return;
  }
  if (state.playing) meterFrame = requestAnimationFrame(meterLoop);
}

function paintMaster(reading) {
  const lamp = document.querySelector("[data-clip='master']");
  if (lamp) lamp.classList.toggle("hot", state.clipHeld);
  const box = $("slab-master-readout");
  if (!box) return;
  const peak = reading ? reading.peak.toFixed(3) : "—";
  const rms = reading ? reading.rms.toFixed(3) : "—";
  const lufs = reading ? reading.lufs.toFixed(1) : "—";
  box.textContent = `Peak ${peak} · RMS ${rms} · LUFS ${lufs} · ${state.clipHeld ? "Clip held" : "Clip clear"}`;
}

function paintTime() {
  const time = $("slab-time");
  const seek = $("slab-seek");
  const position = currentPosition();
  if (time) time.textContent = `${position.toFixed(2)}s`;
  if (seek && state.nodes?.duration && document.activeElement !== seek) seek.value = String(position);
}

function paintTempo() {
  const box = $("slab-tempo");
  if (!box) return;
  const bpm = songBpm();
  box.textContent = `${bpm} BPM · 1/8 = ${engine().chopSlice(bpm, 0.5).toFixed(3)}s`;
}

const previewTimers = new Map();
const previewVersions = new Map();
function nextPreview(name) { const ticket = (previewVersions.get(name) || 0) + 1; previewVersions.set(name, ticket); return ticket; }
function queuePreview(name) {
  clearTimeout(previewTimers.get(name));
  nextPreview(name);
  if (name !== "master" && state.masterChannel.effect) nextPreview("master");
  const generation = songLoadId;
  previewTimers.set(name, setTimeout(async () => {
    previewTimers.delete(name);
    if (generation !== songLoadId) return;
    if (name !== "master") await renderStemPreview(name);
    if (generation === songLoadId && (name === "master" || state.masterChannel.effect)) await renderMasterPreview();
  }, 160));
}

function queueMasterPreview() {
  if (state.masterChannel.effect) queuePreview("master");
}

async function previewBuffer(name, humanizer) {
  const channel = state.channels[name];
  const lanes = state.automation[name] || {};
  const wav = await fetch("/api/slab/preview", {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify({
      song: state.song?.id || "",
      demo: state.demo,
      stem: name,
      effects: effectChain(channel, songBpm()),
      bpm: songBpm(),
      fx: lanes.fx || {},
      humanizer: humanizer || null,
      reference_stem: humanizer?.groove_stem || "",
    }),
  }).then((r) => {
    if (!r.ok) throw new Error("Preview failed");
    return r.arrayBuffer();
  }).catch(() => null);
  if (!wav) return null;
  return state.nodes.ctx.decodeAudioData(wav.slice(0));
}

function mixListen(dry, wet, amount) {
  const ctx = state.nodes.ctx;
  const frames = Math.max(dry.length, wet.length);
  const out = ctx.createBuffer(2, frames, ctx.sampleRate);
  const mix = Math.max(0, Math.min(1, amount));
  for (let channel = 0; channel < 2; channel += 1) {
    const a = dry.getChannelData(Math.min(channel, dry.numberOfChannels - 1));
    const b = wet.getChannelData(Math.min(channel, wet.numberOfChannels - 1));
    const dest = out.getChannelData(channel);
    for (let i = 0; i < frames; i += 1) dest[i] = (a[i] || 0) * (1 - mix) + (b[i] || 0) * mix;
  }
  return out;
}

function applyHumanListen(name) {
  if (!state.nodes?.dry?.[name] || !STEMS.includes(name)) return;
  const channel = state.channels[name];
  const human = channel.humanizer || blankHumanizer(name);
  const dry = state.nodes.fx?.[name] || state.nodes.dry[name];
  const wet = state.nodes.wet?.[name];
  if (!human.enabled || human.bypass || human.ab === "A" || !wet) {
    state.nodes.buffers[name] = dry;
  } else {
    state.nodes.buffers[name] = mixListen(dry, wet, human.wet);
  }
  const position = currentPosition();
  if (state.playing && !state.masterChannel.effect) startSources(position);
  else if (!state.playing) { state.nodes.duration = Math.max(...STEMS.map(stem => state.nodes.buffers[stem]?.duration || 0)); if ($("slab-seek")) $("slab-seek").max = String(state.nodes.duration); }
}

async function renderStemPreview(name) {
  if (!state.nodes?.dry?.[name] || !STEMS.includes(name)) return;
  const channel = state.channels[name];
  const human = channel.humanizer || blankHumanizer(name);
  const status = $("slab-song-status") || $("slab-humanizer-status");
  const humanOn = Boolean(human.enabled && !human.bypass);
  const ticket = nextPreview(name), generation = songLoadId;
  const valid = () => ticket === previewVersions.get(name) && generation === songLoadId;
  if (!channel.effect && !humanOn) {
    state.nodes.fx[name] = state.nodes.dry[name];
    state.nodes.wet[name] = null;
    state.nodes.buffers[name] = state.nodes.dry[name];
    applyHumanListen(name);
    return;
  }
  if (status) status.textContent = humanOn ? `Humanizing ${name}…` : `Previewing ${name} ${channel.effect}…`;
  const fx = channel.effect ? await previewBuffer(name, null) : state.nodes.dry[name];
  if (!valid()) return;
  if (!fx) {
    if (status) status.textContent = "Effect preview failed";
    return;
  }
  state.nodes.fx[name] = fx;
  if (humanOn) {
    const wetSettings = {...human, enabled: true, wet: 1, bypass: false};
    const wet = await previewBuffer(name, wetSettings);
    if (!valid()) return;
    if (!wet) {
      if (status) status.textContent = "Humanizer preview failed";
      return;
    }
    state.nodes.wet[name] = wet;
  } else {
    state.nodes.wet[name] = null;
  }
  applyHumanListen(name);
  if (status) status.textContent = `${state.song?.title || "Song"} · ${name}${humanOn ? " humanized" : ` ${channel.effect}`}`;
}

async function renderMasterPreview() {
  const ticket = nextPreview("master"), generation = songLoadId;
  if (!state.masterChannel.effect || !state.nodes) {
    if (state.nodes) { const position = currentPosition(); state.nodes.mixBuffer = null; if (state.playing) startSources(position); }
    return;
  }
  const status = $("slab-song-status");
  if (status) status.textContent = "Previewing master effect…";
  const wav = await fetch("/api/slab/preview-mix", {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify(mixerPayload()),
  }).then((r) => {
    if (!r.ok) throw new Error("Master preview failed");
    return r.arrayBuffer();
  }).catch(() => null);
  if (!wav) {
    if (status) status.textContent = "Master preview failed";
    return;
  }
  const buffer = await state.nodes.ctx.decodeAudioData(wav.slice(0));
  if (ticket !== previewVersions.get("master") || generation !== songLoadId || !state.masterChannel.effect) return;
  state.nodes.mixBuffer = buffer;
  if (status) status.textContent = `${state.song?.title || "Song"} · master ${state.masterChannel.effect}`;
  if (state.playing) startSources(currentPosition());
}

async function separateCurrent() {
  const id = state.song?.id || $("slab-song")?.value;
  if (!id) return;
  const status = $("slab-song-status");
  status.textContent = "Separating with HTDemucs 6s…";
  const started = await fetch(`/api/sessions/${id}/stems`, {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify({model: "htdemucs-6s"}),
  }).then((r) => r.json()).catch((err) => ({error: String(err)}));
  if (started.error) {
    status.textContent = started.error;
    return;
  }
  for (let i = 0; i < 180; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const stems = await fetch(`/api/sessions/${id}/stems`).then((r) => r.json()).catch(() => ({}));
    if (stems.status === "complete") {
      await refreshSongs();
      $("slab-song").value = id;
      await loadSelectedSong();
      return;
    }
    if (stems.status === "failed") {
      status.textContent = stems.error || "Separation failed";
      return;
    }
    status.textContent = `Separating… ${stems.progress?.done || 0}/${stems.progress?.total || "?"}`;
  }
  status.textContent = "Separation is still running. Load the song again when it finishes.";
}

async function importAndSeparate(file) {
  if (!file) return;
  const status = $("slab-song-status");
  status.textContent = "Importing song…";
  const uploaded = await fetch("/api/library/upload", {
    method: "POST",
    headers: {"X-Filename": encodeURIComponent(file.name)},
    body: file,
  }).then((r) => r.json()).catch((err) => ({error: String(err)}));
  if (!uploaded.id) {
    status.textContent = uploaded.error || "Import failed";
    return;
  }
  state.song = {id: uploaded.id, title: uploaded.song?.title || file.name};
  await refreshSongs();
  if ($("slab-song")) $("slab-song").value = uploaded.id;
  await separateCurrent();
}

async function exportLoaded() {
  const status = $("slab-export-status");
  if (!state.nodes?.buffers || !STEMS.every(name => state.nodes.buffers[name])) {
    status.textContent = "Load stems before export";
    return;
  }
  status.textContent = "Writing dry and processed Logic WAVs…";
  const reply = await fetch("/api/slab/export", {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify(mixerPayload()),
  }).then((r) => r.json()).catch((err) => ({error: String(err)}));
  if (!reply.destination) {
    status.textContent = reply.error || "Export failed";
    return;
  }
  const clip = reply.manifest?.clipped ? " · master clipped" : "";
  status.textContent = `Wrote ${reply.destination}${clip}`;
}

window.SlabDesk = {
  STEMS,
  state,
  $,
  songBpm,
  blankHumanizer,
  queuePreview,
  applyHumanListen,
  renderStemPreview,
  mixerPayload,
  escapeHtml,
  closePanel,
  placePanel,
};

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
