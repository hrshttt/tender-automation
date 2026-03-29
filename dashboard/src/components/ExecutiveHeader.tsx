'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, FolderOpen, PenSquare, X, Save, AlertCircle, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function ExecutiveHeader() {
  const [profile, setProfile] = useState<any>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const pathname = usePathname();

  // Form States
  const [formData, setFormData] = useState({
     verified_legal_name: '',
     pan: '',
     gstin: '',
     registered_address: ''
  });

  const fetchProfile = async () => {
    try {
      const res = await fetch('/api/data');
      const data = await res.json();
      if (data.profile) {
          setProfile(data.profile);
      }
    } catch {}
  };

  useEffect(() => {
    fetchProfile();
    // Quick polling to keep header auth state synced
    const iv = setInterval(fetchProfile, 10000);
    return () => clearInterval(iv);
  }, []);

  const handleEditClick = () => {
      // Extract metrics natively from the complex AI profile structure mapping natively
      let panExtract = '';
      let gstExtract = '';
      
      profile?.documents?.forEach((doc: any) => {
          if (doc.document_type?.includes('PAN')) panExtract = doc.extracted_codes?.[0] || '';
          if (doc.document_type?.includes('GST')) gstExtract = doc.extracted_codes?.[0] || '';
      });

      setFormData({
         verified_legal_name: profile?.verified_legal_name || '',
         registered_address: profile?.registered_address || '',
         pan: profile?.pan || panExtract,
         gstin: profile?.gstin || gstExtract
      });
      setIsEditOpen(true);
  };

  const handleSave = async () => {
      setSaving(true);
      try {
          const res = await fetch('/api/data/update', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(formData)
          });
          if (res.ok) {
              await fetchProfile();
              setIsEditOpen(false);
          } else {
              alert('Failed to rewrite internal JSON mapping.');
          }
      } catch (e) {
          console.error(e);
      }
      setSaving(false);
  };

  // Do not render floating on onboarding just for aesthetic isolation, or render selectively.
  // We'll render globally but isolate its shadow.
  
  return (
      <>
        <header className="sticky top-0 z-40 w-full border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl">
            <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
                
                {/* Brand Logo Anchor */}
                <Link href="/" className="flex items-center gap-3 group">
                    <div className="w-10 h-10 bg-gradient-to-tr from-emerald-600 to-teal-400 rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.4)] group-hover:scale-105 transition-transform">
                        <span className="text-zinc-950 font-black text-xl">W</span>
                    </div>
                    <span className="text-white font-extrabold text-xl tracking-tight hidden sm:block delay-150">Webier</span>
                </Link>

                {/* Identity Tools */}
                <div className="flex items-center gap-4">
                    <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-zinc-900/50 rounded-full border border-zinc-800">
                        <User className="w-4 h-4 text-emerald-400" />
                        <span className="text-zinc-300 font-bold text-sm tracking-wide">
                            {profile?.verified_legal_name ? profile.verified_legal_name.substring(0,25) : 'Anonymous Entity'}
                        </span>
                    </div>

                    <div className="flex items-center gap-3 border-l border-zinc-800 pl-4">
                        <Link href="/onboarding" className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all text-sm font-bold shadow-sm ${pathname === '/onboarding' ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400' : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white'}`}>
                            <FolderOpen className="w-4 h-4" /> <span className="hidden sm:inline">Manage Vault</span>
                        </Link>
                        
                        <button onClick={handleEditClick} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-all text-sm font-bold shadow-sm">
                            <PenSquare className="w-4 h-4" /> <span className="hidden sm:inline">Edit Profile</span>
                        </button>
                    </div>
                </div>
            </div>
        </header>

        {/* The Native Overwrite Modal */}
        <AnimatePresence>
            {isEditOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
                    <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={() => setIsEditOpen(false)} className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
                    
                    <motion.div initial={{scale:0.95, opacity:0, y:20}} animate={{scale:1, opacity:1, y:0}} exit={{scale:0.95, opacity:0, y:20}} className="bg-zinc-950 border border-zinc-800 w-full max-w-2xl rounded-3xl p-8 shadow-2xl relative z-10 overflow-hidden">
                        
                        <button onClick={() => setIsEditOpen(false)} className="absolute top-6 right-6 p-2 rounded-full hover:bg-zinc-900 text-zinc-500 hover:text-white transition-colors">
                            <X className="w-6 h-6" />
                        </button>

                        <div className="mb-8 pr-12">
                            <h2 className="text-2xl font-black text-white mb-2 flex items-center gap-3">
                                <AlertCircle className="w-6 h-6 text-emerald-500" /> Administrative Override
                            </h2>
                            <p className="text-zinc-400 text-sm font-medium leading-relaxed">
                                Manual modifications explicitly bypass the Generative AI mappings and force state variables immediately into the `verified_client_profile.json` architecture.
                            </p>
                        </div>

                        <div className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Business Legal Name</label>
                                <input value={formData.verified_legal_name} onChange={e => setFormData({...formData, verified_legal_name: e.target.value})} className="w-full bg-zinc-900/50 border border-zinc-700/50 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-4 py-3 text-white font-medium transition-all outline-none shadow-inner" placeholder="E.g. Nexus Corp Ltd." />
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Company PAN</label>
                                    <input value={formData.pan} onChange={e => setFormData({...formData, pan: e.target.value})} className="w-full bg-zinc-900/50 border border-zinc-700/50 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-4 py-3 text-white font-medium transition-all outline-none shadow-inner" placeholder="ABCDE1234F" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">GSTIN Identifier</label>
                                    <input value={formData.gstin} onChange={e => setFormData({...formData, gstin: e.target.value})} className="w-full bg-zinc-900/50 border border-zinc-700/50 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-4 py-3 text-white font-medium transition-all outline-none shadow-inner" placeholder="29ABCDE1234F1Z5" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Registered HQ Address</label>
                                <textarea value={formData.registered_address} onChange={e => setFormData({...formData, registered_address: e.target.value})} className="w-full bg-zinc-900/50 border border-zinc-700/50 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-4 py-3 text-white font-medium transition-all outline-none shadow-inner min-h-[100px] resize-none" placeholder="Provide full compliance address..." />
                            </div>
                        </div>

                        <div className="mt-10 flex justify-end gap-3 pt-6 border-t border-zinc-800">
                            <button onClick={() => setIsEditOpen(false)} className="px-6 py-3 rounded-xl font-bold text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors">
                                Cancel
                            </button>
                            <button onClick={handleSave} disabled={saving} className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 px-8 rounded-xl flex items-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.2)] transition-all">
                                {saving ? <><Loader2 className="w-5 h-5 animate-spin" /> Committing...</> : <><Save className="w-5 h-5" /> Save Overrides</>}
                            </button>
                        </div>

                    </motion.div>
                </div>
            )}
        </AnimatePresence>
      </>
  );
}
