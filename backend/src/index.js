import express from 'express'
import cors from 'cors'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'
import cron from 'node-cron'
import gameRoutes from './routes/game.js'
import carsRouter, { agent as carAgent, emailSvc } from './routes/cars.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 3000

app.use(cors())
app.use(express.json())

const publicPath = path.join(__dirname, 'public')
const distPath = path.join(__dirname, '../../frontend/dist')

if (fs.existsSync(publicPath)) {
  app.use(express.static(publicPath))
} else if (fs.existsSync(distPath)) {
  app.use(express.static(distPath))
}

app.use('/api/game', gameRoutes)
app.use('/api/cars', carsRouter)

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

app.get('*', (req, res) => {
  const indexPath = path.join(publicPath || distPath, 'index.html')
  res.sendFile(indexPath, { root: '/' })
})

// ── Daily morning car-deal email ──────────────────────────────────────────────
// Runs at 07:00 SAST (05:00 UTC) every day.
// Set the TZ environment variable to 'Africa/Johannesburg' when running in
// production (e.g. TZ=Africa/Johannesburg node src/index.js) so the cron
// expression fires at the correct local time.
cron.schedule('0 7 * * *', async () => {
  if (!emailSvc.getConfig().enabled) return

  console.log('[Cron] Running morning car-deal email job…')
  try {
    carAgent.refresh()
    const deals  = carAgent.getTopDeals({ limit: 20 })
    const result = await emailSvc.sendDailyReport(deals)
    console.log('[Cron] Email sent – messageId:', result.messageId)
    if (result.previewUrl) console.log('[Cron] Preview URL:', result.previewUrl)
  } catch (err) {
    console.error('[Cron] Failed to send morning email:', err.message)
  }
}, { timezone: 'Africa/Johannesburg' })

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
  console.log('[CarAgent] Morning email scheduled at 07:00 SAST (Africa/Johannesburg)')
})
