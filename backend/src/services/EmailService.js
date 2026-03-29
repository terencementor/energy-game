/**
 * EmailService
 *
 * Sends HTML car-deal digest emails via nodemailer.
 *
 * Configuration (environment variables):
 *   EMAIL_HOST  – SMTP host       (default: smtp.gmail.com)
 *   EMAIL_PORT  – SMTP port       (default: 587)
 *   EMAIL_USER  – SMTP username / sender address
 *   EMAIL_PASS  – SMTP password / app password
 *   EMAIL_FROM  – From display name + address (default: "Car Deal Agent <EMAIL_USER>")
 *   EMAIL_TO    – Default recipient address
 *
 * When no SMTP credentials are configured the service falls back to a
 * nodemailer Ethereal test account so the rest of the system works without
 * any email setup.  A preview URL is logged to the console instead.
 */

import nodemailer from 'nodemailer'

export class EmailService {
  constructor() {
    this._transporter = null
    this._config      = this._loadConfig()
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Return the currently active email configuration (passwords redacted).
   */
  getConfig() {
    return {
      host:           this._config.host,
      port:           this._config.port,
      user:           this._config.user,
      from:           this._config.from,
      to:             this._config.to,
      secure:         this._config.secure,
      enabled:        this._config.enabled,
      hasCredentials: !!(this._config.user && this._config.pass),
    }
  }

  /**
   * Update runtime email configuration.
   * Resets the transporter so new settings take effect immediately.
   *
   * @param {object} updates
   */
  updateConfig(updates) {
    if (updates.host    !== undefined) this._config.host    = updates.host
    if (updates.port    !== undefined) this._config.port    = Number(updates.port)
    if (updates.user    !== undefined) this._config.user    = updates.user
    if (updates.pass    !== undefined) this._config.pass    = updates.pass
    if (updates.from    !== undefined) this._config.from    = updates.from
    if (updates.to      !== undefined) this._config.to      = updates.to
    if (updates.secure  !== undefined) this._config.secure  = Boolean(updates.secure)
    if (updates.enabled !== undefined) this._config.enabled = Boolean(updates.enabled)
    this._transporter = null  // reset so it is recreated with new settings
  }

  /**
   * Send the morning car-deal digest.
   *
   * @param {object[]} deals  - Scored listings from CarSearchAgent
   * @param {object}  [opts]
   * @param {string}   [opts.to]             - Override recipient
   * @param {boolean}  [opts.sevenSeaterOnly] - Include note in subject line
   */
  async sendDailyReport(deals, { to, sevenSeaterOnly = false } = {}) {
    const recipient = to || this._config.to
    if (!recipient) {
      throw new Error(
        'No recipient email address configured.  Set EMAIL_TO or pass { to: "..." }.',
      )
    }

    const todayStr = _today()
    const subject = sevenSeaterOnly
      ? `🚗 Morning Car Deals – Top 7-Seater Finds (${todayStr})`
      : `🚗 Morning Car Deals – Top Picks in SA (${todayStr})`

    const html = _buildEmailHtml(deals, { sevenSeaterOnly })
    const text = _buildEmailText(deals)

    const transporter = await this._getTransporter()
    const info = await transporter.sendMail({
      from:    this._config.from || `"Car Deal Agent" <${this._config.user}>`,
      to:      recipient,
      subject,
      html,
      text,
    })

    const previewUrl = nodemailer.getTestMessageUrl(info)
    if (previewUrl) {
      console.log('[EmailService] Ethereal preview:', previewUrl)
    }

    return { messageId: info.messageId, previewUrl: previewUrl || null }
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  _loadConfig() {
    return {
      host:    process.env.EMAIL_HOST  || 'smtp.gmail.com',
      port:    Number(process.env.EMAIL_PORT  || 587),
      user:    process.env.EMAIL_USER  || '',
      pass:    process.env.EMAIL_PASS  || '',
      from:    process.env.EMAIL_FROM  || '',
      to:      process.env.EMAIL_TO    || '',
      secure:  process.env.EMAIL_PORT === '465',
      enabled: process.env.EMAIL_ENABLED !== 'false',
    }
  }

  async _getTransporter() {
    if (this._transporter) return this._transporter

    if (this._config.user && this._config.pass) {
      this._transporter = nodemailer.createTransport({
        host:   this._config.host,
        port:   this._config.port,
        secure: this._config.secure,
        auth:   { user: this._config.user, pass: this._config.pass },
      })
    } else {
      // Fallback: Ethereal test account (no real email is delivered)
      const testAccount = await nodemailer.createTestAccount()
      this._transporter = nodemailer.createTransport({
        host:   'smtp.ethereal.email',
        port:   587,
        secure: false,
        auth:   { user: testAccount.user, pass: testAccount.pass },
      })
      console.log('[EmailService] No SMTP credentials found – using Ethereal test account.')
    }

    return this._transporter
  }
}

// ── Template helpers ──────────────────────────────────────────────────────────

function _today() {
  return new Date().toLocaleDateString('en-ZA', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })
}

function _zar(n) {
  return `R${Number(n).toLocaleString('en-ZA')}`
}

function _dealBadge(score) {
  if (score >= 70) return { label: '🔥 Hot Deal',  color: '#e53e3e' }
  if (score >= 45) return { label: '⭐ Good Deal', color: '#d69e2e' }
  return                  { label: '✅ Fair Price', color: '#38a169' }
}

function _buildEmailHtml(deals, { sevenSeaterOnly }) {
  const rows = deals.map(d => {
    const badge = _dealBadge(d.dealScore)
    const savingsText = d.isBelowAverage
      ? `<span style="color:#38a169">▼ ${_zar(Math.abs(d.priceSavings))} (${Math.abs(d.priceSavingsPct)}%) below avg</span>`
      : `<span style="color:#e53e3e">▲ ${_zar(Math.abs(d.priceSavings))} above avg</span>`

    return `
    <tr style="border-bottom:1px solid #e2e8f0">
      <td style="padding:12px 8px">
        <strong>${d.year} ${d.make} ${d.model}</strong><br>
        <small style="color:#718096">${d.type}${d.seats >= 7 ? ` · ${d.seats}-seater` : ''}</small>
      </td>
      <td style="padding:12px 8px;font-weight:bold">${_zar(d.price)}</td>
      <td style="padding:12px 8px;color:#718096">${_zar(d.averagePrice)}</td>
      <td style="padding:12px 8px">${savingsText}</td>
      <td style="padding:12px 8px">${d.mileage.toLocaleString('en-ZA')} km</td>
      <td style="padding:12px 8px">${d.city}, ${d.province}</td>
      <td style="padding:12px 8px">
        <span style="background:${badge.color};color:#fff;padding:2px 8px;border-radius:12px;font-size:12px;white-space:nowrap">
          ${badge.label} (${d.dealScore})
        </span>
      </td>
      <td style="padding:12px 8px">
        <a href="${d.sourceUrl}" style="color:#667eea">View on ${d.source}</a>
      </td>
    </tr>`
  }).join('')

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Morning Car Deals</title></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f7fafc;margin:0;padding:0">
  <div style="max-width:900px;margin:24px auto;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.1)">
    <div style="background:linear-gradient(135deg,#667eea,#764ba2);color:#fff;padding:28px 32px">
      <h1 style="margin:0 0 6px">🚗 Morning Car Deals</h1>
      <p style="margin:0;opacity:.9">${_today()}${sevenSeaterOnly ? ' · 7-Seater Filter Active' : ''}</p>
    </div>
    <div style="padding:24px 32px">
      <p style="color:#4a5568;margin:0 0 20px">
        Your personalised second-hand car digest from South African listings
        (AutoTrader · Cars.co.za · Gumtree).
        Prices are compared against the current market average for the same make / model / year.
        The <strong>Deal Score</strong> combines price savings (up to 60 pts) and low mileage (up to 40 pts).
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        <thead>
          <tr style="background:#f7fafc;text-align:left">
            <th style="padding:10px 8px;color:#4a5568">Vehicle</th>
            <th style="padding:10px 8px;color:#4a5568">Price</th>
            <th style="padding:10px 8px;color:#4a5568">Market Avg</th>
            <th style="padding:10px 8px;color:#4a5568">Savings</th>
            <th style="padding:10px 8px;color:#4a5568">Mileage</th>
            <th style="padding:10px 8px;color:#4a5568">Location</th>
            <th style="padding:10px 8px;color:#4a5568">Deal Score</th>
            <th style="padding:10px 8px;color:#4a5568">Source</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin:24px 0 0;font-size:12px;color:#a0aec0;text-align:center">
        This email is sent automatically every morning by your Car Deal Agent.<br>
        Prices are in South African Rand (ZAR). All figures are indicative.
      </p>
    </div>
  </div>
</body>
</html>`
}

function _buildEmailText(deals) {
  const lines = [`Morning Car Deals – ${_today()}`, '='.repeat(60), '']

  for (const d of deals) {
    const savings = d.isBelowAverage
      ? `BELOW avg by ${_zar(Math.abs(d.priceSavings))} (${Math.abs(d.priceSavingsPct)}%)`
      : `ABOVE avg by ${_zar(Math.abs(d.priceSavings))}`
    lines.push(
      `${d.year} ${d.make} ${d.model} [${d.type}${d.seats >= 7 ? `, ${d.seats}-seater` : ''}]`,
      `  Price     : ${_zar(d.price)}  (avg ${_zar(d.averagePrice)}) – ${savings}`,
      `  Mileage   : ${d.mileage.toLocaleString('en-ZA')} km  (expected ${d.expectedMileage.toLocaleString('en-ZA')} km)`,
      `  Location  : ${d.city}, ${d.province}`,
      `  Source    : ${d.source} – ${d.sourceUrl}`,
      `  Deal Score: ${d.dealScore}/100`,
      '',
    )
  }

  lines.push('Prices in ZAR. Figures are indicative.')
  return lines.join('\n')
}

export default EmailService
