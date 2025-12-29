// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::CommandEvent;
use std::process::Command;
use std::io::Write;
use std::fs;
use std::env;

//use base64::{Engine as _, engine::general_purpose};
use base64::{engine::general_purpose, Engine as _};
#[tauri::command]
async fn export_slice(
	app_handle: tauri::AppHandle, // Add this line
    input_path: String,
    start: String,
    end: String, // <--- Changed this from duration
    output_path: String,
    vf_filter: String,
) -> Result<(), String> {
    // 1. Helper to convert HH:MM:SS to seconds
    fn to_secs(s: &str) -> f64 {
        let parts: Vec<&str> = s.split(':').collect();
        if parts.len() != 3 { return 0.0; }
        let h: f64 = parts[0].parse().unwrap_or(0.0);
        let m: f64 = parts[1].parse().unwrap_or(0.0);
        let s: f64 = parts[2].parse().unwrap_or(0.0);
        (h * 3600.0) + (m * 60.0) + s
    }

    // 2. Calculate duration for FFmpeg
    let duration_secs = to_secs(&end) - to_secs(&start);
    let duration = duration_secs.to_string();
	let sidecar_command = app_handle.shell()
	.sidecar("ffmpeg")
    .map_err(|e| e.to_string())?;
	
   let mut args = vec![
    "-ss".to_string(), start,
    "-t".to_string(), duration,
    "-i".to_string(), input_path,
    "-c:v".to_string(), "libx264".to_string(),
    "-preset".to_string(), "slow".to_string(),
    "-crf".to_string(), "18".to_string(),
    // --- ADD THESE TWO LINES ---
    "-pix_fmt".to_string(), "yuv420p".to_string(), // Crucial for Windows Player
    "-profile:v".to_string(), "high".to_string(),  // Standard H.264 profile
    "-level".to_string(), "4.0".to_string(),       // Standard compatibility level
    // ---------------------------
    "-c:a".to_string(), "aac".to_string(),         // AAC is safer for Windows than 'copy'
    "-b:a".to_string(), "192k".to_string(),
];

    if !vf_filter.is_empty() {
        args.push("-vf".to_string());
        args.push(vf_filter);
    }

    args.push(output_path);

	let output = sidecar_command
    .args(args)
    .output()
    .await
    .map_err(|e| e.to_string())?;
	
    /*let output = std::process::Command::new("ffmpeg")
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;*/

    if output.status.success() { Ok(()) } else { let error_msg = String::from_utf8_lossy(&output.stderr);
    println!("FFmpeg Error: {}", error_msg); 
    Err(error_msg.to_string()) }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init()) // Essential for Sidecars
        .plugin(tauri_plugin_opener::init())
		.plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            export_slice, 
            get_preview_frame
         ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[tauri::command]
async fn get_preview_frame(
    app_handle: tauri::AppHandle,
    input_path: String,
    timestamp: String,
    slice_id: String, // Add this parameter
) -> Result<String, String> {
    // Create a unique filename for this specific slice
    let temp_filename = format!("snipcut_preview_{}.png", slice_id);
    let temp_path = std::env::temp_dir().join(temp_filename);
    let temp_str = temp_path.to_string_lossy().to_string();

    let sidecar_command = app_handle.shell()
        .sidecar("ffmpeg") 
        .map_err(|e| e.to_string())?;

    let output = sidecar_command
        .args([
            "-hide_banner",
            "-loglevel", "error",
            "-ss", &timestamp,
            "-i", &input_path,
            "-vframes", "1",
            "-vf", "scale=320:-1", // Smaller is faster for bulk
            "-y",
            &temp_str
        ])
        .output()
        .await
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }

    let image_bytes = std::fs::read(&temp_path).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&temp_path); // Cleanup

    let b64 = general_purpose::STANDARD.encode(&image_bytes);
    Ok(format!("data:image/png;base64,{}", b64))
}