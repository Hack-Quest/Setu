import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, ShieldCheck, ShieldOff, RefreshCw, AlertTriangle, CheckCircle2, MapPin } from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';

export default function AdminPage() {
  const navigate = useNavigate();
  const [ngos, setNgos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionId, setActionId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    const token = localStorage.getItem('auth_token') || '';
    const role = localStorage.getItem('auth_role') || '';
    if (!token || role !== 'admin') {
      navigate('/login', { replace: true });
      return;
    }
    loadNGOs();
  }, [navigate]);

  const loadNGOs = async () => {
    setIsLoading(true);
    try {
      const res = await ApiService.getNGOs();
      if (res.ok && Array.isArray(res.data)) {
        setNgos(res.data);
      } else {
        showToast(res.error || 'Could not load NGOs.', 'error');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleVerify = async (ngo) => {
    const next = !ngo.verified;
    setActionId(ngo.id);
    try {
      const res = await ApiService.verifyNGO(ngo.id, next);
      if (res.ok) {
        showToast(
          next ? `${ngo.ngo_name || ngo.id} is now verified.` : `Verification removed for ${ngo.ngo_name || ngo.id}.`,
          'success'
        );
        setNgos((prev) => prev.map((n) => (n.id === ngo.id ? { ...n, verified: next } : n)));
      } else {
        showToast(res.error || 'Could not update NGO verification.', 'error');
      }
    } finally {
      setActionId(null);
    }
  };

  const handleSignOut = () => {
    ApiService.logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#17324F] flex flex-col">
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-xl shadow-xl border text-sm font-semibold flex items-center gap-2.5 ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-900 border-red-300'
              : 'bg-emerald-50 text-emerald-900 border-emerald-300'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <SetuNavbar activePage="admin" />

      <div className="bg-[#17324F] text-white border-b border-slate-800 py-2 px-4 sm:px-6 text-xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-teal-900/90 text-teal-200 border border-teal-700 font-bold uppercase text-[10px] tracking-wider whitespace-nowrap">
              Admin Workspace
            </span>
            <span className="text-slate-300 hidden sm:inline">Verify or revoke partner NGOs</span>
          </div>
          <Link to="/dashboard" className="text-teal-300 hover:text-white font-bold whitespace-nowrap">
            Coordinator Feed
          </Link>
        </div>
      </div>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <Building2 className="w-7 h-7 text-[#16877F]" />
              <span>NGO Verification</span>
            </h1>
            <p className="text-sm text-[#526277] mt-1">
              Verify partner organizations so they can review held reports and run matching.
            </p>
          </div>
          <button
            type="button"
            onClick={loadNGOs}
            disabled={isLoading}
            className="h-10 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold inline-flex items-center gap-2 self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 text-[#16877F] ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-[#E1E8F0] shadow-xs overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-sm text-[#526277]">Loading NGOs...</div>
          ) : ngos.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#526277]">No NGOs registered yet.</div>
          ) : (
            <>
              {/* Mobile card layout */}
              <div className="md:hidden divide-y divide-slate-100">
                {ngos.map((ngo) => (
                  <div key={ngo.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-[#17324F] break-words">{ngo.ngo_name || ngo.name || ngo.id}</div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5 break-all">{ngo.id}</div>
                      </div>
                      {ngo.verified ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 text-[#16877F] border border-teal-200 shrink-0">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verified</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200 shrink-0">
                          <ShieldOff className="w-3.5 h-3.5" />
                          <span>Unverified</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#16877F] shrink-0" />
                      <span>{ngo.location || ngo.location_text || '—'}</span>
                    </div>
                    <button
                      type="button"
                      disabled={actionId === ngo.id}
                      onClick={() => handleToggleVerify(ngo)}
                      className={`w-full min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-bold transition disabled:opacity-60 ${
                        ngo.verified
                          ? 'bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-800 border border-slate-300'
                          : 'bg-[#16877F] hover:bg-teal-800 text-white'
                      }`}
                    >
                      {actionId === ngo.id ? 'Saving...' : ngo.verified ? 'Revoke' : 'Verify'}
                    </button>
                  </div>
                ))}
              </div>

              {/* Desktop table layout */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F7F9FC] text-[#526277] text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                      <th className="py-3 px-5">Organization</th>
                      <th className="py-3 px-5">Location</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ngos.map((ngo) => (
                      <tr key={ngo.id} className="hover:bg-slate-50/75">
                        <td className="py-4 px-5">
                          <div className="font-bold text-[#17324F]">{ngo.ngo_name || ngo.name || ngo.id}</div>
                          <div className="text-xs font-mono text-slate-500">{ngo.id}</div>
                        </td>
                        <td className="py-4 px-5 text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#16877F]" />
                            <span>{ngo.location || ngo.location_text || '—'}</span>
                          </span>
                        </td>
                        <td className="py-4 px-5">
                          {ngo.verified ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 text-[#16877F] border border-teal-200">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Verified</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200">
                              <ShieldOff className="w-3.5 h-3.5" />
                              <span>Unverified</span>
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-5 text-right">
                          <button
                            type="button"
                            disabled={actionId === ngo.id}
                            onClick={() => handleToggleVerify(ngo)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-60 ${
                              ngo.verified
                                ? 'bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-800 border border-slate-300'
                                : 'bg-[#16877F] hover:bg-teal-800 text-white'
                            }`}
                          >
                            {actionId === ngo.id ? 'Saving...' : ngo.verified ? 'Revoke' : 'Verify'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>

      <footer className="bg-[#17324F] border-t border-slate-800 py-6 text-xs text-slate-300 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SetuLogo variant="dark" iconSize={24} showTagline={false} />
            <span>SETU Admin Verification Console</span>
          </div>
          <Link to="/privacy" className="font-semibold text-teal-300 hover:underline hover:text-white">Privacy Policy</Link>
        </div>
      </footer>
    </div>
  );
}
