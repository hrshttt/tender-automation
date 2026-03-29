'use client';

import { useEffect, useState, useRef } from 'react';
import { Loader2, CheckCircle2 } from 'lucide-react';
import gsap from 'gsap';

const setDeep = (obj: any, path: string, value: any) => {
  const keys = path.split('.');
  let current = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!current[keys[i]]) current[keys[i]] = {};
    current = current[keys[i]];
  }
  current[keys[keys.length - 1]].value = value;
  return { ...obj };
};

export default function VerificationDashboard() {
  const [data, setData] = useState<any>({ profile: null, blueprint: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activePdfUrl, setActivePdfUrl] = useState('/Tender.pdf#toolbar=0&navpanes=0&scrollbar=0');
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const formRef = useRef<HTMLDivElement>(null);
  const inputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});

  useEffect(() => {
    fetch('/api/data')
      .then((res) => res.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((e) => console.error(e));
  }, []);

  useEffect(() => {
    if (!loading && formRef.current) {
      gsap.fromTo(
        formRef.current.children,
        { opacity: 0, y: 15 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.1, ease: 'power3.out' }
      );
    }
  }, [loading]);

  const handleFocus = (pageNumber?: number) => {
    if (pageNumber) {
      setActivePdfUrl(`/Tender.pdf#page=${pageNumber}&view=FitH&toolbar=0&navpanes=0&scrollbar=0`);
    }
  };

  const handleTargetChange = (target: 'profile' | 'blueprint', path: string, value: string) => {
    // For blueprint paths that look like "financials.emd_amount", we use standard pathing
    // For profile root fields like "verified_legal_name", we just set it directly on the root
    if (!path.includes('.')) {
         setData((prev: any) => ({
             ...prev,
             [target]: {
                 ...prev[target],
                 [path]: value
             }
         }));
         return;
    }
    setData((prev: any) => ({
      ...prev,
      [target]: setDeep({ ...prev[target] }, path, value),
    }));
  };

  const saveToBackend = async (target: 'profile' | 'blueprint', fieldPath: string) => {
    setSaving(true);
    setSaveStatus(null);
    try {
      await fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, data: data[target] }),
      });
      setSaveStatus(`${target} updated successfully!`);
      
      const ref = inputRefs.current[fieldPath];
      if (ref) {
        gsap.fromTo(
          ref,
          { boxShadow: '0 0 20px 4px rgba(34, 197, 94, 0.6)', borderColor: '#22c55e' },
          { boxShadow: '0 0 0px 0px rgba(34, 197, 94, 0)', borderColor: '#27272a', duration: 1.5, ease: 'power2.out' }
        );
      }
    } catch (e) {
      setSaveStatus('Failed to save data!');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveStatus(null), 3000);
    }
  };

  const FieldBox = ({
    target,
    objectPath,
    label,
    pageNumber,
    value,
  }: {
    target: 'profile' | 'blueprint';
    objectPath: string;
    label: string;
    pageNumber?: number;
    value: string;
  }) => (
    <div className="flex flex-col mb-5 group">
      <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2 pl-1 flex justify-between">
        <span>{label}</span>
        {pageNumber && (
          <span className="text-indigo-400 bg-indigo-900/20 px-2 flex items-center rounded text-[10px] font-mono border border-indigo-500/20">
            PG {pageNumber}
          </span>
        )}
      </label>
      <div className="relative">
        <input
          ref={(el) => { inputRefs.current[objectPath] = el; }}
          type="text"
          value={value || ''}
          onChange={(e) => handleTargetChange(target, objectPath, e.target.value)}
          onFocus={() => handleFocus(pageNumber)}
          className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-lg pl-4 pr-24 py-3.5 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-sm shadow-inner"
        />
        <button
          onClick={() => saveToBackend(target, objectPath)}
          className="absolute right-1.5 top-1.5 bottom-1.5 bg-zinc-800 hover:bg-zinc-700 text-emerald-400 hover:text-emerald-300 px-5 rounded-md font-semibold text-xs transition-colors border border-zinc-700/50 flex items-center"
          disabled={saving}
        >
          SAVE
        </button>
      </div>
    </div>
  );

  const profile = data.profile;
  const docs = profile?.documents || [];
  
  let extractedPan = '';
  let extractedGst = '';
  docs.forEach((d: any) => {
      d.extracted_codes?.forEach((c: any) => {
          if (c.code_type?.toUpperCase().includes('PAN')) extractedPan = c.value;
          if (c.code_type?.toUpperCase().includes('GST')) extractedGst = c.value;
      });
  });

  return (
    <div className="flex h-screen w-full bg-[#030303] text-zinc-100 overflow-hidden font-sans">
      <div className="w-[60%] h-full bg-zinc-950 border-r border-zinc-800/60 relative z-10 shadow-2xl">
        {loading ? (
          <div className="flex w-full h-full items-center justify-center">
            <Loader2 className="animate-spin text-zinc-600 w-12 h-12" />
          </div>
        ) : (
          <iframe
            src={activePdfUrl}
            className="w-full h-full rounded-l-xl"
            title="Tender Document"
          />
        )}
      </div>

      <div className="w-[40%] h-full overflow-y-auto px-12 py-12 bg-neutral-900/20 custom-scrollbar">
        <div className="max-w-lg mx-auto" ref={formRef}>
          <div className="mb-12">
            <h1 className="text-3xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-500 tracking-tight">
              Verification Dashboard
            </h1>
            <p className="text-zinc-400 mt-3 text-sm leading-relaxed font-medium">
              Review extracted blueprints and identity checkpoints. Tap a field to autonomously sync the document viewer.
            </p>
          </div>

          {saveStatus && (
            <div className="fixed top-6 right-6 bg-emerald-950 border border-emerald-500/50 text-emerald-300 px-5 py-3 rounded-lg shadow-2xl flex items-center gap-3 z-50 animate-in fade-in slide-in-from-top-5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span className="font-semibold text-sm tracking-wide">{saveStatus}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-4 animate-pulse pt-8 relative">
              <div className="h-4 bg-zinc-800 rounded w-1/3 mb-6"></div>
              <div className="h-14 bg-zinc-800/50 rounded-xl w-full"></div>
              <div className="h-14 bg-zinc-800/50 rounded-xl w-full"></div>
              <div className="h-14 bg-zinc-800/50 rounded-xl w-full"></div>
            </div>
          ) : (
           <>
            <div className="mb-14">
              <div className="flex items-center gap-3 mb-6 pb-3 border-b border-zinc-800/70">
                <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-[0_0_10px_2px_rgba(59,130,246,0.3)]"></div>
                <h2 className="text-lg font-bold text-zinc-200 tracking-wide">Identity Checkpoints</h2>
              </div>
              
              <FieldBox
                target="profile"
                objectPath="verified_legal_name"
                label="Master Legal Name"
                value={profile?.verified_legal_name || ''}
              />
              
              <div className="flex gap-4">
               <div className="flex flex-col mb-5 group w-1/2">
                  <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2 pl-1">Unified PAN</label>
                  <input readOnly value={extractedPan} className="w-full bg-zinc-900/30 border border-zinc-800/60 text-zinc-400 rounded-lg px-4 py-3 cursor-not-allowed font-mono text-sm" />
               </div>
               <div className="flex flex-col mb-5 group w-1/2">
                  <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2 pl-1">Primary GSTIN</label>
                  <input readOnly value={extractedGst} className="w-full bg-zinc-900/30 border border-zinc-800/60 text-zinc-400 rounded-lg px-4 py-3 cursor-not-allowed font-mono text-sm" />
               </div>
              </div>
            </div>

            <div className="mb-14">
              <div className="flex items-center gap-3 mb-6 pb-3 border-b border-zinc-800/70">
                <div className="w-2.5 h-2.5 rounded-full bg-purple-500 shadow-[0_0_10px_2px_rgba(168,85,247,0.3)]"></div>
                <h2 className="text-lg font-bold text-zinc-200 tracking-wide">Tender Analytics</h2>
              </div>

              <FieldBox
                target="blueprint"
                objectPath="financials.emd_amount"
                label="EMD Deposit Amount"
                pageNumber={data.blueprint?.financials?.emd_amount?.page_number}
                value={data.blueprint?.financials?.emd_amount?.value || ''}
              />
              
              <FieldBox
                target="blueprint"
                objectPath="important_dates.bid_submission_deadline"
                label="Bid Submission Deadline"
                pageNumber={data.blueprint?.important_dates?.bid_submission_deadline?.page_number}
                value={data.blueprint?.important_dates?.bid_submission_deadline?.value || ''}
              />
              
              <FieldBox
                target="blueprint"
                objectPath="financials.estimated_project_value"
                label="Project Valuation"
                pageNumber={data.blueprint?.financials?.estimated_project_value?.page_number}
                value={data.blueprint?.financials?.estimated_project_value?.value || ''}
              />
            </div>
            
            {data.blueprint?.form_registry?.length > 0 && (
                <div className="mb-14">
                  <div className="flex items-center gap-3 mb-6 pb-3 border-b border-zinc-800/70">
                    <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 shadow-[0_0_10px_2px_rgba(99,102,241,0.3)]"></div>
                    <h2 className="text-lg font-bold text-zinc-200 tracking-wide">Found Forms ({data.blueprint.form_registry.length})</h2>
                  </div>
                  <div className="space-y-3">
                     {data.blueprint.form_registry.map((form: any, idx: number) => (
                        <div key={idx} onClick={() => handleFocus(form.page_number)} className="p-4 rounded-xl bg-zinc-900/40 border border-zinc-800/80 hover:border-indigo-500/60 hover:bg-zinc-800/40 cursor-pointer transition-all duration-300 group">
                           <div className="flex justify-between items-center mb-1.5">
                              <span className="text-sm font-semibold text-zinc-300 group-hover:text-indigo-300 transition-colors">{form.title}</span>
                              <span className="font-mono text-[10px] tracking-wider px-2 py-1 rounded bg-zinc-950 border border-zinc-800 text-zinc-400 shadow-sm">PG {form.page_number}</span>
                           </div>
                           <p className="text-xs text-zinc-500 font-medium tracking-wide">{form.form_type} {form.requires_signature ? '• Requires Signature' : ''}</p>
                        </div>
                     ))}
                  </div>
                </div>
            )}
           </>
          )}
        </div>
      </div>
    </div>
  );
}
