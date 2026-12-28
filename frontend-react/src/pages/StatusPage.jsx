import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ApiService from '../services/api';
import SetuNavbar from '../components/SetuNavbar';

const PROGRESS = {
  received: 'Received. We are looking for a volunteer.',
  under_review: 'Waiting for coordinator review. Dispatch is not confirmed.',
  volunteer_sent: 'A volunteer has been assigned. Travel is not yet confirmed.',
  acknowledged: 'A volunteer has acknowledged the task.',
  en_route: 'A volunteer has marked themselves en route.',
  closed: 'Closed without dispatch. No volunteer is being sent for this report.',
  done: 'All active tasks have been marked complete.',
};

export default function StatusPage() {
  const [params] = useSearchParams();
  const [reference, setReference] = useState(params.get('ref') || '');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const check = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await ApiService.getReportStatus(reference);
    setResult(res.ok ? { text: PROGRESS[res.data.status] } : { error: true, text: res.error });
    setBusy(false);
  };

  return (
    <div className="inner min-h-screen bg-paper text-carbon">
      <SetuNavbar />
      <main className="max-w-md mx-auto px-4 py-10 space-y-4">
        <h1 className="text-2xl font-extrabold">Check a report</h1>
        <p className="text-sm text-muted">
          Enter the reference you got when you reported. In danger? Call <a className="underline font-bold" href="tel:112">112</a>.
        </p>
        <form onSubmit={check} className="space-y-3">
          <label htmlFor="ref" className="block text-sm font-bold">Reference</label>
          <input id="ref" required value={reference} onChange={(e) => setReference(e.target.value)}
            className="w-full px-4 py-2.5 bg-white border border-line rounded-xl text-sm font-mono" />
          <button type="submit" disabled={busy}
            className="w-full min-h-[46px] bg-cobalt text-white font-bold rounded-xl disabled:opacity-60">
            {busy ? 'Checking…' : 'Check'}
          </button>
        </form>
        {result && (
          <p role="status" className={`p-4 rounded-xl border font-semibold ${result.error ? 'bg-red-50 border-red-200 text-red-800' : 'bg-white border-line'}`}>
            {result.text}
          </p>
        )}
      </main>
    </div>
  );
}
