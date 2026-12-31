//! SLAB Studio routes: defaults, library, real song stems, preview, and Logic export.
use super::{api::Reply, valid_id, App};
use anyhow::{Context, Result, bail};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::SystemTime,
};

const STEMS: [&str; 6] = ["vocals", "drums", "bass", "guitar", "piano", "other"];

fn home() -> PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

fn support_dir() -> PathBuf {
    home().join("Library/Application Support/SLAB Studio")
}

fn demo_dir() -> PathBuf {
    support_dir().join("demo-stems")
}

fn python() -> Command {
    let mut command = crate::service::python_command();
    command.args(["-m", "slab"]);
    command
}

fn run_slab(args: &[&str]) -> Result<Value> {
    let output = python()
        .args(args)
        .output()
        .context("Cannot start the SLAB helpers; set ACEMUSIC_PYTHON")?;
    if !output.status.success() {
        bail!(
            "SLAB helper failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        );
    }
    let text = String::from_utf8_lossy(&output.stdout);
    serde_json::from_str(text.trim()).context("SLAB helper did not return JSON")
}

fn read_json(path: &Path) -> Value {
    fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or(Value::Null)
}

fn song_meta(directory: &Path) -> (Option<f64>, String) {
    let mut bpm = None;
    let mut key = String::new();
    let Ok(text) = fs::read_to_string(directory.join("events.jsonl")) else {
        return (bpm, key);
    };
    for line in text.lines() {
        let Ok(event) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if event["event"] != "metadata" {
            continue;
        }
        if let Some(value) = event["metadata"]["bpm"].as_f64() {
            bpm = Some(value);
        }
        if let Some(value) = event["metadata"]["keyscale"].as_str() {
            key = value.to_string();
        }
    }
    (bpm, key)
}

fn stem_names(directory: &Path) -> Vec<String> {
    let record = read_json(&directory.join("stems.json"));
    let mut names = Vec::new();
    if let Some(stems) = record["stems"].as_array() {
        for stem in stems {
            if let Some(name) = stem["name"].as_str()
                && STEMS.contains(&name)
                && directory.join("stems").join(format!("{name}.opus")).is_file()
            {
                names.push(name.to_string());
            }
        }
    }
    names
}

fn midi_path(directory: &Path) -> Option<PathBuf> {
    let notes = directory.join("notes");
    if let Ok(entries) = fs::read_dir(&notes) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) == Some("mid") {
                return Some(path);
            }
        }
    }
    if let Ok(entries) = fs::read_dir(directory) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) == Some("mid") {
                return Some(path);
            }
        }
    }
    None
}

fn song_summary(app: &App, id: &str) -> Result<Value> {
    if !valid_id(id) {
        bail!("Not found");
    }
    let directory = app.root.join(id);
    if !directory.is_dir() {
        bail!("Not found");
    }
    let song = read_json(&directory.join("song.json"));
    let stems = read_json(&directory.join("stems.json"));
    let (bpm, key) = song_meta(&directory);
    let names = stem_names(&directory);
    Ok(json!({
        "id": id,
        "title": song["title"].as_str().unwrap_or(id),
        "bpm": bpm,
        "key": key,
        "stems_status": stems["status"].as_str().unwrap_or("none"),
        "stems": names,
        "ready": names.len() == STEMS.len(),
        "midi": midi_path(&directory).is_some(),
    }))
}

fn list_songs(app: &App) -> Result<Value> {
    let mut songs = Vec::new();
    if app.root.is_dir() {
        for entry in fs::read_dir(&app.root)? {
            let entry = entry?;
            let id = entry.file_name().to_string_lossy().into_owned();
            if valid_id(&id) && entry.path().is_dir() {
                songs.push(song_summary(app, &id)?);
            }
        }
    }
    songs.sort_by(|a, b| {
        a["title"]
            .as_str()
            .unwrap_or("")
            .cmp(b["title"].as_str().unwrap_or(""))
    });
    Ok(json!({"songs": songs}))
}

fn newer(source: &Path, dest: &Path) -> bool {
    let stamp = |path: &Path| {
        fs::metadata(path)
            .and_then(|meta| meta.modified())
            .unwrap_or(SystemTime::UNIX_EPOCH)
    };
    !dest.is_file() || stamp(source) > stamp(dest)
}

fn decode_to_wav(source: &Path, dest: &Path) -> Result<()> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }
    run_slab(&[
        "decode",
        source.to_str().context("stem path")?,
        dest.to_str().context("wav path")?,
    ])?;
    Ok(())
}

