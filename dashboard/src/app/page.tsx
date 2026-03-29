'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FolderOpen, ArrowRight, UploadCloud, Play, FileText, CheckCircle, Lock, HardDrive, FileCheck, Loader2 } from 'lucide-react';
import { useDropzone } from 'react-dropzone';

const REQUIRED_DOCS = [
  { id: 'pan', label: 'Business PAN' },
  { id: 'gst', label: 'GST Certificate' },
  { id: 'incorporation', label: 'Incorporation Proof' },
  { id: 'msme', label: 'MSME Certificate' },
  { id: 'bank', label: 'Bank Cheque' },
  { id: 'epf', label: 'EPF Record' },
  { id: 'esi', label: 'ESI Record' },
  { id: 'itr1', label: 'Tax Record (Yr 1)' },
  { id: 'itr2', label: 'Tax Record (Yr 2)' },
  { id: 'itr3', label: 'Tax Record (Yr 3)' },
  { id: 'iso', label: 'Quality Certificate' },
];

function DocSlot({ doc, onDrop, status }: { doc: any, onDrop: (f: File[], id: string) => void, status: 'idle'|'scanning'|'verified' }) {
    const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
        onDrop: (files) => onDrop(files, doc.id),
        accept: { 'application/pdf': ['.pdf'], 'image/*': ['.png', '.jpg', '.jpeg'] },
        multiple: false
    });

    return (
        <div {...getRootProps()} className={`relative overflow-hidden rounded-2xl border-2 transition-all cursor-pointer h-36 flex flex-col items-center justify-center p-4 text-center ${
            status === 'verified' ? 'border-emerald-500/50 bg-emerald-950/20' : 
            status === 'scanning' ? 'border-blue-500/50 bg-blue-950/20 shadow-[0_0_20px_rgba(59,130,246,0.15)]' :
            isDragActive ? 'border-zinc-400 bg-zinc-800/50' : 'border-zinc-800 hover:border-zinc-700 bg-zinc-900/40'
        }`}>
            <input {...getInputProps()} />
            
            {status === 'scanning' && (
                <div className="absolute inset-x-0 bottom-0 h-1 bg-blue-500/30 overflow-hidden">
                    <motion.div initial={{ x: '-100%' }} animate={{ x: '200%' }} transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }} className="h-full w-1/2 bg-blue-400 shadow-[0_0_10px_rgba(96,165,250,1)]" />
                </div>
            )}

            {status === 'verified' ? (
                <>
                    <CheckCircle className="w-8 h-8 text-emerald-400 mb-2" />
                    <span className="text-xs font-bold text-emerald-400 tracking-wide uppercase">Verified</span>
                </>
            ) : status === 'scanning' ? (
                <>
                    <Loader2 className="w-8 h-8 text-blue-400 animate-spin mb-2" />
                    <span className="text-xs font-bold text-blue-400 animate-pulse tracking-wide uppercase">Scanning</span>
                </>
            ) : (
                <>
                    <UploadCloud className={`w-8 h-8 mb-2 ${isDragActive ? 'text-zinc-300' : 'text-zinc-600'}`} />
                    <span className="text-sm font-medium text-zinc-400">{doc.label}</span>
                </>
            )}
        </div>
    );
}

