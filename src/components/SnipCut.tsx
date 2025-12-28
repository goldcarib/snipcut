import React, { useState } from 'react';
import { Plus, User, Check, Download } from 'lucide-react';

const TimeSlicer = () => {
  const [slices, setSlices] = useState([
    { id: 1, title: 'Morning Routine', start: '07:00', end: '08:30', color: 'bg-cyan-400/80', selected: false },
    { id: 2, title: 'Work Focus', start: '09:00', end: '12:00', color: 'bg-indigo-400/80', selected: true },
    { id: 3, title: 'Lunch Break', start: '12:30', end: '13:30', color: 'bg-amber-400/80', selected: false },
    { id: 4, title: 'Creative Flow', start: '14:30', end: '16:00', color: 'bg-orange-400/80', selected: true },
    { id: 5, title: 'Evening Workout', start: '17:00', end: '18:00', color: 'bg-emerald-500/80', selected: true },
  ]);

  const toggleSlice = (id) => {
    setSlices(slices.map(s => s.id === id ? { ...s, selected: !s.selected } : s));
  };

  const selectedCount = slices.filter(s => s.selected).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-100 via-purple-100 to-pink-100 flex items-center justify-center p-6 font-sans text-slate-800">
      {/* Main Glass Container */}
      <div className="w-full max-w-md bg-white/40 backdrop-blur-xl rounded-[2.5rem] shadow-2xl border border-white/50 overflow-hidden flex flex-col h-[700px]">
        
        {/* Header */}
        <div className="p-8 flex justify-between items-center">
          <button className="flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">
            <Plus size={18} /> New Slice
          </button>
          <h1 className="text-xl font-bold tracking-tight uppercase">Time Slicer</h1>
          <div className="w-10 h-10 bg-white/60 rounded-full flex items-center justify-center shadow-sm border border-white/20">
            <User size={20} className="text-slate-600" />
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="px-8 mb-6">
          <div className="bg-white/30 p-1 rounded-xl flex gap-1 border border-white/20">
            <button className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-white shadow-sm">INDIVIDUAL</button>
            <button className="flex-1 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700">BULK</button>
          </div>
        </div>

        {/* Scrollable List */}
        <div className="flex-1 overflow-y-auto px-8 space-y-4 pb-8 scrollbar-hide">
          {slices.map((slice) => (
            <div 
              key={slice.id}
              onClick={() => toggleSlice(slice.id)}
              className={`relative group cursor-pointer transition-all duration-300 transform active:scale-95 rounded-2xl p-4 flex justify-between items-center shadow-lg hover:shadow-xl ${slice.color} border border-white/30`}
            >
              <div>
                <h3 className="font-bold text-white text-lg">{slice.title}</h3>
                <p className="text-white/80 text-sm font-medium">{slice.start} - {slice.end}</p>
              </div>
              
              {/* iOS Style Toggle */}
              <div className={`w-12 h-6 rounded-full transition-colors relative ${slice.selected ? 'bg-white/40' : 'bg-black/10'}`}>
                <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform shadow-md ${slice.selected ? 'translate-x-6' : 'translate-x-0'}`} />
                <span className="absolute -bottom-5 right-0 text-[10px] font-bold text-white/70 uppercase">Export</span>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="p-8 bg-white/20 border-t border-white/30 backdrop-blur-md flex gap-4">
          <button className="flex-1 py-4 bg-white/60 hover:bg-white/80 transition-colors rounded-2xl font-bold text-sm shadow-sm border border-white/40">
            SELECT ALL
          </button>
          <button className="flex-[1.5] py-4 bg-slate-900 text-white hover:bg-black transition-all rounded-2xl font-bold text-sm shadow-lg flex items-center justify-center gap-2">
            <Download size={18} /> EXPORT SELECTED ({selectedCount})
          </button>
        </div>
      </div>
    </div>
  );
};

export default TimeSlicer;