import React, { useState, useEffect } from 'react'
import './EmailConfig.css'

const API_URL = '/api'

interface EmailConfig {
  host: string
  port: number
  user: string
  from: string
  to: string
  secure: boolean
  enabled: boolean
  hasCredentials: boolean
}

interface SendResult {
  success: boolean
  messageId?: string
  previewUrl?: string | null
  error?: string
}

const EmailConfig: React.FC = () => {
  const [config, setConfig]     = useState<EmailConfig | null>(null)
  const [editing, setEditing]   = useState(false)
  const [saving, setSaving]     = useState(false)
  const [sending, setSending]   = useState(false)
  const [sendResult, setSendResult] = useState<SendResult | null>(null)

  // Form state
  const [host, setHost]         = useState('')
  const [port, setPort]         = useState('587')
  const [user, setUser]         = useState('')
  const [pass, setPass]         = useState('')
  const [from, setFrom]         = useState('')
  const [to, setTo]             = useState('')
  const [secure, setSecure]     = useState(false)
  const [enabled, setEnabled]   = useState(true)
  const [sevenSeater, setSevenSeater] = useState(false)
  const [limit, setLimit]       = useState('20')

  useEffect(() => {
    fetch(`${API_URL}/cars/email-config`)
      .then(r => r.json())
      .then((data: EmailConfig) => {
        setConfig(data)
        setHost(data.host)
        setPort(String(data.port))
        setUser(data.user)
        setFrom(data.from)
        setTo(data.to)
        setSecure(data.secure)
        setEnabled(data.enabled)
      })
      .catch(console.error)
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const body: Record<string, unknown> = { host, port, user, from, to, secure, enabled }
      if (pass) body.pass = pass       // only send password if the user typed one
      const res  = await fetch(`${API_URL}/cars/email-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      setConfig(data.config)
      setEditing(false)
      setPass('')
    } finally {
      setSaving(false)
    }
  }

  async function handleSendNow() {
    setSending(true)
    setSendResult(null)
    try {
      const res = await fetch(`${API_URL}/cars/send-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, limit: Number(limit), sevenSeater }),
      })
      const data: SendResult = await res.json()
      setSendResult(data)
    } finally {
      setSending(false)
    }
  }

  if (!config) {
    return <div className="email-config loading">Loading email settings…</div>
  }

  return (
    <div className="email-config">
      <div className="email-config-header">
        <h2>📧 Morning Email Report</h2>
        <p>
          The agent sends a car-deal digest to your inbox every morning at
          <strong> 07:00 SAST</strong> (South Africa Standard Time).
          Configure your SMTP credentials below.
        </p>
      </div>

      {/* ── Status card ── */}
      <div className="status-card">
        <div className="status-row">
          <span className="status-label">Daily email</span>
          <span className={`status-value ${config.enabled ? 'status-on' : 'status-off'}`}>
            {config.enabled ? '✅ Enabled' : '⛔ Disabled'}
          </span>
        </div>
        <div className="status-row">
          <span className="status-label">SMTP credentials</span>
          <span className={`status-value ${config.hasCredentials ? 'status-on' : 'status-warn'}`}>
            {config.hasCredentials ? '🔐 Configured' : '⚠️ Not set (using Ethereal test account)'}
          </span>
        </div>
        <div className="status-row">
          <span className="status-label">Recipient</span>
          <span className="status-value">{config.to || '—'}</span>
        </div>
        <div className="status-row">
          <span className="status-label">SMTP server</span>
          <span className="status-value">{config.host}:{config.port}</span>
        </div>
        <button className="btn-edit" onClick={() => setEditing(prev => !prev)}>
          {editing ? '✕ Cancel' : '✏️ Edit settings'}
        </button>
      </div>

      {/* ── Settings form ── */}
      {editing && (
        <form className="config-form" onSubmit={handleSave}>
          <h3>SMTP Settings</h3>
          <p className="form-hint">
            For Gmail, use <code>smtp.gmail.com</code>, port <code>587</code>, and an
            <a href="https://support.google.com/accounts/answer/185833" target="_blank" rel="noopener noreferrer"> App Password</a>.
          </p>

          <div className="form-grid">
            <div className="form-field">
              <label>SMTP Host</label>
              <input value={host} onChange={e => setHost(e.target.value)} placeholder="smtp.gmail.com" />
            </div>
            <div className="form-field">
              <label>SMTP Port</label>
              <input type="number" value={port} onChange={e => setPort(e.target.value)} placeholder="587" />
            </div>
            <div className="form-field">
              <label>Username / Email</label>
              <input value={user} onChange={e => setUser(e.target.value)} placeholder="you@gmail.com" />
            </div>
            <div className="form-field">
              <label>Password / App password</label>
              <input type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="Leave blank to keep existing" />
            </div>
            <div className="form-field">
              <label>From (display)</label>
              <input value={from} onChange={e => setFrom(e.target.value)} placeholder='"Car Deal Agent" <you@gmail.com>' />
            </div>
            <div className="form-field">
              <label>Recipient (To)</label>
              <input value={to} onChange={e => setTo(e.target.value)} placeholder="recipient@example.com" />
            </div>
          </div>

          <div className="form-toggles">
            <label className="toggle-label">
              <input type="checkbox" checked={secure} onChange={e => setSecure(e.target.checked)} />
              <span>Use TLS (port 465)</span>
            </label>
            <label className="toggle-label">
              <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
              <span>Enable daily morning email</span>
            </label>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-save" disabled={saving}>
              {saving ? 'Saving…' : '💾 Save settings'}
            </button>
          </div>
        </form>
      )}

      {/* ── Manual send ── */}
      <div className="manual-send">
        <h3>Send Report Now</h3>
        <p>Trigger the morning report immediately (useful for testing your email settings).</p>

        <div className="send-options">
          <div className="form-field">
            <label>Recipient (override)</label>
            <input
              value={to}
              onChange={e => setTo(e.target.value)}
              placeholder="Leave blank to use saved address"
            />
          </div>
          <div className="form-field">
            <label>Max listings in email</label>
            <input type="number" value={limit} min={1} max={50} onChange={e => setLimit(e.target.value)} />
          </div>
          <label className="toggle-label">
            <input type="checkbox" checked={sevenSeater} onChange={e => setSevenSeater(e.target.checked)} />
            <span>🪑 7-Seater deals only</span>
          </label>
        </div>

        <button className="btn-send" onClick={handleSendNow} disabled={sending}>
          {sending ? '📤 Sending…' : '📤 Send report now'}
        </button>

        {sendResult && (
          <div className={`send-result ${sendResult.success ? 'send-ok' : 'send-err'}`}>
            {sendResult.success ? (
              <>
                <strong>✅ Email sent!</strong>
                {sendResult.messageId && <span> Message ID: <code>{sendResult.messageId}</code></span>}
                {sendResult.previewUrl && (
                  <span>
                    {' '}·{' '}
                    <a href={sendResult.previewUrl} target="_blank" rel="noopener noreferrer">
                      View preview (Ethereal)
                    </a>
                  </span>
                )}
              </>
            ) : (
              <strong>❌ Failed: {sendResult.error}</strong>
            )}
          </div>
        )}
      </div>

      {/* ── Info box ── */}
      <div className="info-box">
        <h4>How the Deal Score works</h4>
        <ul>
          <li><strong>Price savings (0–60 pts):</strong> How far below the market average price the listing is, capped at 30% savings = 60 pts.</li>
          <li><strong>Low mileage (0–40 pts):</strong> How far below the expected mileage for the car's age (SA average = 20 000 km/year), capped at 50% below = 40 pts.</li>
          <li><strong>🔥 Hot Deal</strong> = 70+ pts · <strong>⭐ Good Deal</strong> = 45–69 pts · <strong>✅ Fair Price</strong> = &lt;45 pts</li>
        </ul>
      </div>
    </div>
  )
}

export default EmailConfig