fn song_stem_wav(app: &App, id: &str, name: &str) -> Result<PathBuf> {
    if !valid_id(id) || !STEMS.contains(&name) {
        bail!("Not found");
    }
    let directory = app.root.join(id);
    let opus = directory.join("stems").join(format!("{name}.opus"));
    if !opus.is_file() {
        bail!("No stem {name}. Separate the song first");
    }
    let wav = directory.join("slab-wav").join(format!("{name}.wav"));
    if newer(&opus, &wav) {
        decode_to_wav(&opus, &wav)?;
    }
    Ok(wav)
}

fn demo_stem_wav(name: &str) -> Result<PathBuf> {
    if !STEMS.contains(&name) {
        bail!("Not found");
    }
    let dir = ensure_demo()?;
    let file = dir.join(format!("{name}.wav"));
    if !file.is_file() {
        bail!("Not found");
    }
    Ok(file)
}

fn source_wav(app: &App, data: &Value, stem: &str) -> Result<PathBuf> {
    if data["demo"] == true {
        return demo_stem_wav(stem);
    }
    let id = data["song"].as_str().unwrap_or("");
    song_stem_wav(app, id, stem)
}

fn mixer_channels(data: &Value) -> Value {
    let mut channels = serde_json::Map::new();
    let source = data.get("channels").cloned().unwrap_or(json!({}));
    for name in STEMS {
        let ch = source.get(name).cloned().unwrap_or(json!({}));
        let effect = ch.get("effect").and_then(Value::as_str).unwrap_or("");
        let effects = if let Some(list) = ch.get("effects").cloned() {
            list
        } else if effect.is_empty() {
            json!([])
        } else {
            json!([{"effect": effect, "params": ch.get("params").cloned().unwrap_or(json!({}))}])
        };
        channels.insert(
            name.into(),
            json!({
                "volume": ch.get("volume").and_then(Value::as_f64).unwrap_or(0.85),
                "pan": ch.get("pan").and_then(Value::as_f64).unwrap_or(0.0),
                "mute": ch.get("mute").and_then(Value::as_bool).unwrap_or(false),
                "solo": ch.get("solo").and_then(Value::as_bool).unwrap_or(false),
                "effects": effects,
                "humanizer": ch.get("humanizer").cloned().unwrap_or(Value::Null),
            }),
        );
    }
    Value::Object(channels)
}

fn master_effects(data: &Value) -> Value {
    if let Some(list) = data.get("master_effects") {
        return list.clone();
    }
    let effect = data["master_effect"].as_str().unwrap_or("");
    if effect.is_empty() {
        json!([])
    } else {
        json!([{"effect": effect, "params": data.get("master_params").cloned().unwrap_or(json!({}))}])
    }
}

fn ensure_demo() -> Result<PathBuf> {
    let dir = demo_dir();
    if STEMS.iter().all(|name| dir.join(format!("{name}.wav")).is_file()) {
        return Ok(dir);
    }
    fs::create_dir_all(&dir)?;
    run_slab(&["demo-stems", dir.to_str().context("demo path")?, "--seconds", "4"])?;
    Ok(dir)
}

fn write_spec(path: &Path, spec: &Value) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, serde_json::to_vec_pretty(spec)?)?;
    Ok(())
}

fn humanizer_midi(app: &App, data: &Value) -> Result<Reply> {
    let stem = data["stem"].as_str().unwrap_or("");
    let input = source_wav(app, data, stem)?;
    let midi = std::env::temp_dir().join(format!("slab-humanizer-{}.mid", uuid::Uuid::new_v4()));
    let mut spec = json!({
        "input": input,
        "bpm": data.get("bpm").cloned().unwrap_or(json!(72)),
        "humanizer": data.get("humanizer").cloned().unwrap_or(json!({})),
        "notes": data.get("notes").cloned().unwrap_or(Value::Null),
    });
    if spec["notes"].is_null() {
        spec.as_object_mut().map(|map| map.remove("notes"));
    }
    if let Some(reference) = data["reference_stem"].as_str()
        && !reference.is_empty()
    {
        spec["reference"] = json!(source_wav(app, data, reference)?);
    }
    let spec_path = midi.with_extension("json");
    write_spec(&spec_path, &spec)?;
    let rendered = run_slab(&[
        "humanizer-midi",
        spec_path.to_str().context("midi spec")?,
        midi.to_str().context("midi path")?,
    ]);
    let _ = fs::remove_file(&spec_path);
    let result = rendered?;
    // The page needs the notes for the piano roll. The MIDI file stays beside them in the reply.
    let bytes = fs::read(&midi)?;
    let _ = fs::remove_file(&midi);
    Reply::json(json!({
        "engine": result["engine"],
        "mode": result["mode"],
        "bpm": result["bpm"],
        "notes": result["notes"],
        "midi_base64": BASE64_STANDARD.encode(bytes),
    }))
}

