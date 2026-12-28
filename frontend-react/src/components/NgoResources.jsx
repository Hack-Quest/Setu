import { useState } from 'react';
import ApiService from '../services/api';
import { VOLUNTEER_SKILLS } from '../constants/formOptions';

const input = 'w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm';
const button = 'min-h-[42px] px-4 py-2 bg-cobalt text-white text-sm font-bold rounded-lg disabled:opacity-60';
const EMPTY = { name: '', email: '', phone: '', location: '', skill: VOLUNTEER_SKILLS[0] };
const FIELDS = [
  ['name', 'Name', 'text'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone', 'tel'],
  ['location', 'City or area', 'text'],
];

/** What an NGO can add itself: its volunteers and the things it can lend. */
export default function NgoResources({ ngoId, supplies, onChange }) {
  const [person, setPerson] = useState(EMPTY);
  const [item, setItem] = useState('');
  const [quantity, setQuantity] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const run = async (request, success, after) => {
    setBusy(true);
    setNotice(null);
    const res = await request();
    setBusy(false);
    if (!res.ok) return setNotice({ error: true, text: res.error || 'That did not work.' });
    setNotice({ text: success });
    after?.();
    onChange();
  };

  const addPerson = (e) => {
    e.preventDefault();
    const { skill, ...rest } = person;
    run(() => ApiService.addNgoVolunteer({ ...rest, skills: [skill] }),
      `${person.name} was added.`, () => setPerson(EMPTY));
  };

  const addItem = (e) => {
    e.preventDefault();
    run(() => ApiService.saveSupply(ngoId, item, Number(quantity)),
      'Supply saved.', () => { setItem(''); setQuantity(''); });
  };

  return (
    <div className="space-y-3">
      {notice && (
        <p role="status" className={`p-3 rounded-lg border text-sm font-semibold ${notice.error ? 'bg-red-50 border-red-300 text-red-900' : 'bg-emerald-50 border-emerald-300 text-emerald-900'}`}>
          {notice.text}
        </p>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-line p-5 space-y-3">
          <h2 className="text-lg font-bold">Add a volunteer</h2>
          <form onSubmit={addPerson} className="space-y-2.5">
            {FIELDS.map(([key, label, type]) => (
              <label key={key} className="block text-sm font-semibold">
                {label}
                <input required type={type} value={person[key]} className={input}
                  onChange={(e) => setPerson({ ...person, [key]: e.target.value })} />
              </label>
            ))}
            <label className="block text-sm font-semibold">
              Main skill
              <select value={person.skill} className={input}
                onChange={(e) => setPerson({ ...person, skill: e.target.value })}>
                {VOLUNTEER_SKILLS.filter((s) => s !== 'Other').map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <button type="submit" disabled={busy} className={button}>Add volunteer</button>
          </form>
        </section>

        <section className="bg-white rounded-2xl border border-line p-5 space-y-3">
          <h2 className="text-lg font-bold">Supplies you can lend</h2>
          <form onSubmit={addItem} className="flex flex-wrap items-end gap-2">
            <label className="block text-sm font-semibold grow">
              Item
              <input required maxLength={100} value={item} className={input} placeholder="e.g. Blankets"
                onChange={(e) => setItem(e.target.value)} />
            </label>
            <label className="block text-sm font-semibold w-24">
              Quantity
              <input required type="number" min="0" max="1000000" value={quantity} className={input}
                onChange={(e) => setQuantity(e.target.value)} />
            </label>
            <button type="submit" disabled={busy} className={button}>Save</button>
          </form>
          {supplies.length === 0 ? (
            <p className="text-sm text-muted">Nothing listed yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {supplies.map((s) => (
                <li key={s.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <span className="break-words min-w-0">{s.item}: <b>{s.quantity}</b></span>
                  <button type="button" disabled={busy} className="font-bold text-red-700 hover:underline"
                    onClick={() => run(() => ApiService.deleteSupply(ngoId, s.id), `${s.item} was removed.`)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
