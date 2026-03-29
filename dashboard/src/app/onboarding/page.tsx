'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, CheckCircle, Loader2, Link as LinkIcon, ScanLine, ShieldCheck, Trash2, File as FileIcon, Upload, FolderOpen } from 'lucide-react';
import Link from 'next/link';

export default function DynamicOnboardingVault() {
  const [profile, setProfile] = useState<any>(null);
  const [vaultFiles, setVaultFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Specific dropzone engine states
  const [uploadStatus, setUploadStatus] = useState<'idle'|'uploading'|'processing'|'done'>('idle');
  const [activePoll, setActivePoll] = useState<ReturnType<typeof setInterval> | null>(null);

  const fetchState = async () => {
      try {
          const [resProfile, resVault] = await Promise.all([
             fetch('/api/data'),
             fetch('/api/vault')
          ]);
          
          if (resProfile.ok) {
              const data = await resProfile.json();
              setProfile(data.profile);
          }
          if (resVault.ok) {
              const dataVault = await resVault.json();
              if (dataVault.files) setVaultFiles(dataVault.files);
          }
          setLoading(false);
      } catch (e) {
          console.error(e);
          setLoading(false);
      }
  };

  useEffect(() => {
     fetchState();
     const iv = setInterval(fetchState, 5000); // Standard UI polling for multi-session sync
     return () => clearInterval(iv);
  }, []);

  const handleDrop = async (files: File[]) => {
      if (files.length === 0) return;
      
      setUploadStatus('uploading');

      const formData = new FormData();
      formData.append('files', files[0]);
      formData.append('type', 'vault');

      try {
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          if (res.ok) {
              setUploadStatus('processing');
              
              // Dynamic Processing Poller
              const poll = setInterval(async () => {
                  const statusRes = await fetch('/api/status');
                  const statusData = await statusRes.json();
                  
                  if (statusData.status === 'Success') {
                      clearInterval(poll);
                      await fetchState();
                      setUploadStatus('done');
                      setTimeout(() => setUploadStatus('idle'), 3000);
                  } else if (statusData.status === 'Error') {
                      clearInterval(poll);
                      alert(`Validation Alert: ${statusData.message}`);
                      setUploadStatus('idle');
                  }
              }, 2000);
              setActivePoll(poll);

          } else {
              setUploadStatus('idle');
          }
      } catch {
          setUploadStatus('idle');
      }
  };

  const deleteFile = async (filename: string) => {
      if (!confirm(`Destructive Action: Eliminate ${filename} from secure Vault?`)) return;
      
      try {
          const res = await fetch('/api/vault', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ filename })
          });
          if (res.ok) {
              setVaultFiles(prev => prev.filter(f => f !== filename));
              // For extreme purity, we could hit `/api/upload` type=vault dynamically here again to rewrite profile natively without this PDF.
              // We'll leave it simple for manual override integrations.
          }
      } catch (e) {
         console.error(e);
      }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
      onDrop: handleDrop,
      accept: { 'application/pdf': ['.pdf'] } 
  });

  if (loading) return <div className="min-h-screen bg-[#070707] flex items-center justify-center"><Loader2 className="w-8 h-8 text-emerald-500 animate-spin" /></div>;

  return (
    <div className="min-h-screen bg-[#070707] text-zinc-100 font-sans selection:bg-emerald-500/30">
      <div className="max-w-4xl mx-auto pt-16 px-6 pb-32">
        
        {/* Dynamic Architect Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12 border-b border-zinc-800/80 pb-8">
            <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-blue-500/10 rounded-2xl border border-blue-500/20 flex items-center justify-center">
                    <ShieldCheck className="w-8 h-8 text-blue-500" />
                </div>
                <div>
                    <h1 className="text-4xl font-black tracking-tight text-white mb-2">
                        Dynamic Document Vault
                    </h1>
                    <p className="text-zinc-400 text-base font-medium">Physical endpoint for strict Database-level storage management.</p>
                </div>
            </div>
            
            <div className="bg-zinc-900 border border-zinc-800 px-6 py-3 rounded-2xl flex items-center gap-4 shadow-xl">
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                <div>
                    <p className="text-zinc-500 font-bold uppercase tracking-widest text-[10px] mb-1">Index Size</p>
                    <p className="text-white font-black text-lg leading-none">{vaultFiles.length} Authorized Files</p>
                </div>
            </div>
        </div>

        {/* Global Multi-Drop Engine */}
        <div className="mb-12">
            <motion.div 
               layout
               className={`relative overflow-hidden rounded-[2rem] border-2 transition-all flex flex-col items-center justify-center p-12 text-center shadow-2xl ${
                   uploadStatus === 'processing' ? 'border-blue-500/50 bg-gradient-to-b from-blue-950/30 to-zinc-950' :
                   uploadStatus === 'done' ? 'border-emerald-500/50 bg-emerald-950/20' :
                   isDragActive ? 'border-blue-400 bg-zinc-800/80 scale-[1.02]' : 'border-zinc-800 border-dashed hover:border-zinc-600 hover:bg-zinc-900/60 bg-zinc-900/40'
               }`}
            >
               {['idle', 'done'].includes(uploadStatus) && (
                   <div {...getRootProps()} className="absolute inset-0 z-10 cursor-alias" />
               )}
               <input {...getInputProps()} disabled={uploadStatus === 'processing' || uploadStatus === 'uploading'} />

               {uploadStatus === 'processing' && (
                   <div className="absolute inset-0 z-0 pointer-events-none">
                       <motion.div 
                           initial={{ y: '-100%' }} animate={{ y: '300%' }} transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }} 
                           className="w-full h-32 bg-gradient-to-b from-transparent via-blue-500/20 to-blue-400/80 border-b-[3px] border-blue-400 blur-[2px]"
                       />
                   </div>
               )}

               <AnimatePresence mode="wait">
                   {uploadStatus === 'processing' ? (
                        <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative z-20 flex flex-col items-center">
                            <ScanLine className="w-16 h-16 text-blue-400 mb-6 animate-[pulse_1.5s_ease-in-out_infinite]" />
                            <h3 className="text-blue-400 font-black tracking-widest uppercase text-sm mb-3">AI Processor Enqueue</h3>
                            <p className="text-zinc-400 font-medium text-sm leading-relaxed max-w-sm">
                                Physical upload successful. Native `onboarding_processor.py` engaged over the vault architecture. Please wait...
                            </p>
                        </motion.div>
                   ) : uploadStatus === 'uploading' ? (
                        <motion.div key="upload" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative z-20 flex flex-col items-center">
                            <Loader2 className="w-12 h-12 text-zinc-300 animate-spin mb-4" />
                            <h3 className="text-white font-bold tracking-wide">Transmitting payload...</h3>
                        </motion.div>
                   ) : uploadStatus === 'done' ? (
                        <motion.div key="done" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative z-20 flex flex-col items-center">
                            <CheckCircle className="w-16 h-16 text-emerald-400 mb-4" />
                            <h3 className="text-emerald-400 font-black tracking-tight text-2xl mb-2">Vault Synchronized!</h3>
                        </motion.div>
                   ) : (
                        <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative z-20 flex flex-col items-center transition-transform hover:-translate-y-1">
                            <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 transition-colors shadow-inner ${isDragActive ? 'bg-blue-500/20 border border-blue-400/30' : 'bg-zinc-800/80 border border-zinc-700/50'}`}>
                                <Upload className={`w-10 h-10 ${isDragActive ? 'text-blue-400' : 'text-zinc-400'}`} />
                            </div>
                            <h3 className="text-white font-black tracking-tight text-2xl mb-3">Drop Official Documents</h3>
                            <p className="text-zinc-500 text-sm font-medium leading-relaxed max-w-sm">
                                Append any new Tax, Legal, or Incorporation PDFs securely to explicitly update your Identity JSON matrices.
                            </p>
                        </motion.div>
                   )}
               </AnimatePresence>
            </motion.div>
        </div>

        {/* Dynamic Destructible List Viewer */}
        <div>
            <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                <FolderOpen className="w-5 h-5 text-zinc-500" /> Physical Index
            </h2>
            
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
                {vaultFiles.length === 0 ? (
                    <div className="p-10 text-center text-zinc-500 font-medium">
                        The internal server dropsite (`uploads/vault/`) is currently completely sterile.
                    </div>
                ) : (
                    <ul className="divide-y divide-zinc-800/50">
                        <AnimatePresence>
                            {vaultFiles.map((file, i) => (
                                <motion.li 
                                    key={file} 
                                    initial={{ opacity: 0, x: -20 }} 
                                    animate={{ opacity: 1, x: 0 }} 
                                    exit={{ opacity: 0, x: 40, backgroundColor: '#450a0a' }}
                                    transition={{ delay: i * 0.05 }}
                                    className="px-6 py-5 flex items-center justify-between hover:bg-zinc-800/30 transition-colors group"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 bg-zinc-800 rounded-lg flex items-center justify-center border border-zinc-700">
                                            <FileIcon className="w-5 h-5 text-zinc-400" />
                                        </div>
                                        <p className="text-zinc-200 font-medium">{file}</p>
                                    </div>
                                    <button 
                                        onClick={() => deleteFile(file)}
                                        className="p-3 bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white rounded-xl font-bold transition-all shadow-[0_0_10px_rgba(239,68,68,0)] hover:shadow-[0_0_15px_rgba(239,68,68,0.5)] opacity-0 group-hover:opacity-100"
                                        title="Physically Eradicate Node Payload"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </motion.li>
                            ))}
                        </AnimatePresence>
                    </ul>
                )}
            </div>
        </div>

      </div>
    </div>
  );
}
