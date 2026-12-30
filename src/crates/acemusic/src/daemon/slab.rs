//! SLAB Studio routes: defaults, private library, demo stems, and Logic export.
use super::api::Reply;
use anyhow::{Context, Result, bail};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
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

fn mixer_channels(data: &Value) -> Value {
    let mut channels = serde_json::Map::new();
    let source = data.get("channels").cloned().unwrap_or(json!({}));
    for name in STEMS {
        let ch = source.get(name).cloned().unwrap_or(json!({}));
        let effect = ch.get("effect").and_then(Value::as_str).unwrap_or("");
        let effects = if effect.is_empty() {
            json!([])
        } else {
            json!([{"effect": effect, "params": {}}])
        };
        channels.insert(
            name.into(),
            json!({
                "volume": ch.get("volume").and_then(Value::as_f64).unwrap_or(0.85),
                "pan": ch.get("pan").and_then(Value::as_f64).unwrap_or(0.0),
                "mute": ch.get("mute").and_then(Value::as_bool).unwrap_or(false),
                "solo": ch.get("solo").and_then(Value::as_bool).unwrap_or(false),
                "effects": ch.get("effects").cloned().unwrap_or(effects),
            }),
        );
    }
    Value::Object(channels)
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

pub(super) fn route(method: &str, path: &str, data: &Value) -> Result<Reply> {
    match (method, path) {
        ("GET", "/api/slab/defaults") => Reply::json(run_slab(&["defaults"])?),
        ("GET", "/api/slab/library") => Reply::json(run_slab(&["library-browse"])?),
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
            if !STEMS.contains(&name.trim_end_matches(".wav")) {
                bail!("Not found");
            }
            let dir = ensure_demo()?;
            let file = dir.join(if name.ends_with(".wav") {
                name.to_string()
            } else {
                format!("{name}.wav")
            });
            if !file.is_file() {
                bail!("Not found");
            }
            Ok(Reply::file(file, "audio/wav", false))
        }
        ("POST", "/api/slab/export-demo") => {
            let dir = ensure_demo()?;
            let title = data["title"].as_str().unwrap_or("Demo slab");
            let key = data["key"].as_str().unwrap_or("Am");
            let bpm = data["bpm"].as_f64().unwrap_or(72.0);
            let master = data["master"].as_f64().unwrap_or(0.9);
            let destination = support_dir().join("exports").join(title.replace('/', "-"));
            fs::create_dir_all(&destination)?;
            let mut stems = serde_json::Map::new();
            for name in STEMS {
                stems.insert(name.into(), json!(dir.join(format!("{name}.wav"))));
            }
            let spec = json!({
                "stems": stems,
                "destination": destination,
                "title": title,
                "bpm": bpm,
                "key": key,
                "channels": mixer_channels(data),
                "master": master,
            });
            let spec_path = destination.join("slab-export-spec.json");
            fs::write(&spec_path, serde_json::to_vec_pretty(&spec)?)?;
            let manifest = run_slab(&["export", spec_path.to_str().context("spec path")?])?;
            Reply::json(json!({
                "destination": destination,
                "manifest": manifest,
            }))
        }
        _ => bail!("Not found"),
    }
}
