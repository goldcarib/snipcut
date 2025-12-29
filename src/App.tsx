import { useState, useEffect } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { 
  Plus, Trash2, Video, CheckCircle2, 
  Pencil, Minus, X, Palette, Droplets
} from "lucide-react";

const appWindow = getCurrentWindow();

const ASPECT_RATIOS = {
  "ORIG": "",
  "9:16": "crop=ih*(9/16):ih,scale=-2:1080:flags=lanczos", 
  "1:1": "crop=ih:ih,scale=1080:1080:flags=lanczos",
  "16:9": "crop=iw:iw*(9/16),scale=1920:-2:flags=lanczos"
};

const EFFECTS = {
  "NONE": "",
  "GRAY": "hue=s=0",
  "BLUR": "gblur=sigma=10"
};

function App() {
  // --- State ---
  const [videoPath, setVideoPath] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"INDIVIDUAL" | "BULK">("INDIVIDUAL");
  const [slices, setSlices] = useState([{ id: '1', name: "", start: "00:00:00", end: "00:00:10" }]);
  const [isExporting, setIsExporting] = useState(false);
  const [previewMap, setPreviewMap] = useState<Record<string, string>>({});
  const [sliceConfig, setSliceConfig] = useState<Record<string, {ratio: string, effect: string}>>({});
  const [showSuccess, setShowSuccess] = useState(false);
  //const [lastFolder, setLastFolder] = useState<string | null>(null);

  // --- Helpers ---
  const getDuration = (start: string, end: string) => {
    try {
      const toSec = (t: string) => t.split(':').reduce((acc, v) => acc * 60 + +v, 0);
      const diff = toSec(end) - toSec(start);
      return diff > 0 ? `${diff}s` : "0s";
    } catch { return "0s"; }
  };

	const updatePreview = async (sliceId: string, timestamp: string) => {
	  if (!videoPath) return;
	  try {
		// Pass sliceId so Rust creates a unique file for THIS slice
		const b64 = await invoke("get_preview_frame", { 
		  inputPath: videoPath, 
		  timestamp, 
		  sliceId 
		}) as string;

		// Use functional update (prev => ...) to ensure we don't drop other previews
		setPreviewMap(prev => ({ ...prev, [sliceId]: b64 }));
	  } catch (e) { 
		console.error("Preview failed for slice", sliceId, e); 
	  }
	};

  const pickVideo = async () => {
    const selected = await open({ multiple: false, filters: [{ name: "Video", extensions: ["mp4", "mov", "avi"] }] });
    if (typeof selected === "string") setVideoPath(selected);
  };

  const handleExport = async () => {
    if (!videoPath) return;
    setIsExporting(true);
    try {
      const toExport = activeTab === "INDIVIDUAL" ? [slices[0]] : slices;
      for (const [idx, slice] of toExport.entries()) {
        const config = sliceConfig[slice.id] || { ratio: "ORIG", effect: "NONE" };
        const filter = [ASPECT_RATIOS[config.ratio as keyof typeof ASPECT_RATIOS], EFFECTS[config.effect as keyof typeof EFFECTS]].filter(Boolean).join(",");
        
        const out = await save({ defaultPath: slice.name || `clip_${idx + 1}.mp4` });
        if (out) {
          //setLastFolder(out.substring(0, out.lastIndexOf(/[\\/]/)));
          await invoke("export_slice", { inputPath: videoPath, start: slice.start, end: slice.end, outputPath: out, vfFilter: filter });
        }
      }
      setShowSuccess(true);
		setTimeout(() => {
		    setShowSuccess(false);
		}, 5000);
		
    } finally { setIsExporting(false); }
  };
  const nudgeTime = (sliceId: string, field: 'start' | 'end', delta: number) => {
  setSlices(prev => prev.map(s => {
    if (s.id !== sliceId) return s;

    // 1. Convert current field to seconds and apply delta
    const toSec = (t: string) => t.split(':').reduce((acc, v) => acc * 60 + +v, 0);
    const fromSec = (sec: number) => {
      const h = Math.floor(sec / 3600).toString().padStart(2, '0');
      const m = Math.floor((sec % 3600) / 60).toString().padStart(2, '0');
      const ss = (sec % 60).toString().padStart(2, '0');
      return `${h}:${m}:${ss}`;
    };

    let newTotalSeconds = toSec(s[field]) + delta;
    if (newTotalSeconds < 0) newTotalSeconds = 0;
    const newTime = fromSec(newTotalSeconds);

    // 2. Create the updated slice object
    let updatedSlice = { ...s, [field]: newTime };

    // 3. SAFETY CHECK: If nudging start makes it >= end, bump end forward
    const currentStart = toSec(updatedSlice.start);
    const currentEnd = toSec(updatedSlice.end);

    if (currentStart >= currentEnd) {
      updatedSlice.end = fromSec(currentStart + 1); // Maintain minimum 1s duration
    }

    // 4. Update preview only if the start point moved
    if (field === 'start') updatePreview(sliceId, updatedSlice.start);

    return updatedSlice;
	  }));
	};
	
	/*const validateAndSyncTime = (sliceId: string, updatedSlices: typeof slices) => {
	  return updatedSlices.map(s => {
		if (s.id !== sliceId) return s;

		const toSec = (t: string) => t.split(':').reduce((acc, v) => acc * 60 + +v, 0);
		const fromSec = (totalSeconds: number) => {
		  const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
		  const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
		  const ss = (totalSeconds % 60).toString().padStart(2, '0');
		  return `${h}:${m}:${ss}`;
		};

		const startSec = toSec(s.start);
		const endSec = toSec(s.end);

		// If start is moved past end, push end forward by 1 second
		if (startSec >= endSec) {
		  return { ...s, end: fromSec(startSec + 1) };
		}
		return s;
	  });
	};*/
	
	useEffect(() => {
	if (!videoPath) return;

	  // Set a timer to run after 500ms of no typing
	  const timer = setTimeout(() => {
		slices.forEach(slice => {
		  // Only update if the time looks like a valid HH:MM:SS format
		  if (/^\d{2}:\d{2}:\d{2}$/.test(slice.start)) {
			updatePreview(slice.id, slice.start);
		  }
		});
	  }, 500); // 500ms debounce delay

	  return () => clearTimeout(timer); // Cleanup timer if user types again
	}, [slices.map(s => s.start).join(','), videoPath]);

  return (
    <div className="fixed inset-0 flex items-center justify-center p-6 bg-transparent select-none">
      <main className="w-full max-w-sm glass-container border border-white/50 rounded-[2.5rem] shadow-2xl flex flex-col h-full overflow-hidden bg-white/80 backdrop-blur-xl">
        
        {/* Header */}
        <header data-tauri-drag-region className="flex justify-between items-center px-8 pt-8 pb-4 cursor-default">
          <h1 data-tauri-drag-region className="text-[10px] font-black tracking-[0.3em] uppercase opacity-40">SnipCut</h1>
          <div className="flex gap-1 ml-auto items-center">
            <button data-tauri-drag-region="false" onClick={() => appWindow.minimize()} className="p-1 hover:bg-black/5 rounded"><Minus size={18}/></button>
            <button data-tauri-drag-region="false" onClick={() => appWindow.close()} className="p-1 hover:bg-red-500 hover:text-white rounded"><X size={18}/></button>
          </div>
        </header>

        {/* Tabs */}
        <div className="px-8 flex justify-between items-center mb-4">
          <div className="flex bg-black/5 p-1 rounded-xl text-xs font-black">
            <button onClick={() => setActiveTab("INDIVIDUAL")} className={`px-5 py-2 rounded-lg transition-all ${activeTab === "INDIVIDUAL" ? "bg-white shadow-sm" : "opacity-30"}`}>INDIVIDUAL</button>
            <button onClick={() => setActiveTab("BULK")} className={`px-5 py-2 rounded-lg transition-all ${activeTab === "BULK" ? "bg-white shadow-sm" : "opacity-30"}`}>BULK</button>
          </div>
          {activeTab === "BULK" && (
            <button onClick={() => setSlices([...slices, { id: crypto.randomUUID(), name: "", start: "00:00:00", end: "00:00:10" }])} className="flex items-center gap-1 text-xs font-black opacity-60 hover:opacity-100 uppercase">
              <Plus size={16} /> New
            </button>
          )}
        </div>

        {/* Video Source Card */}
        <div className="px-6 mb-4">
          <button onClick={pickVideo} className={`w-full rounded-[2rem] p-6 flex justify-between items-center transition-all shadow-lg ${videoPath ? 'bg-emerald-500 text-white' : 'bg-white/60 border border-white/80 text-slate-400'}`}>
            <div className="text-left overflow-hidden">
              <p className="font-black text-[10px] uppercase tracking-widest opacity-70">Source Material</p>
              <p className="font-bold text-base truncate pr-4">{videoPath ? videoPath.split(/[\\/]/).pop() : "Select video..."}</p>
            </div>
            {videoPath ? <CheckCircle2 size={28} /> : <Video size={28} />}
          </button>
        </div>

        {/* Slices List */}
        <div className="flex-1 overflow-y-auto px-6 space-y-4 pb-4 scrollbar-hide">
          {(activeTab === "INDIVIDUAL" ? [slices[0]] : slices).map((slice, idx) => (
            <div key={slice.id} className="bg-white/40 border border-white/60 rounded-[2rem] p-5 shadow-sm relative group">
              
              {/* Preview */}
              <div className="mb-4 relative h-24 w-full bg-black/10 rounded-2xl overflow-hidden border border-white/20">
                {previewMap[slice.id] ? <img src={previewMap[slice.id]} className="w-full h-full object-cover" /> : <div className="flex items-center justify-center h-full text-[10px] font-black opacity-20 uppercase">No Preview</div>}
                <button onClick={() => updatePreview(slice.id, slice.start)} className="absolute bottom-2 right-2 p-2 bg-white/80 backdrop-blur-sm rounded-full shadow-lg"><Video size={14}/></button>
              </div>

              {/* Name & Delete */}
              <div className="flex justify-between items-center mb-3">
                <div className="flex items-center gap-2 bg-black/5 px-4 py-1.5 rounded-full">
                  <Pencil size={12} className="opacity-30" />
                  <input placeholder={`Clip 0${idx+1}`} className="bg-transparent text-xs font-black uppercase outline-none w-28" value={slice.name} onChange={(e) => setSlices(slices.map(s => s.id === slice.id ? {...s, name: e.target.value} : s))}/>
                </div>
                {activeTab === "BULK" && slices.length > 1 && <button onClick={() => setSlices(slices.filter(s => s.id !== slice.id))} className="text-red-400"><Trash2 size={18}/></button>}
              </div>

              {/* Time Inputs */}
              <div className="grid grid-cols-2 gap-4 mb-4">
			  {(['start', 'end'] as const).map((f) => (
				<div key={f} className="space-y-1">
				  <div className="flex justify-between px-2 text-[9px] font-black opacity-30 uppercase">
					<span>{f}</span>
					{f === 'end' && <span className="text-emerald-600 opacity-100">{getDuration(slice.start, slice.end)}</span>}
				  </div>
				  <div className="relative group/nudge">
					<input 
  className="..." 
  value={slice[f]} 
  onChange={e => {
    const val = e.target.value;
    const toSec = (t: string) => t.split(':').reduce((acc, v) => acc * 60 + +v, 0);
    const fromSec = (sec: number) => {
      const h = Math.floor(sec / 3600).toString().padStart(2, '0');
      const m = Math.floor((sec % 3600) / 60).toString().padStart(2, '0');
      const ss = (sec % 60).toString().padStart(2, '0');
      return `${h}:${m}:${ss}`;
    };

    setSlices(prev => prev.map(s => {
      if (s.id !== slice.id) return s;
      
      let updated = { ...s, [f]: val };

      // If typing a valid format, check if we need to bump the end time
      if (/^\d{2}:\d{2}:\d{2}$/.test(val)) {
        const startSec = toSec(updated.start);
        const endSec = toSec(updated.end);
        if (startSec >= endSec) {
          updated.end = fromSec(startSec + 1);
        }
      }
      return updated;
    }));
  }}
/>
					{/* Nudge Buttons */}
					<div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col items-center opacity-0 group-hover/nudge:opacity-100 transition-opacity bg-white/50 rounded-lg backdrop-blur-sm px-1">
					  <button onClick={() => nudgeTime(slice.id, f, 1)} className="hover:text-emerald-500 transition-colors"><Plus size={12}/></button>
					  <button onClick={() => nudgeTime(slice.id, f, -1)} className="hover:text-red-500 transition-colors"><Minus size={12}/></button>
					</div>
				  </div>
				</div>
			  ))}
			</div>

              {/* Action Bar */}
              <div className="pt-4 border-t border-black/5 flex justify-between items-center">
                <div className="flex gap-1.5">
                  {Object.keys(ASPECT_RATIOS).map(r => (
                    <button key={r} onClick={() => setSliceConfig({...sliceConfig, [slice.id]: { ...(sliceConfig[slice.id] || {effect: 'NONE'}), ratio: r }})} className={`text-[9px] font-black px-2 py-1 rounded-md ${sliceConfig[slice.id]?.ratio === r ? 'bg-slate-900 text-white' : 'bg-black/5 opacity-40'}`}>{r}</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <div className="flex gap-4 px-3 border-l border-black/10">
					  {/* Grayscale Toggle */}
					  <button 
						title="Toggle Grayscale"
						onClick={() => setSliceConfig({
						  ...sliceConfig, 
						  [slice.id]: { 
							...(sliceConfig[slice.id] || {ratio: 'ORIG'}), 
							effect: sliceConfig[slice.id]?.effect === 'GRAY' ? 'NONE' : 'GRAY' 
						  }
						})} 
						className={`transition-all hover:scale-110 ${
						  sliceConfig[slice.id]?.effect === 'GRAY' 
							? 'text-slate-900 opacity-100' 
							: 'text-slate-400 opacity-30'
						}`}
					  >
						<Palette size={18} />
					  </button>

					  {/* Blur Toggle */}
					  <button 
						title="Toggle Motion Blur"
						onClick={() => setSliceConfig({
						  ...sliceConfig, 
						  [slice.id]: { 
							...(sliceConfig[slice.id] || {ratio: 'ORIG'}), 
							effect: sliceConfig[slice.id]?.effect === 'BLUR' ? 'NONE' : 'BLUR' 
						  }
						})} 
						className={`transition-all hover:scale-110 ${
						  sliceConfig[slice.id]?.effect === 'BLUR' 
							? 'text-blue-500 opacity-100' 
							: 'text-slate-400 opacity-30'
						}`}
					  >
						<Droplets size={18} />
					  </button>
					</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <footer className="p-6 pt-2 space-y-2">
		{showSuccess && (
		
		  <div className={`transition-all duration-700 ease-in-out flex justify-center ${showSuccess ? 'opacity-100 transform -translate-y-2' : 'opacity-0 transform translate-y-0 pointer-events-none'}`}>
			  <div className="bg-emerald-500/10 border border-emerald-500/20 px-4 py-1.5 rounded-full flex items-center gap-2">
				<div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
				<span className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">
				  Saved to folder
				</span>

			  </div>
			</div>
		)}
          <button disabled={!videoPath || isExporting} onClick={handleExport} className="w-full py-5 bg-slate-900 text-white rounded-[2rem] font-black text-xs tracking-[0.2em] uppercase shadow-xl active:scale-95 disabled:opacity-20 transition-all">
            {isExporting ? "Slicing..." : "Process Video"}
          </button>
        </footer>
      </main>
    </div>
  );
}

export default App;