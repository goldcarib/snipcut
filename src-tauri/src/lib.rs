// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::CommandEvent;
use std::process::Command;
use base64::{Engine as _, engine::general_purpose};

#[tauri::command]
async fn export_slice(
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

    let mut args = vec![
		"-ss".to_string(), start,
		"-t".to_string(), duration,
		"-i".to_string(), input_path,
		"-c:v".to_string(), "libx264".to_string(),
		"-preset".to_string(), "slow".to_string(), // Better compression logic
		"-crf".to_string(), "18".to_string(),      // Much higher quality (18-20 is sweet spot)
		"-pix_fmt".to_string(), "yuv420p".to_string(),
		"-c:a".to_string(), "copy".to_string(),    // Copy audio instead of re-encoding to keep it crisp
	];

    if !vf_filter.is_empty() {
        args.push("-vf".to_string());
        args.push(vf_filter);
    }

    args.push(output_path);

    let output = std::process::Command::new("ffmpeg")
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;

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
async fn get_preview_frame(input_path: String, timestamp: String) -> Result<String, String> {
    // FFmpeg command to grab 1 frame at a specific time and output to pipe
    let output = Command::new("ffmpeg")
        .args([
            "-ss", &timestamp,       // Seek to timestamp
            "-i", &input_path,       // Input file
            "-frames:v", "1",        // Take one frame
            "-q:v", "2",             // High quality
            "-f", "image2pipe",      // Output to pipe
            "-vcodec", "mjpeg",      // JPEG format
            "pipe:1"                 // Send to stdout
        ])
        .output()
        .map_err(|e| e.to_string())?;

    if output.status.success() {
        let b64 = general_purpose::STANDARD.encode(output.stdout);
        Ok(format!("data:image/jpeg;base64,{}", b64))
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}