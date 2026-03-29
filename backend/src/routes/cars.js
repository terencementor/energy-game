import express from 'express'
import { CarSearchAgent } from '../models/CarSearchAgent.js'
import { EmailService }   from '../services/EmailService.js'

const router = express.Router()

// Shared singleton instances (created once when the module is loaded)
const agent = new CarSearchAgent()
const emailSvc = new EmailService()

// ── Car search endpoints ──────────────────────────────────────────────────────

/**
 * GET /api/cars/options
 * Returns distinct values for all filter fields (makes, models, types, …).
 */
router.get('/options', (_req, res) => {
  res.json(agent.getFilterOptions())
})

/**
 * GET /api/cars/averages
 * Returns the computed average market prices for every make / model / year.
 */
router.get('/averages', (_req, res) => {
  res.json(Object.values(agent.getAverages()))
})

/**
 * GET /api/cars/search
 * Search listings with optional query-string filters.
 *
 * Query params (all optional):
 *   make, model, year, minYear, maxYear,
 *   minPrice, maxPrice, maxMileage,
 *   type, sevenSeater (boolean), province, source,
 *   sortBy (dealScore|price|mileage|year), sortOrder (asc|desc),
 *   dealsOnly (boolean)
 */
router.get('/search', (req, res) => {
  const q = req.query
  const filters = {
    make:        q.make        || undefined,
    model:       q.model       || undefined,
    year:        q.year        ? Number(q.year)        : undefined,
    minYear:     q.minYear     ? Number(q.minYear)     : undefined,
    maxYear:     q.maxYear     ? Number(q.maxYear)     : undefined,
    minPrice:    q.minPrice    ? Number(q.minPrice)    : undefined,
    maxPrice:    q.maxPrice    ? Number(q.maxPrice)    : undefined,
    maxMileage:  q.maxMileage  ? Number(q.maxMileage)  : undefined,
    type:        q.type        || undefined,
    sevenSeater: q.sevenSeater === 'true',
    province:    q.province    || undefined,
    source:      q.source      || undefined,
    sortBy:      q.sortBy      || 'dealScore',
    sortOrder:   q.sortOrder   || 'desc',
    dealsOnly:   q.dealsOnly   === 'true',
  }

  const results = agent.search(filters)
  res.json({ count: results.length, listings: results })
})

/**
 * GET /api/cars/deals
 * Shortcut: returns top deals (below average price, best deal score first).
 *
 * Query params:
 *   limit       (number, default 20)
 *   sevenSeater (boolean, default false)
 */
router.get('/deals', (req, res) => {
  const limit       = req.query.limit       ? Number(req.query.limit)          : 20
  const sevenSeater = req.query.sevenSeater === 'true'
  const deals = agent.getTopDeals({ limit, sevenSeater })
  res.json({ count: deals.length, listings: deals })
})

/**
 * POST /api/cars/refresh
 * Re-generates / re-fetches listings from sources.
 */
router.post('/refresh', (_req, res) => {
  const result = agent.refresh()
  res.json(result)
})

// ── Email endpoints ───────────────────────────────────────────────────────────

/**
 * GET /api/cars/email-config
 * Returns current email configuration (password redacted).
 */
router.get('/email-config', (_req, res) => {
  res.json(emailSvc.getConfig())
})

/**
 * POST /api/cars/email-config
 * Update email configuration at runtime.
 *
 * Body (all fields optional):
 *   { host, port, user, pass, from, to, secure, enabled }
 */
router.post('/email-config', (req, res) => {
  emailSvc.updateConfig(req.body)
  res.json({ success: true, config: emailSvc.getConfig() })
})

/**
 * POST /api/cars/send-report
 * Manually trigger the morning email report.
 *
 * Body (all optional):
 *   { to, limit, sevenSeater }
 */
router.post('/send-report', async (req, res) => {
  try {
    const limit       = req.body.limit       ? Number(req.body.limit) : 20
    const sevenSeater = Boolean(req.body.sevenSeater)
    const to          = req.body.to || undefined

    const deals  = agent.getTopDeals({ limit, sevenSeater })
    const result = await emailSvc.sendDailyReport(deals, { to, sevenSeaterOnly: sevenSeater })
    res.json({ success: true, ...result })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// Export both router and shared instances so index.js can use them in the cron
export { agent, emailSvc }
export default router
