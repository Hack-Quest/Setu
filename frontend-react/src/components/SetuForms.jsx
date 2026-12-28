import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import ApiService from '../services/api';
import {
  GOOGLE_FORMS,
  REPORT_CATEGORIES,
  VOLUNTEER_SKILLS,
  VOLUNTEER_AVAILABILITY_OPTIONS,
  NGO_LEGAL_STRUCTURES,
  NGO_FOCUS_AREAS,
  NGO_OPERATION_LEVELS,
} from '../constants/formOptions';

const INITIAL_REPORT = {
  reporter_name: '',
  reporter_phone: '',
  category: '',
  category_other: '',
  description: '',
  pincode: '',
  location_text: '',
  lat: null,
  lng: null,
};

const INITIAL_VOLUNTEER = {
  name: '',
  email: '',
  password: '',
  phone: '',
  skills: [],
  skills_other: '',
  location: '',
  availability: '',
  ngo_id: '',
};

const INITIAL_NGO = {
  password: '',
  ngo_name: '',
  reg_number: '',
  legal_structure: '',
  legal_structure_other: '',
  email: '',
  phone: '',
  focus_areas: [],
  focus_areas_other: '',
  operation_level: '',
  volunteer_count: '',
  location: '',
};

const inputCls =
  'w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-carbon placeholder:text-slate-400 focus:bg-white focus:border-cobalt focus:ring-2 focus:ring-cobalt/25 focus:outline-none';
function revealError(element) {
  element?.scrollIntoView({ block: 'nearest' });
}

const labelCls = 'block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5';

