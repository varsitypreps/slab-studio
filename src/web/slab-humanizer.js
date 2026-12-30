/* Humanizer panel: any stem, factory and user presets, A/B, dry/wet, MIDI roll. */
(function () {
  const CONTROLS = [
    {key: "timing_ms", label: "Timing ms", min: 0, max: 30, step: 0.5},
    {key: "drift_cents", label: "Pitch drift ¢", min: 0, max: 20, step: 0.5},
    {key: "vibrato_cents", label: "Vibrato ¢", min: 0, max: 30, step: 0.5},
    {key: "vibrato_hz", label: "Vibrato Hz", min: 0.5, max: 8, step: 0.1},
    {key: "dynamics", label: "Dynamics", min: 0, max: 1, step: 0.01},
    {key: "attack", label: "Attack", min: -0.4, max: 0.4, step: 0.01},
    {key: "sustain", label: "Sustain", min: -0.4, max: 0.4, step: 0.01},
    {key: "groove", label: "Groove", min: 0, max: 1, step: 0.01},
    {key: "wet", label: "Dry / wet", min: 0, max: 1, step: 0.01},
  ];

  const notesByStem = {};
  let catalog = {presets: {}, suggested: {}, user: {}};
  let selectedNote = 0;

  function desk() { return window.SlabDesk; }

  function stemName() {
    const state = desk().state;
    return desk().STEMS.includes(state.selected) ? state.selected : "vocals";
  }

  function humanizer() {
    const name = stemName();
    const channel = desk().state.channels[name];
    if (!channel.humanizer) channel.humanizer = desk().blankHumanizer(name);
    return channel.humanizer;
  }

  function applyPresetValues(preset) {
    const human = humanizer();
    for (const spec of CONTROLS) {
      if (preset[spec.key] != null) human[spec.key] = Number(preset[spec.key]);
    }
    if (preset.mode) human.mode = preset.mode;
    if (preset.id) human.preset = preset.id;
    human.custom = false;
  }

  function fillFromCatalog() {
    const human = humanizer();
    if (human.custom) return;
    if (human.user_preset && catalog.user?.[human.user_preset]) {
      applyPresetValues(catalog.user[human.user_preset]);
      human.user_preset = human.user_preset;
      return;
    }
    const preset = catalog.presets?.[human.preset];
    if (preset) applyPresetValues(preset);
  }

  async function loadCatalog() {
    catalog = await fetch("/api/slab/humanizer/presets").then((r) => r.json()).catch(() => catalog);
    catalog.presets ||= {};
    catalog.user ||= {};
    catalog.suggested ||= {};
  }

  function presetOptions(human) {
    const factory = Object.values(catalog.presets || {});
    const groups = {};
    for (const preset of factory) {
      groups[preset.group] ||= [];
      groups[preset.group].push(preset);
    }
    const factoryHtml = Object.keys(groups).map((group) => (
      `<optgroup label="${desk().escapeHtml(group)}">${groups[group].map((preset) => (
        `<option value="${preset.id}" ${human.preset === preset.id && !human.user_preset ? "selected" : ""}>${desk().escapeHtml(preset.name)}</option>`
      )).join("")}</optgroup>`
    )).join("");
    const userHtml = Object.keys(catalog.user || {}).map((name) => (
      `<option value="user:${desk().escapeHtml(name)}" ${human.user_preset === name ? "selected" : ""}>${desk().escapeHtml(name)}</option>`
    )).join("");
    return `${factoryHtml}${userHtml ? `<optgroup label="Saved">${userHtml}</optgroup>` : ""}`;
  }

  function draw(panel) {
    const name = stemName();
    const human = humanizer();
    const suggested = catalog.suggested?.[name] || desk().blankHumanizer(name).preset;
    const preset = catalog.presets?.[human.preset] || {};
    panel.innerHTML = `
      <button type="button" class="quiet" id="slab-close">Close</button>
      <h2 class="slab-neon">Humanizer</h2>
      <p class="slab-lead">One stem at a time. Timing stays inside the bar, pitch stays in the key, and the other stems are left alone. Suggested for <b>${desk().escapeHtml(name)}</b>: ${desk().escapeHtml(catalog.presets?.[suggested]?.name || suggested)}.</p>
      <div class="slab-humanizer">
        <div class="slab-humanizer-bar">
          <label>Stem <select id="slab-human-stem">${desk().STEMS.map((stem) => `<option value="${stem}" ${stem === name ? "selected" : ""}>${stem}</option>`).join("")}</select></label>
          <label class="slab-loop"><input type="checkbox" id="slab-human-on" ${human.enabled ? "checked" : ""}> On</label>
          <label>Preset <select id="slab-human-preset">${presetOptions(human)}</select></label>
          <button type="button" id="slab-human-suggest">Use suggested</button>
          <label>Groove from <select id="slab-human-groove"><option value="">None</option>${desk().STEMS.filter((stem) => stem !== name).map((stem) => `<option value="${stem}" ${human.groove_stem === stem ? "selected" : ""}>${stem}</option>`).join("")}</select></label>
          <label>Seed <input id="slab-human-seed" type="number" min="1" max="9999" value="${human.seed}"></label>
          <label>Mode <select id="slab-human-mode"><option value="mono" ${human.mode === "mono" ? "selected" : ""}>Mono</option><option value="poly" ${human.mode === "poly" ? "selected" : ""}>Poly</option></select></label>
        </div>
        <p class="figures" id="slab-human-note">${desk().escapeHtml(preset.note || "Each control stays independent of the preset.")}</p>
        <div class="slab-humanizer-controls">
          ${CONTROLS.map((spec) => `<label>${spec.label}
            <input type="range" data-human="${spec.key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${human[spec.key]}">
            <span data-human-value="${spec.key}">${human[spec.key]}</span></label>`).join("")}
        </div>
        <div class="slab-humanizer-bar">
          <label class="slab-loop"><input type="checkbox" id="slab-human-bypass" ${human.bypass ? "checked" : ""}> Bypass</label>
          <button type="button" id="slab-human-a" aria-pressed="${human.ab === "A"}">A dry</button>
          <button type="button" id="slab-human-b" aria-pressed="${human.ab !== "A"}">B humanized</button>
          <input id="slab-human-save-name" placeholder="Preset name">
          <button type="button" id="slab-human-save">Save preset</button>
          <button type="button" id="slab-human-load">Load preset</button>
          <span id="slab-humanizer-status" class="figures"></span>
        </div>
        <div class="slab-midi">
          <div class="slab-humanizer-bar">
            <button type="button" id="slab-midi-hear">Audio to MIDI</button>
            <button type="button" id="slab-midi-export">Export .mid</button>
            <label>Note start <input id="slab-midi-start" type="number" step="0.01"></label>
            <label>Duration <input id="slab-midi-dur" type="number" step="0.01" min="0.05"></label>
            <label>Velocity <input id="slab-midi-vel" type="number" min="1" max="127"></label>
            <label>Pitch <input id="slab-midi-pitch" type="number" min="0" max="127"></label>
          </div>
          <canvas id="slab-midi-roll" width="920" height="220" aria-label="MIDI piano roll"></canvas>
        </div>
      </div>`;
    desk().$("slab-close").onclick = desk().closePanel;
    desk().$("slab-human-stem").onchange = (event) => {
      desk().state.selected = event.target.value;
      fillFromCatalog();
      draw(panel);
    };
    desk().$("slab-human-on").onchange = (event) => {
      human.enabled = event.target.checked;
      desk().queuePreview(name);
    };
    desk().$("slab-human-preset").onchange = async (event) => {
      const value = event.target.value;
      if (value.startsWith("user:")) {
        const loaded = await fetch("/api/slab/humanizer/load", {
          method: "POST",
          headers: {"content-type": "application/json"},
          body: JSON.stringify({name: value.slice(5)}),
        }).then((r) => r.json());
        applyPresetValues(loaded);
        human.user_preset = value.slice(5);
      } else {
        applyPresetValues(catalog.presets[value] || {});
        human.preset = value;
        human.user_preset = "";
      }
      human.enabled = true;
      draw(panel);
      desk().queuePreview(name);
    };
    desk().$("slab-human-suggest").onclick = () => {
      const id = catalog.suggested?.[name] || desk().blankHumanizer(name).preset;
      applyPresetValues(catalog.presets[id] || {});
      human.preset = id;
      human.user_preset = "";
      human.enabled = true;
      draw(panel);
      desk().queuePreview(name);
    };
    desk().$("slab-human-groove").onchange = (event) => {
      human.groove_stem = event.target.value;
      desk().queuePreview(name);
    };
    desk().$("slab-human-seed").onchange = (event) => {
      human.seed = Math.max(1, Number(event.target.value) || 1);
      desk().queuePreview(name);
    };
    desk().$("slab-human-mode").onchange = (event) => { human.mode = event.target.value; };
    desk().$("slab-human-bypass").onchange = (event) => {
      human.bypass = event.target.checked;
      desk().applyHumanListen(name);
    };
    desk().$("slab-human-a").onclick = () => { human.ab = "A"; desk().applyHumanListen(name); draw(panel); };
    desk().$("slab-human-b").onclick = () => { human.ab = "B"; desk().applyHumanListen(name); draw(panel); };
    panel.querySelectorAll("[data-human]").forEach((input) => {
      input.oninput = (event) => {
        const key = event.target.dataset.human;
        human[key] = Number(event.target.value);
        const label = panel.querySelector(`[data-human-value="${key}"]`);
        if (label) label.textContent = String(human[key]);
        human.custom = true;
        if (key === "wet") desk().applyHumanListen(name);
        else desk().queuePreview(name);
      };
    });
    desk().$("slab-human-save").onclick = savePreset;
    desk().$("slab-human-load").onclick = async () => {
      const value = desk().$("slab-human-preset").value;
      const status = desk().$("slab-humanizer-status");
      if (!value.startsWith("user:")) {
        status.textContent = "Choose a saved preset to load";
        return;
      }
      desk().$("slab-human-preset").dispatchEvent(new Event("change"));
    };
    desk().$("slab-midi-hear").onclick = transcribe;
    desk().$("slab-midi-export").onclick = exportMidi;
    ["start", "dur", "vel", "pitch"].forEach((field) => {
      desk().$(`slab-midi-${field}`).onchange = editSelected;
    });
    const roll = desk().$("slab-midi-roll");
    roll.onclick = (event) => pickNote(event);
    paintRoll();
    paintNoteFields();
    desk().placePanel();
  }

  async function savePreset() {
    const name = desk().$("slab-human-save-name").value.trim();
    const status = desk().$("slab-humanizer-status");
    if (!name) {
      status.textContent = "Name the preset";
      return;
    }
    const saved = await fetch("/api/slab/humanizer/presets", {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({name, settings: humanizer()}),
    }).then((r) => r.json()).catch((err) => ({error: String(err)}));
    if (saved.error) {
      status.textContent = saved.error;
      return;
    }
    await loadCatalog();
    humanizer().user_preset = name;
    draw(desk().$("slab-panel"));
    const next = desk().$("slab-humanizer-status");
    if (next) next.textContent = `Saved ${name}`;
  }

  async function transcribe() {
    const name = stemName();
    const human = humanizer();
    const status = desk().$("slab-humanizer-status");
    status.textContent = "Reading notes…";
    const reply = await fetch("/api/slab/humanizer/midi", {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({
        song: desk().state.song?.id || "",
        demo: desk().state.demo,
        stem: name,
        bpm: desk().songBpm(),
        humanizer: human,
        reference_stem: human.groove_stem || "",
      }),
    }).then((r) => r.json()).catch((err) => ({error: String(err)}));
    if (!reply.notes) {
      status.textContent = reply.error || "Could not read notes";
      return;
    }
    notesByStem[name] = reply.notes;
    selectedNote = 0;
    status.textContent = `${reply.notes.length} notes · ${reply.engine} · ${reply.bpm} BPM`;
    paintRoll();
    paintNoteFields();
  }

  async function exportMidi() {
    const name = stemName();
    const notes = notesByStem[name] || [];
    const status = desk().$("slab-humanizer-status");
    if (!notes.length) {
      status.textContent = "Read notes before export";
      return;
    }
    const reply = await fetch("/api/slab/humanizer/midi", {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({
        song: desk().state.song?.id || "",
        demo: desk().state.demo,
        stem: name,
        bpm: desk().songBpm(),
        humanizer: humanizer(),
        notes,
      }),
    }).then((r) => r.json()).catch((err) => ({error: String(err)}));
    if (!reply.midi_base64) {
      status.textContent = reply.error || "MIDI export failed";
      return;
    }
    const bytes = Uint8Array.from(atob(reply.midi_base64), (ch) => ch.charCodeAt(0));
    const blob = new Blob([bytes], {type: "audio/midi"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${name}-${desk().songBpm()}bpm.mid`;
    link.click();
    URL.revokeObjectURL(link.href);
    status.textContent = `Wrote ${link.download}`;
  }

  function currentNotes() {
    return notesByStem[stemName()] || [];
  }

  function paintNoteFields() {
    const note = currentNotes()[selectedNote];
    if (!desk().$("slab-midi-start")) return;
    desk().$("slab-midi-start").value = note ? note.start : "";
    desk().$("slab-midi-dur").value = note ? note.duration : "";
    desk().$("slab-midi-vel").value = note ? note.velocity : "";
    desk().$("slab-midi-pitch").value = note ? note.pitch : "";
  }

  function editSelected() {
    const note = currentNotes()[selectedNote];
    if (!note) return;
    note.start = Math.max(0, Number(desk().$("slab-midi-start").value) || 0);
    note.duration = Math.max(0.05, Number(desk().$("slab-midi-dur").value) || 0.05);
    note.velocity = Math.max(1, Math.min(127, Number(desk().$("slab-midi-vel").value) || 1));
    note.pitch = Math.max(0, Math.min(127, Number(desk().$("slab-midi-pitch").value) || 0));
    paintRoll();
  }

  function pickNote(event) {
    const canvas = event.currentTarget;
    const box = canvas.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    const notes = currentNotes();
    const duration = desk().state.nodes?.duration || 1;
    let best = 0;
    let score = Infinity;
    notes.forEach((note, index) => {
      const nx = note.start / duration;
      const ny = 1 - (note.pitch / 127);
      const dist = Math.hypot(nx - x, ny - y);
      if (dist < score) {
        score = dist;
        best = index;
      }
    });
    selectedNote = best;
    paintRoll();
    paintNoteFields();
  }

  function paintRoll() {
    const canvas = desk().$("slab-midi-roll");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const notes = currentNotes();
    const duration = Math.max(0.1, desk().state.nodes?.duration || 1);
    ctx.fillStyle = "#0c0a10";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#3a3148";
    for (let i = 0; i <= 8; i += 1) {
      const x = (i / 8) * canvas.width;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    notes.forEach((note, index) => {
      const x = (note.start / duration) * canvas.width;
      const w = Math.max(4, (note.duration / duration) * canvas.width);
      const y = (1 - note.pitch / 127) * (canvas.height - 10);
      ctx.fillStyle = index === selectedNote ? "#e0b84a" : "#9b3dff";
      ctx.fillRect(x, y, w, 8);
    });
  }

  window.SlabHumanizer = {
    async draw(panel) {
      await loadCatalog();
      fillFromCatalog();
      draw(panel);
    },
    resetNotes() {
      for (const key of Object.keys(notesByStem)) delete notesByStem[key];
    },
  };
})();
