// ============================================================
// frontend/js/api.js  — SETU Centralized API Service
// ============================================================
// All HTTP calls to the FastAPI backend go through this class.
// Reads SETU_API_BASE_URL lazily so config.js can set it first.
// ============================================================

const _getBase = () => window.SETU_API_BASE_URL || 'http://127.0.0.1:8080';

class ApiService {
    /**
     * Core request wrapper.
     * Injects Authorization header from localStorage when present.
     */
    static async request(endpoint, options = {}) {
        const baseUrl = _getBase().replace(/\/+$/, '');
        const url = `${baseUrl}${endpoint}`;
        const token = localStorage.getItem('auth_token');

        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        try {
            const response = await fetch(url, { ...options, headers });
            let data = null;
            const contentType = response.headers.get('content-type') || '';

            if (response.status === 204) {
                data = null;
            } else if (contentType.includes('application/json')) {
                data = await response.json();
            } else {
                const text = await response.text();
                data = text ? { message: text } : null;
            }

            if (!response.ok) {
                let errorMsg = `HTTP ${response.status}`;
                if (data) {
                    if (Array.isArray(data.detail)) {
                        const messages = data.detail
                            .map((err) => {
                                if (typeof err === 'string') return err;
                                if (!err || typeof err !== 'object') return String(err);
                                const loc = Array.isArray(err.loc)
                                    ? err.loc.filter((part) => part !== 'body').join('.')
                                    : '';
                                const msg = err.msg || err.message || JSON.stringify(err);
                                return loc ? `${loc}: ${msg}` : msg;
                            })
                            .filter(Boolean);
                        errorMsg = messages.length
                            ? messages.join('; ')
                            : (data.error || data.message || errorMsg);
                    } else {
                        errorMsg = data.detail || data.error || data.message || errorMsg;
                    }
                }
                return { ok: false, error: errorMsg, status: response.status, data };
            }
            return { ok: true, data };
        } catch (err) {
            console.error(`🚨 API [${endpoint}]:`, err.message);
            return { ok: false, error: err.message || 'Network failure' };
        }
    }

    // ── Auth ──────────────────────────────────────────────────
    static sendOtp(data)    { return this.request('/auth/send-otp',    { method: 'POST', body: JSON.stringify(data) }); }
    static verifyOtp(data)  { return this.request('/auth/verify-otp',  { method: 'POST', body: JSON.stringify(data) }); }
    static login(data)      { return this.request('/auth/login',        { method: 'POST', body: JSON.stringify(data) }); }
    static register(data)   { return this.request('/auth/register',     { method: 'POST', body: JSON.stringify(data) }); }

    // ── Dashboard / Reports ───────────────────────────────────
    static getDashboard()   { return this.request('/dashboard'); }
    static getReports()     { return this.request('/dashboard/reports'); }
    static getStats()       { return this.request('/stats'); }
    static getHealth()      { return this.request('/health'); }

    // ── NGO ───────────────────────────────────────────────────
    static getNGOs()                { return this.request('/ngo/list'); }
    static getNGODashboard(ngoId)   { return this.request(`/ngo/${ngoId}/dashboard`); }
    static registerNGO(data)        { return this.request('/ngo/register', { method: 'POST', body: JSON.stringify(data) }); }

    // ── Volunteers ────────────────────────────────────────────
    static getVolunteers()          { return this.request('/volunteers'); }
    static postVolunteer(data)      { return this.request('/volunteer',  { method: 'POST', body: JSON.stringify(data) }); }
    static getVolunteerAssignments(id) { return this.request(`/assignment/volunteer/${id}`); }

    // ── Assignments ───────────────────────────────────────────
    static acceptNeed(needId, volunteerId) { return this.request(`/assignment/volunteer/${needId}?volunteer_id=${encodeURIComponent(volunteerId || '')}`, { method: 'POST' }); }
    static resolveAssignment(id, d)  { return this.request(`/assignment/${id}/resolve`,       { method: 'PATCH', body: JSON.stringify(d) }); }

    // ── Matching Engine ───────────────────────────────────────
    static runMatch()  { return this.request('/match', { method: 'POST' }); }

    // ── Reports ───────────────────────────────────────
    static postNeed(data) { return this.request('/report', { method: 'POST', body: JSON.stringify(data) }); }
}

// Expose globally for inline HTML onclick handlers
window.ApiService = ApiService;
window.api        = ApiService;