function toggleInList(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

// ============================================================================
// 1. Report Form (Emergency / Local Need)
// ============================================================================
export function EmergencyReportForm({
  onSuccess,
  onCancel,
  submitLabel = 'Submit Emergency Report',
  descriptionRef = null,
}) {
  const [form, setForm] = useState(INITIAL_REPORT);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Location sharing is not supported in this browser.');
      return;
    }
    setError(null);
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        // Computers often guess from the network and can be many km out
        const metres = pos.coords.accuracy;
        if (metres > 1000) {
          setError(
            `Your device could only place you within ${Math.round(metres / 1000)} km. Please type the address instead.`
          );
          setIsLocating(false);
          return;
        }
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const res = await ApiService.getPlaceName(lat, lng);
        setForm((prev) => ({
          ...prev,
          lat,
          lng,
          pincode: '',
          location_text: (res.ok && res.data?.name) || "",
        }));
        setIsLocating(false);
      },
      () => {
        setError('Could not access your location. You can still enter the address and pincode manually.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const digitsOnly = form.reporter_phone.replace(/[ -]/g, '').replace(/^\+91|^0(?=\d{10}$)/, '');
    if (!form.reporter_name.trim()) {
      setError('Please enter the reporter name.');
      return;
    }
    if (!/^\d{10}$/.test(digitsOnly)) {
      setError('Please enter a valid 10-digit reporter phone number.');
      return;
    }
    const resolvedCategory =
      form.category === 'Other' ? form.category_other.trim() : form.category.trim();
    if (!resolvedCategory) {
      setError(
        form.category === 'Other'
          ? 'Please specify the category under "Other".'
          : 'Please select the primary category of this local need.'
      );
      return;
    }
    if (form.description.trim().length < 10) {
      setError('Describe the situation in at least 10 characters.');
      return;
    }
    if (form.pincode && !/^\d{6}$/.test(form.pincode)) {
      setError('Enter a six-digit pincode or leave it blank.');
      return;
    }
    if (form.lat == null && !form.location_text.trim()) {
      setError('Please enter the exact location (Google Maps link, landmark, or address).');
      return;
    }

    const payload = {
      reporter_name: form.reporter_name.trim(),
      reporter_phone: digitsOnly,
      category: resolvedCategory,
      description: form.description.trim(),
      pincode: form.pincode.trim(),
      location_text: form.location_text.trim(),
      lat: form.lat,
      lng: form.lng,
    };

    setIsSubmitting(true);
    try {
      const res = await ApiService.submitEmergencyReport(payload);
      if (res.ok && res.data) {
        setForm(INITIAL_REPORT);
        onSuccess?.(res.data, res.mode);
      } else {
        setError(res.error || 'Failed to submit emergency report.');
      }
    } catch (err) {
      setError(`Network error: ${err.message || 'Could not submit report.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div ref={revealError} role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
          <a
            href={GOOGLE_FORMS.need}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-red-900 underline hover:text-red-700"
          >
            <span>Submit your report via the Google Form instead</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="report-reporter-name" className={labelCls}>
            Reporter Name <span className="text-red-600">*</span>
          </label>
          <input id="report-reporter-name"
            type="text"
            required
            value={form.reporter_name}
            onChange={(e) => setForm({ ...form, reporter_name: e.target.value })}
            placeholder="Your full name"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="report-reporter-phone" className={labelCls}>
            Reporter Phone Number <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400 pointer-events-none" />
            <input id="report-reporter-phone"
              type="tel"
              inputMode="tel"
              maxLength={20}
              required
              value={form.reporter_phone}
              onChange={(e) => setForm({ ...form, reporter_phone: e.target.value })}
              placeholder="10-digit mobile number"
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className={labelCls}>
          Primary category of this local need <span className="text-red-600">*</span>
        </legend>
        <div className="space-y-2">
          {REPORT_CATEGORIES.map((option) => (
            <label
              key={option}
              className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition ${
                form.category === option
                  ? 'border-cobalt bg-teal-50/70 text-carbon font-semibold'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <input
                type="radio"
                name="report_category"
                value={option}
                checked={form.category === option}
                onChange={() => setForm({ ...form, category: option })}
                className="mt-0.5 accent-cobalt shrink-0"
              />
              <span className="leading-snug break-words">{option}</span>
            </label>
          ))}
        </div>
        {form.category === 'Other' && (
          <input
            type="text"
            required
            value={form.category_other}
            onChange={(e) => setForm({ ...form, category_other: e.target.value })}
            placeholder="Please specify the category"
            className={`${inputCls} mt-2`}
          />
        )}
      </fieldset>

      <div>
        <label htmlFor="report-description" className={labelCls}>
          Describe the situation in your own words <span className="text-red-600">*</span>
        </label>
        <textarea id="report-description"
          ref={descriptionRef}
          rows={3}
          required
          minLength={10} maxLength={2000} value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="What is happening, how many people/animals need help, and how urgent is it?"
          className={`${inputCls} resize-y`}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label htmlFor="report-pincode" className={labelCls}>
            Area pincode (optional)
          </label>
          <input id="report-pincode"
            type="text"
            inputMode="numeric"
            disabled={isLocating}
            value={form.pincode}
            onChange={(e) => setForm({ ...form, lat: null, lng: null, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            placeholder="e.g. 560001"
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="report-location-text" className={labelCls}>
            Exact location or GPS
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 absolute left-3 top-3 text-slate-400 pointer-events-none" />
            <input id="report-location-text"
              type="text"
              disabled={isLocating}
              required={form.lat == null}
              value={form.location_text}
              onChange={(e) => setForm({ ...form, lat: null, lng: null, location_text: e.target.value })}
              placeholder="Google Maps link, landmark, or full address"
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs">
        <span className="text-muted font-medium break-all">
          {form.lat != null && form.lng != null
            ? `Editing the address or pincode clears GPS. Point: ${form.lat}, ${form.lng}`
            : 'Optional: attach browser GPS coordinates (lat / lng).'}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          {form.lat != null && form.lng != null && (
            <button
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, lat: null, lng: null }))}
              className="text-slate-500 hover:text-slate-800 underline font-semibold"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={isLocating}
            onClick={handleUseMyLocation}
            className="font-bold text-cobalt hover:underline disabled:opacity-60 whitespace-nowrap"
          >
            {isLocating ? 'Locating...' : 'Use my location'}
          </button>
        </div>
      </div>

      <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 border-t border-slate-200">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 text-muted hover:bg-slate-50 font-semibold text-sm transition"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting || isLocating}
          className="min-h-[46px] px-6 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Submitting...</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>{submitLabel}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}

// ============================================================================
// 2. Volunteer Sign-up Form
// ============================================================================
export function VolunteerSignupForm({ onSuccess }) {
  const [form, setForm] = useState(INITIAL_VOLUNTEER);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [confirmation, setConfirmation] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setConfirmation(null);

    if (!form.name.trim()) return setError('Please enter your full name.');
    if (!form.email.trim()) return setError('Please enter your email address.');
    if (!form.password || form.password.length < 6) {
      return setError('Please choose a password (at least 6 characters).');
    }
    if (!form.phone.trim()) return setError('Please enter your phone number.');

    const selectedSkills = form.skills.filter((s) => s !== 'Other');
    if (form.skills.includes('Other')) {
      const custom = form.skills_other.trim();
      if (!custom) {
        return setError('Please enter your skill under "Other".');
      }
      selectedSkills.push(custom);
    }
    if (selectedSkills.length === 0) {
      return setError('Please select at least one skill.');
    }
    if (!form.location.trim()) return setError('Please enter your city/area.');
    if (!form.availability) {
      return setError('Please select whether you are available immediately.');
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      phone: form.phone.trim(),
      skills: selectedSkills,
      location: form.location.trim(),
      availability: form.availability,
      ngo_id: form.ngo_id.trim() || null,
    };

    setIsSubmitting(true);
    try {
      const res = await ApiService.registerVolunteer(payload);
      if (res.ok) {
        setForm(INITIAL_VOLUNTEER);
        setConfirmation(
          'Volunteer registration received — you will get tasks once an admin has verified your account.'
        );
        onSuccess?.(res);
      } else {
        setError(res.error || 'Could not complete volunteer sign-up.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {error && (
        <div ref={revealError} role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {confirmation && (
        <div role="status" className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2.5">
          <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div className="space-y-0.5">
            <div className="font-bold">Awaiting Verification</div>
            <p className="text-sm leading-snug">{confirmation}</p>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="volunteer-name" className={labelCls}>
          Full Name <span className="text-red-600">*</span>
        </label>
        <input id="volunteer-name"
          required
          type="text"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Your full name"
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="volunteer-email" className={labelCls}>
            Email <span className="text-red-600">*</span>
          </label>
          <input id="volunteer-email"
            required
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="you@example.org"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="volunteer-phone" className={labelCls}>
            Phone Number <span className="text-red-600">*</span>
          </label>
          <input id="volunteer-phone"
            required
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="10-digit phone number"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label htmlFor="volunteer-password" className={labelCls}>
          Password <span className="text-red-600">*</span>
        </label>
        <input id="volunteer-password"
          required
          type="password"
          minLength={6}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder="Choose a password (min 6 characters)"
          className={inputCls}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className={labelCls}>
          Your Skills <span className="text-red-600">*</span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {VOLUNTEER_SKILLS.map((skill) => {
            const checked = form.skills.includes(skill);
            return (
              <label
                key={skill}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition ${
                  checked
                    ? 'border-cobalt bg-teal-50/70 text-carbon font-semibold'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setForm({ ...form, skills: toggleInList(form.skills, skill) })
                  }
                  className="accent-cobalt shrink-0"
                />
                <span className="leading-snug">{skill}</span>
              </label>
            );
          })}
        </div>
        {form.skills.includes('Other') && (
          <input
            type="text"
            required
            value={form.skills_other}
            onChange={(e) => setForm({ ...form, skills_other: e.target.value })}
            placeholder="Specify your other skill"
            className={`${inputCls} mt-2`}
          />
        )}
      </fieldset>

      <div>
        <label htmlFor="volunteer-location" className={labelCls}>
          Your City/Area <span className="text-red-600">*</span>
        </label>
        <input id="volunteer-location"
          required
          type="text"
          value={form.location}
          onChange={(e) => setForm({ ...form, location: e.target.value })}
          placeholder="City or area"
          className={inputCls}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className={labelCls}>
          Are you available immediately? <span className="text-red-600">*</span>
        </legend>
        <div className="space-y-2">
          {VOLUNTEER_AVAILABILITY_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition ${
                form.availability === opt.value
                  ? 'border-cobalt bg-teal-50/70 text-carbon font-semibold'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <input
                type="radio"
                name="volunteer_availability"
                value={opt.value}
                checked={form.availability === opt.value}
                onChange={() => setForm({ ...form, availability: opt.value })}
                className="accent-cobalt shrink-0"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="volunteer-ngo-id" className={labelCls}>NGO Code (Optional)</label>
        <input id="volunteer-ngo-id"
          type="text"
          value={form.ngo_id}
          onChange={(e) => setForm({ ...form, ngo_id: e.target.value })}
          placeholder="Enter NGO code if affiliated"
          className={inputCls}
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full min-h-[46px] px-5 py-2.5 bg-cobalt hover:bg-teal-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2 transition"
      >
        {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{isSubmitting ? 'Registering...' : 'Register as Volunteer'}</span>
      </button>

      <a
        href={GOOGLE_FORMS.volunteer}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full py-1.5 text-xs font-semibold text-muted hover:text-carbon inline-flex items-center justify-center gap-1"
      >
        <span>Or use the Google Form instead</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </form>
  );
}

// ============================================================================
// 3. NGO Sign-up Form (NO owner_name, NO description)
// ============================================================================
export function NgoSignupForm({ onSuccess }) {
  const [form, setForm] = useState(INITIAL_NGO);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!form.ngo_name.trim()) return setError('Please enter the NGO name.');
    if (!form.reg_number.trim()) return setError('Please enter the Registration Number (Darpan ID).');

    const resolvedLegalStructure =
      form.legal_structure === 'Other'
        ? form.legal_structure_other.trim()
        : form.legal_structure.trim();
    if (!resolvedLegalStructure) {
      return setError(
        form.legal_structure === 'Other'
          ? 'Please specify your legal structure under "Other".'
          : 'Please select your legal structure / entity type.'
      );
    }

    if (!form.email.trim()) return setError('Please enter the NGO email address.');
    if (!form.phone.trim()) return setError('Please enter the primary contact number.');
    if (form.password.length < 6) return setError('Please choose a password (at least 6 characters).');

    const selectedFocusAreas = form.focus_areas.filter((a) => a !== 'Other');
    if (form.focus_areas.includes('Other')) {
      const custom = form.focus_areas_other.trim();
      if (!custom) {
        return setError('Please specify your focus area under "Other".');
      }
      selectedFocusAreas.push(custom);
    }
    if (selectedFocusAreas.length === 0) {
      return setError('Please select at least one primary focus area.');
    }

    if (!form.operation_level) {
      return setError('Please select the level of operation.');
    }

    const volunteerCount = Number(form.volunteer_count);
    if (
      form.volunteer_count === '' ||
      !Number.isFinite(volunteerCount) ||
      volunteerCount < 0
    ) {
      return setError('Please enter the total number of pre-verified volunteers.');
    }

    if (!form.location.trim()) return setError('Please enter the NGO location.');

    const payload = {
      ngo_name: form.ngo_name.trim(),
      reg_number: form.reg_number.trim(),
      legal_structure: resolvedLegalStructure,
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      focus_areas: selectedFocusAreas,
      operation_level: form.operation_level,
      volunteer_count: Math.floor(volunteerCount),
      location: form.location.trim(),
      password: form.password,
    };

    setIsSubmitting(true);
    try {
      const res = await ApiService.registerNGO(payload);
      if (res.ok) {
        setSuccess(
          'NGO registered. An admin must verify your organisation before your volunteers can be sent tasks.'
        );
        setForm(INITIAL_NGO);
        onSuccess?.(res);
      } else {
        setError(res.error || 'Could not complete NGO sign-up.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {error && (
        <div ref={revealError} role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div role="status" className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-bold text-amber-900">
              <Clock className="w-3.5 h-3.5" />
              <span>Awaiting Verification</span>
            </div>
            <p className="text-sm leading-snug">{success}</p>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="ngo-ngo-name" className={labelCls}>
          NGO Name <span className="text-red-600">*</span>
        </label>
        <input id="ngo-ngo-name"
          required
          type="text"
          value={form.ngo_name}
          onChange={(e) => setForm({ ...form, ngo_name: e.target.value })}
          placeholder="Official organization name"
          className={inputCls}
        />
      </div>

      <div>
        <label htmlFor="ngo-reg-number" className={labelCls}>
          Registration Number (Darpan ID) <span className="text-red-600">*</span>
        </label>
        <input id="ngo-reg-number"
          required
          type="text"
          value={form.reg_number}
          onChange={(e) => setForm({ ...form, reg_number: e.target.value })}
          placeholder="e.g. DL/2020/0123456"
          className={inputCls}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className={labelCls}>
          Legal Structure / Entity Type <span className="text-red-600">*</span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {NGO_LEGAL_STRUCTURES.map((opt) => (
            <label
              key={opt}
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition ${
                form.legal_structure === opt
                  ? 'border-carbon bg-slate-100 text-carbon font-semibold'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <input
                type="radio"
                name="ngo_legal_structure"
                value={opt}
                checked={form.legal_structure === opt}
                onChange={() => setForm({ ...form, legal_structure: opt })}
                className="accent-carbon shrink-0"
              />
              <span className="leading-snug">{opt}</span>
            </label>
          ))}
        </div>
        {form.legal_structure === 'Other' && (
          <input
            type="text"
            required
            value={form.legal_structure_other}
            onChange={(e) => setForm({ ...form, legal_structure_other: e.target.value })}
            placeholder="Specify entity type"
            className={`${inputCls} mt-2`}
          />
        )}
      </fieldset>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="ngo-email" className={labelCls}>
            Email Address <span className="text-red-600">*</span>
          </label>
          <input id="ngo-email"
            required
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="contact@ngo.org"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="ngo-phone" className={labelCls}>
            Contact Number (Primary) <span className="text-red-600">*</span>
          </label>
          <input id="ngo-phone"
            required
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Primary contact phone"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label htmlFor="ngo-password" className={labelCls}>
          Password <span className="text-red-600">*</span>
        </label>
        <input id="ngo-password" required type="password" minLength={6} autoComplete="new-password"
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder="At least 6 characters" className={inputCls} />
      </div>

      <fieldset className="space-y-2">
        <legend className={labelCls}>
          Primary Focus Areas <span className="text-red-600">*</span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {NGO_FOCUS_AREAS.map((area) => {
            const checked = form.focus_areas.includes(area);
            return (
              <label
                key={area}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition ${
                  checked
                    ? 'border-carbon bg-slate-100 text-carbon font-semibold'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setForm({ ...form, focus_areas: toggleInList(form.focus_areas, area) })
                  }
                  className="accent-carbon shrink-0"
                />
                <span className="leading-snug">{area}</span>
              </label>
            );
          })}
        </div>
        {form.focus_areas.includes('Other') && (
          <input
            type="text"
            required
            value={form.focus_areas_other}
            onChange={(e) => setForm({ ...form, focus_areas_other: e.target.value })}
            placeholder="Specify your other focus area"
            className={`${inputCls} mt-2`}
          />
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className={labelCls}>
          Level of Operation <span className="text-red-600">*</span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {NGO_OPERATION_LEVELS.map((level) => (
            <label
              key={level}
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition ${
                form.operation_level === level
                  ? 'border-carbon bg-slate-100 text-carbon font-semibold'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <input
                type="radio"
                name="ngo_operation_level"
                value={level}
                checked={form.operation_level === level}
                onChange={() => setForm({ ...form, operation_level: level })}
                className="accent-carbon shrink-0"
              />
              <span className="leading-snug">{level}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="ngo-volunteer-count" className={labelCls}>
            Total Number of Pre-Verified Volunteers <span className="text-red-600">*</span>
          </label>
          <input id="ngo-volunteer-count"
            required
            type="number"
            min="0"
            step="1"
            value={form.volunteer_count}
            onChange={(e) => setForm({ ...form, volunteer_count: e.target.value })}
            placeholder="e.g. 25"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="ngo-location" className={labelCls}>
            Location <span className="text-red-600">*</span>
          </label>
          <input id="ngo-location"
            required
            type="text"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder="City or district"
            className={inputCls}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full min-h-[46px] px-5 py-2.5 bg-carbon hover:bg-carbon disabled:opacity-60 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2 transition"
      >
        {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{isSubmitting ? 'Registering...' : 'Register NGO'}</span>
      </button>

      <a
        href={GOOGLE_FORMS.ngo}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full py-1.5 text-xs font-semibold text-muted hover:text-carbon inline-flex items-center justify-center gap-1"
      >
        <span>Or use the Google Form instead</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </form>
  );
}
