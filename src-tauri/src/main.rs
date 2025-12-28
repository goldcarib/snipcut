// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    snipcut_lib::run()
}

#[tauri::command]
async fn export_slice(input: String, start: String, duration: String, output: String) -> Result<String, String> {
    use std::process::Command;

    let status = Command::new("ffmpeg")
        .args([
            "-ss", &start, 
            "-i", &input, 
            "-t", &duration, 
            "-c", "copy", 
            &output
        ])
        .status()
        .map_err(|e| e.to_string())?;

    if status.success() {
        Ok("Export Complete".into())
    } else {
        Err("FFmpeg failed".into())
    }
}