fn preview_stem(app: &App, data: &Value) -> Result<Reply> {
    let stem = data["stem"].as_str().unwrap_or("");
    let input = source_wav(app, data, stem)?;
    let output = std::env::temp_dir().join(format!("slab-preview-{}.wav", uuid::Uuid::new_v4()));
    let mut spec = json!({
        "input": input,
        "effects": data.get("effects").cloned().unwrap_or(json!([])),
        "bpm": data.get("bpm").cloned().unwrap_or(Value::Null),
        "fx": data.get("fx").cloned().unwrap_or(json!({})),
        "humanizer": data.get("humanizer").cloned().unwrap_or(Value::Null),
    });
    if let Some(reference) = data["reference_stem"].as_str()
        && !reference.is_empty()
    {
        spec["reference"] = json!(source_wav(app, data, reference)?);
    }
    let spec_path = output.with_extension("json");
    write_spec(&spec_path, &spec)?;
    let rendered = run_slab(&[
        "preview",
        spec_path.to_str().context("preview spec")?,
        output.to_str().context("preview wav")?,
    ]);
    let _ = fs::remove_file(&spec_path);
    rendered?;
    Ok(Reply::file(output, "audio/wav", true))
}

fn song_stem_map(app: &App, data: &Value) -> Result<Value> {
    let mut stems = serde_json::Map::new();
    if data["demo"] == true {
        let dir = ensure_demo()?;
        for name in STEMS {
            stems.insert(name.into(), json!(dir.join(format!("{name}.wav"))));
        }
        return Ok(Value::Object(stems));
    }
    let id = data["song"].as_str().unwrap_or("");
    for name in STEMS {
        stems.insert(name.into(), json!(song_stem_wav(app, id, name)?));
    }
    Ok(Value::Object(stems))
}

fn preview_mix(app: &App, data: &Value) -> Result<Reply> {
    let output = std::env::temp_dir().join(format!("slab-mix-{}.wav", uuid::Uuid::new_v4()));
    let spec = json!({
        "stems": song_stem_map(app, data)?,
        "channels": mixer_channels(data),
        "master": data["master"].as_f64().unwrap_or(0.9),
        "master_effects": master_effects(data),
        "automation": data.get("automation").cloned().unwrap_or(json!({})),
        "bpm": data.get("bpm").cloned().unwrap_or(Value::Null),
    });
    let spec_path = output.with_extension("json");
    write_spec(&spec_path, &spec)?;
    let rendered = run_slab(&[
        "preview-mix",
        spec_path.to_str().context("mix spec")?,
        output.to_str().context("mix wav")?,
    ]);
    let _ = fs::remove_file(&spec_path);
    rendered?;
    Ok(Reply::file(output, "audio/wav", true))
}

fn export_song(app: &App, data: &Value) -> Result<Reply> {
    let title = data["title"].as_str().unwrap_or("Song");
    let key = data["key"].as_str().unwrap_or("");
    let bpm = data["bpm"].as_f64();
    let destination = support_dir()
        .join("exports")
        .join(title.replace('/', "-"));
    fs::create_dir_all(&destination)?;
    let midi = if data["demo"] == true {
        None
    } else {
        let id = data["song"].as_str().unwrap_or("");
        if !valid_id(id) {
            bail!("Choose a song to export");
        }
        midi_path(&app.root.join(id))
    };
    let spec = json!({
        "stems": song_stem_map(app, data)?,
        "destination": destination,
        "title": title,
        "bpm": bpm,
        "key": key,
        "channels": mixer_channels(data),
        "master": data["master"].as_f64().unwrap_or(0.9),
        "master_effects": master_effects(data),
        "automation": data.get("automation").cloned().unwrap_or(json!({})),
        "include_master": data.get("include_master").and_then(Value::as_bool).unwrap_or(true),
        "include_dry": true,
        "midi": midi,
    });
    let spec_path = destination.join("slab-export-spec.json");
    write_spec(&spec_path, &spec)?;
    let manifest = run_slab(&["export", spec_path.to_str().context("spec path")?])?;
    Reply::json(json!({
        "destination": destination,
        "manifest": manifest,
    }))
}

