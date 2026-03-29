'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FolderOpen, ArrowRight, UploadCloud, Play, FileText, CheckCircle, Lock, HardDrive, FileCheck, Loader2 } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import Link from 'next/link';

export default function DashboardHome() {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  
  const [tenderFile, setTenderFile] = useState<File | null>(null);
  const [tenderStatus, setTenderStatus] = useState<'idle'|'uploading'|'processing'|'done'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState('Initializing Service...');

  const fetchProfile = async () => {
    try {
      const res = await fetch('/api/data');
      const data = await res.json();
      setProfile(data.profile);
      setLoading(false);
    } catch {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    const iv = setInterval(fetchProfile, 5000);
    return () => clearInterval(iv);
  }, []);

  const handleTenderDrop = (files: File[]) => {
      if (files.length > 0) setTenderFile(files[0]);
  };
  
  const { getRootProps: getTenderRoot, getInputProps: getTenderInput, isDragActive: tenderDragActive } = useDropzone({ 
      onDrop: handleTenderDrop, 
      accept: { 'application/pdf': ['.pdf'] } 
  });

  const startTenderMapping = async () => {
      if (!tenderFile) return;
      setTenderStatus('uploading');
      setUploadProgress(0);
      setUploadMessage('Securely reading tender documents...');
      
      const formData = new FormData();
      formData.append('files', tenderFile);
      formData.append('type', 'tender');
      
      try {
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          if (res.ok) {
              setTenderStatus('processing');
              
              const pollStatus = setInterval(async () => {
                  try {
                      const sRes = await fetch('/api/status');
                      const sData = await sRes.json();
                      
                      if (sData.status === 'Success') {
                          setTenderStatus('done');
                          setUploadProgress(100);
                          clearInterval(pollStatus);
                      } else if (sData.status === 'Error') {
                          alert(`Pipeline Error: ${sData.message}`);
                          setTenderStatus('idle');
                          setUploadProgress(0);
                          clearInterval(pollStatus);
                      } else if (sData.status === 'Processing') {
                          if (sData.progress) setUploadProgress(sData.progress);
                          if (sData.message) setUploadMessage(sData.message);
                      }
                  } catch (e) {
                      console.warn('Status poll failed:', e);
                  }
              }, 2000);
          } else {
              setTenderStatus('idle');
          }
      } catch {
          setTenderStatus('idle');
      }
  };

  if (loading) return <div className="min-h-screen bg-[#070707] flex items-center justify-center"><Loader2 className="w-8 h-8 text-emerald-500 animate-spin" /></div>;

  const isVerified = profile?.cross_check_status === 'PASS';

  return (
    <div className="min-h-screen bg-[#070707] text-zinc-100 font-sans selection:bg-emerald-500/30 pb-24">
      <div className="max-w-6xl mx-auto pt-16 px-6">
        
        {/* Superior Gateway Header */}
        <div className="flex items-center justify-between mb-12 border-b border-zinc-800/80 pb-6">
            <div>
                <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2 flex items-center gap-3">
                    <FileCheck className="w-8 h-8 text-emerald-500" />
                    Webier Workspace
                </h1>
                <p className="text-zinc-400 font-medium tracking-wide">Automated Generative SaaS Bidding</p>
            </div>
            <div className="bg-zinc-900/80 rounded-full px-5 py-2.5 border border-zinc-800 flex items-center gap-3 shadow-lg">
                <HardDrive className="w-5 h-5 text-zinc-400" />
                <span className="font-bold text-sm text-zinc-300">
                    {profile?.verified_legal_name || 'Business Record Not Found'}
                </span>
            </div>
        </div>

        {!isVerified ? (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} className="space-y-12">
                <div className="bg-gradient-to-r from-zinc-900 to-zinc-900/40 border border-zinc-800 rounded-3xl p-12 flex flex-col md:flex-row items-center justify-between shadow-2xl relative overflow-hidden gap-8">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-red-500/5 blur-[100px] rounded-full" />
                    <div className="relative z-10 flex-1">
                        <div className="flex items-center gap-3 mb-4">
                           <Lock className="w-8 h-8 text-red-500" />
                           <h2 className="text-3xl font-black tracking-tight text-white">Tender Lab is Locked</h2>
                        </div>
                        <p className="text-zinc-400 text-lg leading-relaxed max-w-lg mb-8">
                            Unconditionally populate your Business Vault first to authenticate organic AI mapping operations safely.
                        </p>
                        <Link href="/onboarding" className="inline-flex bg-emerald-600 hover:bg-emerald-500 hover:scale-105 active:scale-95 text-white font-bold py-4 px-10 rounded-2xl shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all items-center gap-3">
                            Open Business Vault <ArrowRight className="w-5 h-5" />
                        </Link>
                    </div>
                </div>
            </motion.div>
        ) : (
            <motion.div initial={{opacity:0, scale:0.98}} animate={{opacity:1, scale:1}} transition={{duration: 0.8, ease: "easeOut", type: "spring"}}>
                <div className="bg-gradient-to-br from-emerald-950/40 via-zinc-900 to-zinc-950 border border-emerald-500/20 rounded-3xl p-12 relative overflow-hidden shadow-2xl">
                    <div className="absolute top-0 right-0 p-10 opacity-[0.03] transform translate-x-12 -translate-y-12">
                        <FileCheck className="w-96 h-96 text-emerald-500" />
                    </div>
                    
                    <div className="relative z-10 max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-bold tracking-wide uppercase mb-6 shadow-[0_0_15px_rgba(16,185,129,0.15)]">
                            <CheckCircle className="w-4 h-4" /> Authorized Endpoint
                        </div>
                        <h2 className="text-6xl font-black tracking-tight text-white mb-6">
                            Tender Lab <span className="bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-teal-300">Unlocked</span>
                        </h2>
                        <p className="text-xl text-zinc-400 mb-10 leading-relaxed font-medium max-w-xl">
                            The intelligent routing nodes are verified. The core is standing by to execute granular bidding mapping organically.
                        </p>
                        <button 
                            onClick={() => { setModalOpen(true); setTenderStatus('idle'); setTenderFile(null); }}
                            className="bg-zinc-100 hover:bg-white text-zinc-950 font-black tracking-wide py-5 px-10 rounded-2xl shadow-[0_0_40px_rgba(255,255,255,0.1)] hover:shadow-[0_0_50px_rgba(255,255,255,0.2)] transition-all flex items-center gap-4 text-lg group"
                        >
                            <Play className="w-6 h-6 fill-current group-hover:scale-110 transition-transform" /> Start New Bid
                        </button>
                    </div>
                </div>
            </motion.div>
        )}
      </div>

      {/* Tender Upload Sequence Modal */}
      <AnimatePresence>
         {modalOpen && (
             <motion.div 
                initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
                className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
                onClick={(e) => { if(e.target === e.currentTarget && tenderStatus !== 'processing' && tenderStatus !== 'uploading') setModalOpen(false); }}
             >
                <motion.div initial={{scale:0.9, y:20}} animate={{scale:1, y:0}} exit={{scale:0.9, y:20}} className="bg-zinc-950 border border-zinc-800 w-full max-w-xl rounded-3xl p-10 shadow-2xl relative overflow-hidden">
                    
                    {tenderStatus === 'idle' && (
                        <>
                            <div className="flex justify-between items-start mb-6">
                                <div>
                                    <h2 className="text-3xl font-black tracking-tight mb-2 text-white">Generate Sequence</h2>
                                    <p className="text-zinc-400 text-sm font-medium">Map official document variables natively.</p>
                                </div>
                                <Link href="/onboarding" className="flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors text-sm font-bold shadow-sm">
                                   <FolderOpen className="w-4 h-4" /> Manage Vault
                                </Link>
                            </div>
                            
                            <div {...getTenderRoot()} className={`w-full h-56 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all cursor-pointer mb-8 relative ${tenderDragActive ? 'border-emerald-500 bg-emerald-950/20 scale-[1.02] shadow-[0_0_20px_rgba(16,185,129,0.15)]' : 'border-zinc-700 hover:border-zinc-500 bg-zinc-900/50'}`}>
                                <input {...getTenderInput()} />
                                <UploadCloud className={`w-12 h-12 mb-4 transition-colors ${tenderDragActive ? 'text-emerald-400 fill-emerald-400/20' : 'text-zinc-500'}`} />
                                {tenderFile ? (
                                    <p className="text-emerald-400 font-bold text-xl">{tenderFile.name}</p>
                                ) : (
                                    <p className="text-zinc-400 font-bold text-lg">Drop Bid Document natively</p>
                                )}
                            </div>

                            <div className="flex justify-end gap-3 border-t border-zinc-800/80 pt-6">
                                <button className="px-6 py-4 rounded-xl font-bold text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors" onClick={() => setModalOpen(false)}>Abort</button>
                                <button 
                                   disabled={!tenderFile}
                                   onClick={startTenderMapping}
                                   className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 px-8 rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center gap-2 transition-all"
                                >
                                   Commence Operation <ArrowRight className="w-5 h-5" />
                                </button>
                            </div>
                        </>
                    )}

                    {tenderStatus === 'uploading' && (
                        <div className="flex flex-col items-center justify-center py-20">
                             <Loader2 className="w-16 h-16 text-blue-500 animate-spin mb-6" />
                             <h2 className="text-2xl font-black tracking-tight text-blue-400">Piping File Stream...</h2>
                        </div>
                    )}

                    {tenderStatus === 'processing' && (
                        <div className="flex flex-col items-center justify-center py-10 px-2 w-full">
                             <FileText className="w-16 h-16 text-blue-400 mb-8 animate-bounce opacity-80" />
                             
                             <h2 className="text-2xl font-black text-blue-400 tracking-wide mb-8 text-center min-h-[2rem]">
                               {uploadMessage}
                             </h2>
                             
                             {/* The Shadcn Native Progress Bar Mimic */}
                             <div className="w-full bg-zinc-900 rounded-full h-2 mb-4 overflow-hidden border border-zinc-800 shadow-inner relative">
                                 <motion.div 
                                    initial={{ width: '0%' }}
                                    animate={{ width: `${Math.max(uploadProgress, 5)}%` }}
                                    transition={{ duration: 0.5, ease: "easeOut" }}
                                    className="bg-gradient-to-r from-blue-600 to-cyan-400 h-full rounded-full shadow-[0_0_15px_rgba(59,130,246,0.6)]"
                                 />
                             </div>
                             
                             <div className="flex justify-between w-full text-xs font-black text-zinc-500 uppercase tracking-widest px-2">
                                 <span>{uploadProgress}% Synchronized</span>
                                 <span className="text-blue-400/50 animate-pulse">Running Background Process...</span>
                             </div>
                        </div>
                    )}

                    {tenderStatus === 'done' && (
                        <motion.div initial={{opacity:0, scale:0.95}} animate={{opacity:1, scale:1}} className="flex flex-col items-center justify-center py-12 text-center w-full">
                             <CheckCircle className="w-20 h-20 text-emerald-500 mb-6" />
                             <h2 className="text-3xl font-black text-white tracking-tight mb-4">Data Stamped Successfully</h2>
                             <p className="text-emerald-400 font-medium text-base max-w-sm mx-auto leading-relaxed mb-10">
                               The engine finalized your PDF output and injected compliance identities accurately into target dimensions.
                             </p>
                             
                             <div className="flex gap-4 w-full">
                                 <button className="flex-1 py-4 bg-zinc-900 font-bold border border-zinc-800 hover:bg-zinc-800 transition-colors text-white rounded-2xl" onClick={() => setModalOpen(false)}>
                                   Dismiss Task
                                 </button>
                                 <a href="/output/download" className="flex-1 py-4 bg-emerald-600 font-bold border border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:bg-emerald-500 transition-colors text-white rounded-2xl flex items-center justify-center gap-2">
                                   Download Final Bid
                                 </a>
                             </div>
                        </motion.div>
                    )}

                </motion.div>
             </motion.div>
         )}
      </AnimatePresence>
    </div>
  );
}
