'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { CheckCircle2, UploadCloud, FileText, AlertCircle, Loader2, Play } from 'lucide-react';

export default function OnboardingVault() {
  const [files, setFiles] = useState<File[]>([]);
  const [profileData, setProfileData] = useState<any>(null);
  
  const [status, setStatus] = useState<'idle' | 'uploading' | 'scanning' | 'verified' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const scannerRef = useRef<HTMLDivElement>(null);
  const [scannerAnim, setScannerAnim] = useState<gsap.core.Tween | null>(null);

  // Polling stream
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (status === 'scanning') {
      interval = setInterval(async () => {
        try {
          const res = await fetch('/api/data');
          const data = await res.json();
          if (data.profile) {
              setProfileData(data.profile);
              
              // We could stop scanning if cross_check_status is PASS/FAIL, 
              // but for a live effect, we'll keep the scanner going until user leaves or it ends
              if (data.profile.cross_check_status) {
                  // If the user wants to see the results dynamically
                  // Actually, let's keep it scanning so they know it's working down the list
                  // or transition to 'verified' optionally
              }
          }
        } catch (e) {
          console.error("Polling error", e);
        }
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
     fetch('/api/data')
      .then(res => res.json())
      .then(d => { if(d.profile) setProfileData(d.profile); })
      .catch(() => {});
  }, []);

  // GSAP Scanner Engine
  useEffect(() => {
      if (status === 'scanning' && scannerRef.current) {
          const anim = gsap.fromTo(
              scannerRef.current, 
              { y: -10, opacity: 0.9 }, 
              { y: 75, opacity: 0.9, duration: 1.1, repeat: -1, yoyo: true, ease: "sine.inOut" }
          );
          setScannerAnim(anim);
      } else {
          if (scannerAnim) scannerAnim.kill();
      }
  }, [status]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
      setFiles(prev => [...prev, ...acceptedFiles]);
  }, []);

  const handleStart = async () => {
      if (files.length === 0) return;
      setStatus('uploading');

      const formData = new FormData();
      files.forEach(f => formData.append('files', f));

      try {
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          if (res.ok) {
              setStatus('scanning');
          } else {
              setErrorMessage('Something went wrong. Please refresh.');
              setStatus('error');
          }
      } catch {
          setErrorMessage('Network error while connecting to vault.');
          setStatus('error');
      }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { 'application/pdf': ['.pdf'] } });

  return (
    <div className="min-h-screen bg-[#070707] text-zinc-100 flex flex-col font-sans overflow-x-hidden selection:bg-emerald-500/30">
      
      <div className="flex-1 w-full max-w-5xl mx-auto px-6 py-12 flex flex-col pt-16">
        <div className="mb-14 text-center">
            <h1 className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-teal-500 mb-3">
               Your Business Folder
            </h1>
            <p className="text-zinc-400 font-medium max-w-lg mx-auto">Drop your regulatory documents securely arrayed. The engine will seamlessly extract them all.</p>
        </div>

        <div className="relative w-full max-w-2xl mx-auto">
            <AnimatePresence mode="wait">
                <motion.div
                    key={status}
                    initial={{ x: 40, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: -40, opacity: 0 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                >
                    <div 
                        {...getRootProps()} 
                        className={`w-full h-80 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center transition-all duration-300 relative overflow-hidden bg-zinc-900/30
                            ${status === 'verified' ? 'border-emerald-500/60 bg-emerald-950/20' : 
                              isDragActive ? 'border-emerald-500 bg-zinc-800/80 scale-[1.02]' : 
                              'border-zinc-700 hover:border-zinc-500 hover:bg-zinc-800/40 cursor-pointer shadow-xl'}
                        `}
                    >
                        <input {...getInputProps()} disabled={status !== 'idle' && status !== 'error'} />
                        
                        {(status === 'idle' || status === 'error') && (
                            <motion.div initial={{scale:0.9}} animate={{scale:1}} className="flex flex-col items-center">
                                <div className="w-20 h-20 bg-zinc-950 rounded-2xl flex items-center justify-center mb-6 border border-zinc-800/50 shadow-inner">
                                    <UploadCloud className="w-10 h-10 text-emerald-400" />
                                </div>
                                <h3 className="text-2xl font-bold text-zinc-100 mb-2">Drop Multiple Files Here</h3>
                                <p className="text-zinc-500 text-sm font-medium">Batch upload all your PDFs at once</p>
                                
                                {files.length > 0 && (
                                    <div className="mt-6 flex flex-col items-center px-4 py-2 bg-emerald-950/40 rounded-full border border-emerald-500/20">
                                        <p className="text-emerald-400 font-bold text-sm tracking-wide">{files.length} Document(s) Queued</p>
                                    </div>
                                )}
                                
                                {status === 'error' && (
                                    <p className="mt-4 text-rose-400 font-semibold">{errorMessage}</p>
                                )}
                            </motion.div>
                        )}

                        {status === 'uploading' && (
                            <div className="flex flex-col items-center text-emerald-400">
                                <Loader2 className="w-12 h-12 animate-spin mb-4" />
                                <h3 className="text-xl font-bold">Uploading Securely...</h3>
                            </div>
                        )}

                        {status === 'scanning' && (
                            <div className="flex flex-col items-center text-cyan-400 relative w-full h-full justify-center">
                                <div className="relative w-24 h-24 flex items-center justify-center mb-4">
                                    <FileText className="w-16 h-16 text-cyan-500/80 absolute z-10" />
                                    <div ref={scannerRef} className="absolute left-0 right-0 h-1 bg-cyan-300 shadow-[0_0_15px_3px_rgba(34,211,238,0.9)] z-20 rounded-full" />
                                </div>
                                <h3 className="text-xl font-bold whitespace-nowrap mb-1">AI Extraction Active</h3>
                                <p className="text-cyan-500/60 font-mono text-xs">Processing {files.length} documents securely in the background...</p>
                            </div>
                        )}
                    </div>
                </motion.div>
            </AnimatePresence>
            
            {/* The Start Button */}
            {(status === 'idle' || status === 'error') && files.length > 0 && (
                <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} className="flex justify-center mt-8">
                    <button 
                        onClick={handleStart}
                        className="bg-emerald-600 hover:bg-emerald-500 hover:scale-105 active:scale-95 text-white font-bold py-4 px-10 rounded-2xl shadow-[0_0_20px_rgba(16,185,129,0.4)] transition-all flex items-center gap-3 text-lg border border-emerald-400/20"
                    >
                        Done! Now Check My Documents.
                        <Play className="w-5 h-5 fill-current" />
                    </button>
                </motion.div>
            )}
        </div>
      </div>

      {/* Footer Vault Stream - Simplified UI Language */}
      <div className="w-full bg-[#040404] border-t border-zinc-800/80 py-10 px-8 flex-none shadow-[inset_0_20px_20px_-15px_rgba(0,0,0,0.5)]">
         <div className="max-w-6xl mx-auto flex gap-12">
            <div className="w-1/3">
                <h3 className="text-xl font-bold text-zinc-100 mb-2 flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
                    Webier Summary Stream
                </h3>
                  <p className="text-xs text-zinc-500 mb-6 font-medium">Real-time verified matrix mapping.</p>
                <div className="space-y-3">
                   <div className="bg-zinc-900/60 p-4 rounded-xl border border-zinc-800/60">
                      <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">Your Business Name</p>
                      <p className="font-mono text-zinc-200 text-sm">{profileData?.verified_legal_name || 'Awaiting Node...'}</p>
                   </div>
                   <div className="bg-zinc-900/60 p-4 rounded-xl border border-zinc-800/60 flex items-center justify-between">
                      <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Double-Checking Numbers</p>
                      <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider ${
                          profileData?.cross_check_status === 'PASS' ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-500/20' :
                          profileData?.cross_check_status === 'FAIL' ? 'bg-rose-950/80 text-rose-400 border border-rose-500/20' :
                          'bg-zinc-800 text-zinc-400'
                      }`}>
                          {profileData?.cross_check_status || 'PENDING'}
                      </span>
                   </div>
                </div>
            </div>

            <div className="w-2/3">
                <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-4">Money Records</h3>
                <div className="grid grid-cols-2 gap-4">
                    {profileData?.documents?.filter((d: any) => d.document_type !== 'FAILED').map((doc: any, i: number) => (
                        <motion.div initial={{opacity:0, scale:0.95}} animate={{opacity:1, scale:1}} key={i} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 shadow-lg relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500" />
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-indigo-300 uppercase tracking-wider mb-3 inline-block">
                                {doc.document_type}
                            </span>
                            {doc.extracted_codes?.slice(0, 3).map((code: any, j: number) => (
                                <div key={j} className="flex justify-between items-center mt-2.5 border-b border-zinc-800/40 pb-1.5 last:border-0 last:pb-0">
                                   <span className="text-[10px] text-zinc-500 font-bold uppercase">{code.code_type}</span>
                                   <span className="text-xs font-mono text-zinc-300">{code.value}</span>
                                </div>
                            ))}
                            {doc.turnover && doc.turnover !== 'FAILED' && (
                                <div className="flex justify-between items-center mt-2.5 border-b border-zinc-800/40 pb-1.5">
                                   <span className="text-[10px] text-zinc-500 font-bold uppercase">Turnover</span>
                                   <span className="text-xs font-mono text-emerald-400 font-semibold">{doc.turnover}</span>
                                </div>
                            )}
                        </motion.div>
                    ))}
                    {(!profileData?.documents || profileData?.documents.length === 0) && (
                        <div className="col-span-2 text-center py-10 border-2 border-dashed border-zinc-800/50 rounded-2xl flex items-center justify-center">
                             <p className="text-zinc-600 font-medium text-sm">Vault pipeline empty. Awaiting stream injection.</p>
                        </div>
                    )}
                </div>
            </div>
         </div>
      </div>
    </div>
  );
}
