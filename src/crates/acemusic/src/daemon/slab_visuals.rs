//! Opt-in Runway generation. The API secret stays in the service environment.
use super::{App, api::Reply, new_id, valid_id, visuals};
use anyhow::{Context, Result, bail, ensure};
use serde_json::{Value, json};
use std::{fs, path::PathBuf, time::Duration};

const API: &str = "https://api.dev.runwayml.com/v1";
const MODEL: &str = "gen4.5";
fn key() -> Result<String> {
    std::env::var("RUNWAYML_API_SECRET").ok().filter(|s| !s.trim().is_empty())
        .context("Set RUNWAYML_API_SECRET in the local service environment and restart SLAB")
}
fn agent(seconds: u64) -> ureq::Agent {
    ureq::Agent::config_builder().http_status_as_error(false)
        .max_redirects(0).timeout_global(Some(Duration::from_secs(seconds))).build().into()
}
fn request(method: &str, path: &str, body: Option<&Value>) -> Result<Value> {
    let token = format!("Bearer {}", key()?);
    let agent = agent(45);
    let url = format!("{API}{path}");
    let mut res = if method == "POST" {
        agent.post(url.as_str()).header("Authorization", token.as_str()).header("X-Runway-Version", "2024-11-06")
            .header("Content-Type", "application/json").send_json(body.context("Missing request")?)
    } else {
        agent.get(url.as_str()).header("Authorization", token.as_str()).header("X-Runway-Version", "2024-11-06").call()
    }.map_err(|_| anyhow::anyhow!("Runway connection failed; check your account before retrying"))?;
    let status = res.status().as_u16();
    ensure!((200..300).contains(&status), "Runway returned HTTP {status}; check your developer account, credits and model access");
    let bytes = res.body_mut().with_config().limit(1 << 20).read_to_vec()?;
    Ok(serde_json::from_slice(&bytes)?)
}
fn task_id(id: &str) -> Result<String> {
    Ok(uuid::Uuid::parse_str(id).context("Invalid Runway task ID")?.hyphenated().to_string())
}
fn folder(app: &App) -> PathBuf { app.root.join(".slab-visuals") }
fn known(app: &App, id: &str) -> Result<String> {
    let id = task_id(id)?;
    ensure!(folder(app).join(format!("{id}.json")).is_file(), "Unknown local Runway task");
    Ok(id)
}
fn clip(app: &App, id: &str) -> PathBuf { folder(app).join(format!("{id}.mp4")) }
fn clip_url(id: &str) -> String { format!("/api/slab/visuals/clip/{id}") }
fn generation(data: &Value) -> Result<Value> {
    let prompt = data["prompt"].as_str().unwrap_or("").trim();
    ensure!(!prompt.is_empty() && prompt.chars().count() <= 1000, "Write a scene prompt (1–1000 characters)");
    let duration = data["duration"].as_u64().unwrap_or(0);
    ensure!(matches!(duration, 5 | 10), "Select a 5 or 10 second clip");
    let ratio = data["ratio"].as_str().unwrap_or("");
    ensure!(matches!(ratio, "1280:720" | "720:1280"), "Select landscape or portrait");
    ensure!(data["confirm_charge"] == true, "Confirm the paid generation first");
    Ok(json!({"model": MODEL, "promptText": prompt, "duration": duration, "ratio": ratio}))
}
fn output_url(raw: &str) -> Result<url::Url> {
    let parsed = url::Url::parse(raw).context("Invalid Runway output URL")?;
    let host = parsed.host_str().unwrap_or("");
    ensure!(parsed.scheme() == "https" && parsed.username().is_empty() && parsed.password().is_none() && parsed.port().is_none()
        && (host.ends_with(".cloudfront.net") || host.ends_with(".runwayml.com")), "Unexpected Runway output host");
    Ok(parsed)
}
fn save_video(app: &App, id: &str, reply: &Value) -> Result<()> {
    let dest = clip(app, id);
    if dest.is_file() { return Ok(()); }
    let raw = reply["output"][0].as_str().context("Runway did not return a video")?;
    let url = output_url(raw)?;
    // No authorization header on the CDN request; no redirects or user-provided URL.
    let mut res = agent(120).get(url.as_str()).call().map_err(|_| anyhow::anyhow!("Could not download Runway clip"))?;
    ensure!(res.status().is_success(), "Runway clip download failed");
    let bytes = res.body_mut().with_config().limit(128 * 1024 * 1024).read_to_vec()?;
    ensure!(bytes.get(4..8) == Some(b"ftyp".as_slice()), "Runway output was not an MP4");
    let partial = dest.with_extension(format!("{}.partial", new_id()));
    fs::write(&partial, bytes)?;
    if let Err(error) = fs::rename(&partial, &dest) { let _ = fs::remove_file(&partial); return Err(error.into()); }
    Ok(())
}
pub(super) fn route(app: &App, method: &str, path: &str, data: &Value) -> Result<Reply> {
    match (method, path) {
        ("GET", "/api/slab/visuals/config") => Reply::json(json!({"configured": key().is_ok(), "model": MODEL})),
        ("POST", "/api/slab/visuals/generate") => {
            let spec = generation(data)?;
            fs::create_dir_all(folder(app))?;
            let reply = request("POST", "/text_to_video", Some(&spec))?;
            let id = task_id(reply["id"].as_str().context("Runway did not return a task ID")?)?;
            fs::write(folder(app).join(format!("{id}.json")), serde_json::to_vec(&json!({"id": id}))?)?;
            Reply::json(json!({"id": id, "status": "PENDING"}))
        }
        ("POST", "/api/slab/visuals/status") => {
            let id = known(app, data["id"].as_str().unwrap_or(""))?;
            if clip(app, &id).is_file() { return Reply::json(json!({"id": id,"status":"SUCCEEDED","clip":clip_url(&id)})); }
            let reply = request("GET", &format!("/tasks/{id}"), None)?;
            let status = reply["status"].as_str().unwrap_or("UNKNOWN");
            if status == "SUCCEEDED" {
                save_video(app, &id, &reply)?;
                return Reply::json(json!({"id":id,"status":status,"clip":clip_url(&id)}));
            }
            Reply::json(json!({"id":id,"status":status,"progress":reply["progress"]}))
        }
        ("GET", path) if path.starts_with("/api/slab/visuals/clip/") => {
            let id = known(app, path.trim_start_matches("/api/slab/visuals/clip/"))?;
            let file = clip(app, &id);
            ensure!(file.is_file(), "Scene is not ready");
            Ok(Reply::file(file, "video/mp4", false))
        }
        ("POST", "/api/slab/visuals/import") => {
            let id = known(app, data["id"].as_str().unwrap_or(""))?;
            let project = data["project"].as_str().unwrap_or("");
            ensure!(valid_id(project), "Invalid project");
            let directory = app.projects().join(project);
            super::projects::read(&directory)?;
            ensure!(clip(app,&id).is_file(), "Scene is not ready");
            let name = format!("{}.mp4",new_id());
            fs::create_dir_all(visuals::media_folder(&directory))?;
            let target = visuals::media_path(&directory,&name);
            if fs::hard_link(clip(app,&id),&target).is_err() { fs::copy(clip(app,&id),&target)?; }
            Reply::json(json!({"file":name}))
        }
        _ => bail!("Not found"),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn consent_and_bounds() {
        let mut data = json!({"prompt":"A golden sunset","duration":5,"ratio":"1280:720"});
        assert!(generation(&data).is_err()); data["confirm_charge"] = json!(true);
        assert_eq!(generation(&data).unwrap()["model"], MODEL);
        data["duration"] = json!(60); assert!(generation(&data).is_err());
    }
    #[test]
    fn refuses_untrusted_output() {
        assert!(output_url("http://dnznrvs05pmza.cloudfront.net/out.mp4").is_err());
        assert!(output_url("https://127.0.0.1/secret").is_err());
        assert!(output_url("https://dnznrvs05pmza.cloudfront.net/out.mp4").is_ok());
        assert!(task_id("../../secret").is_err());
    }
}