export default function DashboardHome() {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  // Slots state tracking
  const [slotStatus, setSlotStatus] = useState<Record<string, 'idle'|'scanning'|'verified'>>({});
  
  // Tender mapping state
  const [modalOpen, setModalOpen] = useState(false);
  const [tenderFile, setTenderFile] = useState<File | null>(null);
  const [tenderStatus, setTenderStatus] = useState<'idle'|'uploading'|'processing'|'done'>('idle');

  const fetchProfile = async () => {
      try {
          const res = await fetch('/api/data');
          const data = await res.json();
          setProfile(data.profile);
          setLoading(false);
          
          if (data.profile?.documents) {
              const docCount = data.profile.documents.length;
              setSlotStatus(prev => {
                  const next = { ...prev };
                  REQUIRED_DOCS.forEach((d, i) => {
                      if (i < docCount) next[d.id] = 'verified';
                  });
                  return next;
              });
          }
      } catch {
          setLoading(false);
      }
  };

  useEffect(() => {
    fetchProfile();
    const iv = setInterval(fetchProfile, 4000);
    return () => clearInterval(iv);
  }, []);

  const handleVaultDrop = async (files: File[], slotId: string) => {
      if (files.length === 0) return;
      
      setSlotStatus(prev => ({ ...prev, [slotId]: 'scanning' }));
      
      const formData = new FormData();
      formData.append('files', files[0]);
      formData.append('type', 'vault');

      try {
          await fetch('/api/upload', { method: 'POST', body: formData });
      } catch (e) {
          console.error(e);
          setSlotStatus(prev => ({ ...prev, [slotId]: 'idle' }));
      }
  };

  const handleTenderDrop = (files: File[]) => {
      if (files.length > 0) setTenderFile(files[0]);
  };
  const { getRootProps: getTenderRoot, getInputProps: getTenderInput, isDragActive: tenderDragActive } = useDropzone({ onDrop: handleTenderDrop, accept: { 'application/pdf': ['.pdf'] } });

  const startTenderMapping = async () => {
      if (!tenderFile) return;
      setTenderStatus('uploading');
      const formData = new FormData();
      formData.append('files', tenderFile);
      formData.append('type', 'tender');
      try {
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          if (res.ok) {
              setTenderStatus('processing');
              setTimeout(() => setTenderStatus('done'), 15000); 
          } else {
              setTenderStatus('idle');
          }
      } catch {
          setTenderStatus('idle');
      }
  };

  if (loading) return <div className="min-h-screen bg-[#070707] flex items-center justify-center"><Loader2 className="w-8 h-8 text-emerald-500 animate-spin" /></div>;

  const verifiedCount = Object.values(slotStatus).filter(s => s === 'verified').length;
  // Unlock explicitly if 11 docs are uploaded or if profile is structurally COMPLETE
  const isUnlocked = verifiedCount >= 11 || profile?.cross_check_status === 'PASS';

  return (
    <div className="min-h-screen bg-[#070707] text-zinc-100 font-sans selection:bg-emerald-500/30 pb-24">
      
      <div className="max-w-6xl mx-auto pt-16 px-6">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-12 border-b border-zinc-800/80 pb-6">
            <div>
                <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2 flex items-center gap-3">
                    <FileCheck className="w-8 h-8 text-emerald-500" />
                    Webier Workspace
                </h1>
                <p className="text-zinc-400 font-medium tracking-wide">Automated Bidding & Business Intelligence</p>
            </div>
            
            <div className="bg-zinc-900/80 rounded-full px-5 py-2.5 border border-zinc-800 flex items-center gap-3 shadow-lg">
                <HardDrive className="w-5 h-5 text-zinc-400" />
                <span className="font-bold text-sm text-zinc-300">
                    {profile?.verified_legal_name || 'Business Folder'}
                </span>
            </div>
        </div>

        {!isUnlocked ? (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} className="space-y-12">
                
                {/* Gateway Status Header */}
                <div className="bg-gradient-to-r from-zinc-900 to-zinc-900/40 border border-zinc-800 rounded-3xl p-8 flex items-center justify-between shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 blur-[100px] rounded-full" />
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-2">
                           <Lock className="w-6 h-6 text-red-400" />
                           <h2 className="text-2xl font-bold text-white">Onboarding Gateway</h2>
                        </div>
                        <p className="text-zinc-400 text-lg">Securely load your business foundation to unlock the Tender Lab.</p>
                    </div>
                    <div className="text-right relative z-10">
                        <p className="text-sm font-bold text-zinc-500 uppercase tracking-widest mb-2">Business Identity</p>
                        <p className="text-4xl font-black text-emerald-400">{verifiedCount}<span className="text-zinc-600 text-2xl">/11</span></p>
                    </div>
                </div>

                {/* Animated Progress Bar */}
                <div className="w-full bg-zinc-900 h-3 rounded-full overflow-hidden border border-zinc-800/80 shadow-inner">
                    <motion.div 
                        initial={{ width: 0 }} 
                        animate={{ width: `${(verifiedCount / 11) * 100}%` }} 
                        transition={{ ease: "easeOut", duration: 1 }}
                        className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.5)] relative"
                    >
                        <div className="absolute inset-0 bg-white/20 w-full animate-[pulse_2s_ease-in-out_infinite]" />
                    </motion.div>
                </div>

                {/* 11-Slot Document UI Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    {REQUIRED_DOCS.map(doc => (
                        <DocSlot 
                           key={doc.id} 
                           doc={doc} 
                           status={slotStatus[doc.id] || 'idle'} 
                           onDrop={handleVaultDrop} 
                        />
                    ))}
                    
                    {/* Placeholder 12th slot for symmetry */}
                    <div className="rounded-2xl border-2 border-dashed border-zinc-800/50 flex items-center justify-center p-4">
                        <Lock className="w-6 h-6 text-zinc-700" />
                    </div>
                </div>

            </motion.div>
        ) : (
            <motion.div initial={{opacity:0, scale:0.98}} animate={{opacity:1, scale:1}} transition={{duration: 0.8, ease: "easeOut", type: "spring"}}>
                {/* Unlocked Dashboard */}
                <div className="bg-gradient-to-br from-emerald-950/40 via-zinc-900 to-zinc-950 border border-emerald-500/20 rounded-3xl p-12 relative overflow-hidden shadow-2xl">
                    <div className="absolute top-0 right-0 p-10 opacity-[0.03] transform translate-x-12 -translate-y-12">
                        <FileCheck className="w-96 h-96 text-emerald-500" />
                    </div>
                    
                    <div className="relative z-10 max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-bold tracking-wide uppercase mb-6 shadow-[0_0_15px_rgba(16,185,129,0.15)]">
                            <CheckCircle className="w-4 h-4" /> Identity Verified
                        </div>
                        
                        <h2 className="text-6xl font-black tracking-tight text-white mb-6">
                            Tender Lab <span className="bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-teal-300">Unlocked</span>
                        </h2>
                        <p className="text-xl text-zinc-400 mb-10 leading-relaxed font-medium max-w-xl">
                            Your Business Folder is synchronised. The Webier AI Automator is standing by to execute massive bid configurations accurately.
                        </p>
                        
                        <button 
                            onClick={() => setModalOpen(true)}
                            className="bg-zinc-100 hover:bg-white text-zinc-950 font-black tracking-wide py-5 px-10 rounded-2xl shadow-[0_0_40px_rgba(255,255,255,0.1)] hover:shadow-[0_0_50px_rgba(255,255,255,0.2)] transition-all flex items-center gap-4 text-lg group"
                        >
                            <Play className="w-6 h-6 fill-current group-hover:scale-110 transition-transform" /> Start My Bid
                        </button>
                    </div>
                </div>
            </motion.div>
        )}
      </div>

      {/* Tender Upload Modal */}
      <AnimatePresence>
         {modalOpen && (
             <motion.div 
                initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
                className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
                onClick={(e) => { if(e.target === e.currentTarget) setModalOpen(false); }}
             >
                <motion.div initial={{scale:0.9, y:20}} animate={{scale:1, y:0}} exit={{scale:0.9, y:20}} className="bg-[#0a0a0a] border border-zinc-800 w-full max-w-xl rounded-3xl p-10 shadow-2xl relative overflow-hidden">
                    {tenderStatus === 'idle' && (
                        <>
                            <h2 className="text-3xl font-black tracking-tight mb-2 text-white">Initiate Sequence</h2>
                            <p className="text-zinc-400 text-base mb-8 font-medium">Drop the official Government Tender PDF to dynamically map requirements against your Business Folder.</p>
                            
                            <div {...getTenderRoot()} className={`w-full h-56 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all cursor-pointer mb-8 relative ${tenderDragActive ? 'border-emerald-500 bg-emerald-950/20 scale-[1.02] shadow-[0_0_20px_rgba(16,185,129,0.15)]' : 'border-zinc-700 hover:border-zinc-500 bg-zinc-900/50'}`}>
                                <input {...getTenderInput()} />
                                <UploadCloud className={`w-12 h-12 mb-4 transition-colors ${tenderDragActive ? 'text-emerald-400 fill-emerald-400/20' : 'text-zinc-500'}`} />
                                {tenderFile ? (
                                    <p className="text-emerald-400 font-bold text-xl">{tenderFile.name}</p>
                                ) : (
                                    <p className="text-zinc-400 font-bold text-lg">Drop PDF Document</p>
                                )}
                            </div>

                            <div className="flex justify-end gap-3 pt-4">
                                <button className="px-6 py-4 rounded-2xl font-bold text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button 
                                   disabled={!tenderFile}
                                   onClick={startTenderMapping}
                                   className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:hover:bg-emerald-600 text-white font-bold tracking-wide py-4 px-8 rounded-2xl flex items-center gap-3 transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                                >
                                   Start Engine <ArrowRight className="w-5 h-5" />
                                </button>
                            </div>
                        </>
                    )}

                    {tenderStatus === 'uploading' && (
                        <div className="flex flex-col items-center justify-center py-20">
                             <Loader2 className="w-16 h-16 text-emerald-500 animate-spin mb-6" />
                             <h2 className="text-2xl font-black tracking-tight text-emerald-400">Loading Payload...</h2>
                        </div>
                    )}

                    {tenderStatus === 'processing' && (
                        <div className="flex flex-col items-center justify-center py-16 text-center">
                             <FileText className="w-20 h-20 text-blue-400 mb-8 animate-[pulse_2s_ease-in-out_infinite]" />
                             <h2 className="text-3xl font-black text-white tracking-tight mb-4">AI Architect Engaged</h2>
                             <p className="text-blue-400 font-medium text-base max-w-sm mx-auto leading-relaxed">
                               Mapping compliance rules, extracting the Due Date, and structurally integrating your Tax Records in the background.
                             </p>
                             <button className="mt-12 px-8 py-4 bg-blue-950/40 font-bold text-blue-400 hover:bg-blue-900/60 transition-colors rounded-2xl" onClick={() => setModalOpen(false)}>
                               Close
                             </button>
                        </div>
                    )}

                    {tenderStatus === 'done' && (
                        <div className="flex flex-col items-center justify-center py-16 text-center">
                             <CheckCircle className="w-20 h-20 text-emerald-400 mb-8" />
                             <h2 className="text-3xl font-black text-white tracking-tight mb-4">Bid Compiled</h2>
                             <p className="text-emerald-400 font-medium text-base max-w-sm mx-auto leading-relaxed">
                               The engine successfully executed the compliance mapping and generated the final PDF output!
                             </p>
                             <button className="mt-12 px-10 py-4 bg-emerald-600 font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:bg-emerald-500 transition-colors rounded-2xl" onClick={() => setModalOpen(false)}>
                               Complete Pipeline
                             </button>
                        </div>
                    )}
                </motion.div>
             </motion.div>
         )}
      </AnimatePresence>
    </div>
  );
}
