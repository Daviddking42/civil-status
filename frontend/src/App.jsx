import { useEffect, useState } from 'react';

const API_BASE = '/api';

async function apiRequest(path, options) {
  const response = await fetch(`${API_BASE}${path}`, options);
  const payload = await response.json();
  if (!response.ok) {
    const detail = Array.isArray(payload.detail)
      ? payload.detail.map((item) => `${item.loc.slice(-1)[0]}: ${item.msg}`).join(', ')
      : payload.detail || 'Request failed';
    throw new Error(detail);
  }
  return payload;
}

function BirthRecordCard({ record }) {
  return (
    <dl className="record-grid">
      <div>
        <dt>Record ID</dt>
        <dd className="record-id">{record.id}</dd>
      </div>
      <div>
        <dt>Full name</dt>
        <dd>{record.given_name} {record.family_name}</dd>
      </div>
      <div>
        <dt>Date of birth</dt>
        <dd>{record.date_of_birth}</dd>
      </div>
      <div>
        <dt>Place of birth</dt>
        <dd>{record.place_of_birth}</dd>
      </div>
      <div>
        <dt>Registered</dt>
        <dd>{new Date(record.created_at).toLocaleString()}</dd>
      </div>
    </dl>
  );
}

export default function App() {
  const [health, setHealth] = useState('Checking');
  const [form, setForm] = useState({
    given_name: '',
    family_name: '',
    date_of_birth: '',
    place_of_birth: ''
  });
  const [recordId, setRecordId] = useState('');
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest('/health')
      .then(() => setHealth('Online'))
      .catch(() => setHealth('Unavailable'));
  }, []);

  function updateForm(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function registerBirth(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setRecord(null);
    setBusy(true);
    try {
      const created = await apiRequest('/births', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(form)
      });
      setRecord(created);
      setRecordId(created.id);
      setNotice('Birth record registered.');
      setForm({ given_name: '', family_name: '', date_of_birth: '', place_of_birth: '' });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function findBirth(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setRecord(null);
    setBusy(true);
    try {
      setRecord(await apiRequest(`/births/${encodeURIComponent(recordId.trim())}`));
      setNotice('Birth record found.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Birth Registry home">
          <span className="brand-mark" aria-hidden="true">B</span>
          <span>Birth Registry</span>
        </a>
        <div className={`service-status ${health === 'Online' ? 'is-online' : ''}`}>
          <span className="status-dot" />
          API {health}
        </div>
      </header>

      <section className="intro">
        <p className="eyebrow">CIVIL RECORDS</p>
        <h1>Every beginning,<br /><span>carefully recorded.</span></h1>
        <p className="intro-copy">
          Register a birth or look up an existing record by its unique ID.
        </p>
      </section>

      {(error || notice) && (
        <div className={`banner ${error ? 'banner-error' : 'banner-success'}`} role="status">
          {error || notice}
        </div>
      )}

      <section className="workspace">
        <article className="panel registration-panel">
          <div className="panel-heading">
            <div className="step-number">01</div>
            <div>
              <p className="eyebrow">NEW ENTRY</p>
              <h2>Register a birth</h2>
            </div>
          </div>
          <form onSubmit={registerBirth}>
            <div className="form-row">
              <label>
                Given name
                <input name="given_name" value={form.given_name} onChange={updateForm} required maxLength="200" autoComplete="given-name" />
              </label>
              <label>
                Family name
                <input name="family_name" value={form.family_name} onChange={updateForm} required maxLength="200" autoComplete="family-name" />
              </label>
            </div>
            <label>
              Date of birth
              <input name="date_of_birth" type="date" value={form.date_of_birth} onChange={updateForm} required />
            </label>
            <label>
              Place of birth
              <input name="place_of_birth" value={form.place_of_birth} onChange={updateForm} required maxLength="200" autoComplete="address-level2" />
            </label>
            <button className="button button-primary" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : 'Register birth'}
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </article>

        <article className="panel lookup-panel">
          <div className="panel-heading">
            <div className="step-number">02</div>
            <div>
              <p className="eyebrow">RECORD SEARCH</p>
              <h2>Find a record</h2>
            </div>
          </div>
          <p className="panel-copy">Enter the record ID to view its registered details.</p>
          <form onSubmit={findBirth}>
            <label>
              Birth record ID
              <input
                name="record_id"
                value={recordId}
                onChange={(event) => setRecordId(event.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                required
              />
            </label>
            <button className="button button-secondary" type="submit" disabled={busy}>
              Find record
              <span aria-hidden="true">⌕</span>
            </button>
          </form>
          {record && <BirthRecordCard record={record} />}
          {!record && (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">⌕</span>
              <p>Record details will appear here</p>
            </div>
          )}
        </article>
      </section>

      <footer>
        <span>Birth Registry Service</span>
        <a href={`${API_BASE}/docs`} target="_blank" rel="noreferrer">API documentation ↗</a>
      </footer>
    </main>
  );
}