pub(super) fn route(app: &App, method: &str, path: &str, data: &Value) -> Result<Reply> {
    if path.starts_with("/api/slab/visuals/") {
        return super::slab_visuals::route(app, method, path, data);
    }
    match (method, path) {
        ("GET", "/api/slab/defaults") => Reply::json(run_slab(&["defaults"])?),
        ("GET", "/api/slab/library") => Reply::json(run_slab(&["library-browse"])?),
        ("GET", "/api/slab/songs") => Reply::json(list_songs(app)?),
        ("GET", path) if path.starts_with("/api/slab/songs/") => {
            let rest = path.trim_start_matches("/api/slab/songs/");
            if let Some((id, stem)) = rest.split_once("/stems/") {
                let name = stem.trim_end_matches(".wav");
                let file = song_stem_wav(app, id, name)?;
                return Ok(Reply::file(file, "audio/wav", false));
            }
            Reply::json(song_summary(app, rest)?)
        }
        ("POST", "/api/slab/library/import") => {
            let filename = data["filename"].as_str().unwrap_or("song.wav");
            let suffix = Path::new(filename)
                .extension()
                .and_then(|ext| ext.to_str())
                .unwrap_or("wav");
            let bytes = BASE64_STANDARD
                .decode(data["data_base64"].as_str().unwrap_or(""))
                .context("The song data is not valid")?;
            if bytes.is_empty() {
                bail!("Choose an audio file to import");
            }
            let temp = std::env::temp_dir().join(format!("slab-import-{}.{suffix}", uuid::Uuid::new_v4()));
            fs::write(&temp, bytes)?;
            let title = data["title"].as_str().unwrap_or("");
            let key = data["key"].as_str().unwrap_or("");
            let genre = data["genre"].as_str().unwrap_or("");
            let rights = data["rights"].as_str().unwrap_or("owned");
            let mut args = vec![
                "library-import".to_string(),
                temp.to_string_lossy().into_owned(),
                "--title".into(),
                title.into(),
                "--key".into(),
                key.into(),
                "--genre".into(),
                genre.into(),
                "--rights".into(),
                rights.into(),
            ];
            if let Some(bpm) = data["bpm"].as_f64() {
                args.push("--bpm".into());
                args.push(bpm.to_string());
            }
            let refs: Vec<&str> = args.iter().map(String::as_str).collect();
            let record = run_slab(&refs);
            let _ = fs::remove_file(&temp);
            Reply::json(record?)
        }
        ("GET", "/api/slab/demo") => {
            let dir = ensure_demo()?;
            Reply::json(json!({
                "title": "Demo slab",
                "bpm": 72,
                "key": "Am",
                "stems": STEMS,
                "folder": dir,
            }))
        }
        ("GET", path) if path.starts_with("/api/slab/demo/") => {
            let name = path.trim_start_matches("/api/slab/demo/");
            let file = demo_stem_wav(name.trim_end_matches(".wav"))?;
            Ok(Reply::file(file, "audio/wav", false))
        }
        ("GET", "/api/slab/humanizer/presets") => Reply::json(run_slab(&["humanizer-presets"])?),
        ("POST", "/api/slab/humanizer/presets") => {
            let name = data["name"].as_str().unwrap_or("");
            let settings = data.get("settings").cloned().unwrap_or(json!({}));
            let path = std::env::temp_dir().join(format!("slab-humanizer-{}.json", uuid::Uuid::new_v4()));
            fs::write(&path, serde_json::to_vec(&settings)?)?;
            let saved = run_slab(&["humanizer-save", name, path.to_str().context("preset path")?]);
            let _ = fs::remove_file(&path);
            Reply::json(saved?)
        }
        ("POST", "/api/slab/humanizer/load") => {
            let name = data["name"].as_str().unwrap_or("");
            Reply::json(run_slab(&["humanizer-load", name])?)
        }
        ("POST", "/api/slab/humanizer/midi") => humanizer_midi(app, data),
        ("POST", "/api/slab/preview") => preview_stem(app, data),
        ("POST", "/api/slab/preview-mix") => preview_mix(app, data),
        ("POST", "/api/slab/export") => export_song(app, data),
        ("POST", "/api/slab/export-demo") => {
            let mut payload = data.clone();
            payload["demo"] = json!(true);
            if payload.get("title").is_none() {
                payload["title"] = json!("Demo slab");
            }
            if payload.get("key").is_none() {
                payload["key"] = json!("Am");
            }
            if payload.get("bpm").is_none() {
                payload["bpm"] = json!(72);
            }
            export_song(app, &payload)
        }
        _ => bail!("Not found"),
    }
}
