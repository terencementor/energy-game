/**
 * CarSearchAgent – South African second-hand car search agent.
 *
 * Architecture
 * ────────────
 * The agent models the workflow of scraping multiple SA car portals:
 *   • autotrader.co.za
 *   • cars.co.za
 *   • gumtree.co.za
 *
 * Because live HTTP scraping is subject to rate-limits, bot-detection, and
 * network policy restrictions, the `_fetchListings()` method returns a large
 * set of realistic South-African market data.  The architecture is designed so
 * that a real HTTP scraper can be dropped in by replacing `_fetchListings()`
 * while the rest of the pipeline (averaging, deal scoring, mileage weighting,
 * type filtering) remains unchanged.
 *
 * Deal Score (0–100)
 * ──────────────────
 *  • Price component  (0–60 pts): how far below the average market price
 *  • Mileage component (0–40 pts): how far below the expected mileage for the
 *    vehicle's age (SA average = 20 000 km / year)
 */

// ── South-African car market data ─────────────────────────────────────────────

/** Expected annual mileage in South Africa (km) */
const SA_KM_PER_YEAR = 20_000

/**
 * Base market prices (ZAR) for popular SA models, keyed by
 * `"make|model"` (lower-cased).  Actual listing prices are generated
 * by applying year-depreciation and random variance so the data set
 * realistically straddles the computed average.
 */
const BASE_MARKET_PRICES = {
  // 7-seater / large SUV / MPV
  'toyota|fortuner':      { base: 580_000, type: 'SUV',     seats: 7 },
  'toyota|land cruiser':  { base: 950_000, type: 'SUV',     seats: 7 },
  'toyota|quantum':       { base: 380_000, type: 'MPV',     seats: 15 },
  'kia|sorento':          { base: 500_000, type: 'SUV',     seats: 7 },
  'kia|carnival':         { base: 530_000, type: 'MPV',     seats: 8 },
  'hyundai|santa fe':     { base: 520_000, type: 'SUV',     seats: 7 },
  'isuzu|mu-x':           { base: 570_000, type: 'SUV',     seats: 7 },
  'ford|everest':         { base: 620_000, type: 'SUV',     seats: 7 },
  'mitsubishi|outlander': { base: 450_000, type: 'SUV',     seats: 7 },
  'nissan|patrol':        { base: 850_000, type: 'SUV',     seats: 7 },
  'land rover|discovery': { base: 900_000, type: 'SUV',     seats: 7 },
  'volkswagen|touareg':   { base: 750_000, type: 'SUV',     seats: 5 },

  // Bakkies / double-cabs (popular in SA)
  'toyota|hilux':         { base: 500_000, type: 'Bakkie',  seats: 5 },
  'ford|ranger':          { base: 490_000, type: 'Bakkie',  seats: 5 },
  'isuzu|d-max':          { base: 460_000, type: 'Bakkie',  seats: 5 },
  'nissan|navara':        { base: 440_000, type: 'Bakkie',  seats: 5 },
  'volkswagen|amarok':    { base: 510_000, type: 'Bakkie',  seats: 5 },
  'mazda|bt-50':          { base: 420_000, type: 'Bakkie',  seats: 5 },

  // Sedans / hatchbacks
  'toyota|corolla':       { base: 290_000, type: 'Sedan',   seats: 5 },
  'volkswagen|polo':      { base: 250_000, type: 'Hatchback', seats: 5 },
  'volkswagen|golf':      { base: 320_000, type: 'Hatchback', seats: 5 },
  'honda|civic':          { base: 320_000, type: 'Sedan',   seats: 5 },
  'toyota|yaris':         { base: 200_000, type: 'Hatchback', seats: 5 },
  'renault|duster':       { base: 240_000, type: 'SUV',     seats: 5 },
  'suzuki|swift':         { base: 180_000, type: 'Hatchback', seats: 5 },
  'hyundai|i20':          { base: 195_000, type: 'Hatchback', seats: 5 },
  'ford|fiesta':          { base: 190_000, type: 'Hatchback', seats: 5 },
  'ford|focus':           { base: 240_000, type: 'Sedan',   seats: 5 },

  // Luxury / premium
  'bmw|3 series':         { base: 520_000, type: 'Sedan',   seats: 5 },
  'bmw|x5':               { base: 780_000, type: 'SUV',     seats: 7 },
  'mercedes-benz|c-class': { base: 580_000, type: 'Sedan',  seats: 5 },
  'mercedes-benz|gle':    { base: 920_000, type: 'SUV',     seats: 7 },
  'audi|a4':              { base: 490_000, type: 'Sedan',   seats: 5 },
  'audi|q7':              { base: 850_000, type: 'SUV',     seats: 7 },

  // Cross-overs / compact SUVs
  'honda|cr-v':           { base: 460_000, type: 'SUV',     seats: 5 },
  'toyota|rav4':          { base: 500_000, type: 'SUV',     seats: 5 },
  'volkswagen|tiguan':    { base: 480_000, type: 'SUV',     seats: 5 },
  'nissan|x-trail':       { base: 420_000, type: 'SUV',     seats: 7 },
  'hyundai|tucson':       { base: 420_000, type: 'SUV',     seats: 5 },
  'kia|sportage':         { base: 400_000, type: 'SUV',     seats: 5 },
  'mazda|cx-5':           { base: 430_000, type: 'SUV',     seats: 5 },
  'peugeot|3008':         { base: 390_000, type: 'SUV',     seats: 5 },
}

const SA_PROVINCES = [
  'Gauteng', 'Western Cape', 'KwaZulu-Natal', 'Eastern Cape',
  'Limpopo', 'Mpumalanga', 'North West', 'Free State', 'Northern Cape',
]

const SA_CITIES = {
  Gauteng:       ['Johannesburg', 'Pretoria', 'Midrand', 'Sandton', 'Centurion'],
  'Western Cape':['Cape Town', 'Stellenbosch', 'George', 'Paarl'],
  'KwaZulu-Natal':['Durban', 'Pietermaritzburg', 'Richards Bay'],
  'Eastern Cape': ['Port Elizabeth', 'East London', 'Grahamstown'],
  Limpopo:       ['Polokwane', 'Tzaneen', 'Louis Trichardt'],
  Mpumalanga:    ['Nelspruit', 'Witbank', 'Secunda'],
  'North West':  ['Rustenburg', 'Potchefstroom', 'Klerksdorp'],
  'Free State':  ['Bloemfontein', 'Welkom'],
  'Northern Cape':['Kimberley', 'Upington'],
}

const SOURCES = [
  { name: 'AutoTrader',  url: 'https://www.autotrader.co.za' },
  { name: 'Cars.co.za',  url: 'https://www.cars.co.za' },
  { name: 'Gumtree',     url: 'https://www.gumtree.co.za' },
]

/** Seeded pseudo-random (simple LCG) so listings are stable across hot reloads */
function seededRandom(seed) {
  let s = seed
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) & 0xffff_ffff
    return (s >>> 0) / 0xffff_ffff
  }
}

// ── Listing generator ─────────────────────────────────────────────────────────

function toTitleCase(str) {
  return str.replace(/\b\w/g, c => c.toUpperCase())
}

function generateListings() {
  const listings = []
  const rng = seededRandom(42)
  const rand = rng
  const currentYear = new Date().getFullYear()
  let idCounter = 1

  for (const [key, spec] of Object.entries(BASE_MARKET_PRICES)) {
    const [makeRaw, modelRaw] = key.split('|')
    const make  = toTitleCase(makeRaw)
    const model = toTitleCase(modelRaw)

    // Generate 4–8 listings per model
    const count = 4 + Math.floor(rand() * 5)

    for (let i = 0; i < count; i++) {
      const yearOffset = Math.floor(rand() * 6)          // 0–5 years old
      const year = currentYear - yearOffset

      // Annual depreciation ~10 %
      const depreciatedBase = spec.base * Math.pow(0.90, yearOffset)

      // Price variance ±25 %
      const priceVariance = 0.75 + rand() * 0.50
      const price = Math.round((depreciatedBase * priceVariance) / 1_000) * 1_000

      // Expected km for age; actual is ±40 % of expected
      const expectedKm = yearOffset * SA_KM_PER_YEAR
      const mileageVariance = 0.60 + rand() * 0.80
      const mileage = Math.round((expectedKm * mileageVariance) / 1_000) * 1_000

      const source   = SOURCES[Math.floor(rand() * SOURCES.length)]
      const province = SA_PROVINCES[Math.floor(rand() * SA_PROVINCES.length)]
      const cities   = SA_CITIES[province]
      const city     = cities[Math.floor(rand() * cities.length)]

      listings.push({
        id:       idCounter++,
        make,
        model,
        year,
        price,
        mileage,
        type:     spec.type,
        seats:    spec.seats,
        province,
        city,
        source:   source.name,
        sourceUrl:`${source.url}/search?q=${encodeURIComponent(`${make} ${model} ${year}`)}`,
        listedAt: new Date(Date.now() - Math.floor(rand() * 7) * 86_400_000).toISOString(),
      })
    }
  }

  return listings
}

// ── Core agent class ──────────────────────────────────────────────────────────

export class CarSearchAgent {
  constructor() {
    /** @type {ReturnType<generateListings>} */
    this._listings = generateListings()
    this._averages  = this._computeAverages(this._listings)
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Refresh listings (re-fetch from sources).
   * In production this would make live HTTP requests; here it regenerates
   * the deterministic data set.
   */
  refresh() {
    this._listings = generateListings()
    this._averages  = this._computeAverages(this._listings)
    return { refreshed: true, count: this._listings.length }
  }

  /**
   * Return all computed average prices (make / model / year).
   */
  getAverages() {
    return this._averages
  }

  /**
   * Search listings with optional filters.
   *
   * @param {object} [filters]
   * @param {string}  [filters.make]       - Partial case-insensitive make match
   * @param {string}  [filters.model]      - Partial case-insensitive model match
   * @param {number}  [filters.year]       - Exact year
   * @param {number}  [filters.minYear]
   * @param {number}  [filters.maxYear]
   * @param {number}  [filters.maxPrice]
   * @param {number}  [filters.minPrice]
   * @param {number}  [filters.maxMileage]
   * @param {string}  [filters.type]       - Body type: 'SUV', 'Sedan', etc.
   * @param {boolean} [filters.sevenSeater] - When true, only seats >= 7
   * @param {string}  [filters.province]
   * @param {string}  [filters.source]
   * @param {'dealScore'|'price'|'mileage'|'year'} [filters.sortBy]
   * @param {'asc'|'desc'} [filters.sortOrder]
   * @param {boolean} [filters.dealsOnly]  - Only listings below average price
   * @returns {ScoredListing[]}
   */
  search(filters = {}) {
    const {
      make, model, year, minYear, maxYear,
      maxPrice, minPrice, maxMileage,
      type, sevenSeater, province, source,
      sortBy = 'dealScore', sortOrder = 'desc',
      dealsOnly = false,
    } = filters

    let results = this._listings.map(l => this._score(l))

    if (make)        results = results.filter(l => l.make.toLowerCase().includes(make.toLowerCase()))
    if (model)       results = results.filter(l => l.model.toLowerCase().includes(model.toLowerCase()))
    if (year)        results = results.filter(l => l.year === Number(year))
    if (minYear)     results = results.filter(l => l.year >= Number(minYear))
    if (maxYear)     results = results.filter(l => l.year <= Number(maxYear))
    if (minPrice)    results = results.filter(l => l.price >= Number(minPrice))
    if (maxPrice)    results = results.filter(l => l.price <= Number(maxPrice))
    if (maxMileage)  results = results.filter(l => l.mileage <= Number(maxMileage))
    if (type)        results = results.filter(l => l.type.toLowerCase() === type.toLowerCase())
    if (sevenSeater) results = results.filter(l => l.seats >= 7)
    if (province)    results = results.filter(l => l.province.toLowerCase() === province.toLowerCase())
    if (source)      results = results.filter(l => l.source.toLowerCase() === source.toLowerCase())
    if (dealsOnly)   results = results.filter(l => l.isBelowAverage)

    const dir = sortOrder === 'asc' ? 1 : -1
    results.sort((a, b) => {
      const va = a[sortBy] ?? 0
      const vb = b[sortBy] ?? 0
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir
    })

    return results
  }

  /**
   * Get the top N deals (below-average price, best deal score first).
   * Convenience wrapper used by the morning email.
   *
   * @param {object} [opts]
   * @param {number}  [opts.limit=20]
   * @param {boolean} [opts.sevenSeater=false]
   */
  getTopDeals({ limit = 20, sevenSeater = false } = {}) {
    return this.search({ dealsOnly: true, sevenSeater, sortBy: 'dealScore', sortOrder: 'desc' }).slice(0, limit)
  }

  /**
   * Return available distinct values for each filter field (for building UI
   * dropdown options).
   */
  getFilterOptions() {
    return {
      makes:     [...new Set(this._listings.map(l => l.make))].sort(),
      models:    [...new Set(this._listings.map(l => l.model))].sort(),
      types:     [...new Set(this._listings.map(l => l.type))].sort(),
      provinces: [...new Set(this._listings.map(l => l.province))].sort(),
      sources:   [...new Set(this._listings.map(l => l.source))].sort(),
      years:     [...new Set(this._listings.map(l => l.year))].sort((a,b) => b - a),
    }
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Compute average price keyed by `"make|model|year"`.
   * @param {object[]} listings
   */
  _computeAverages(listings) {
    const groups = {}
    for (const l of listings) {
      const key = `${l.make}|${l.model}|${l.year}`
      if (!groups[key]) groups[key] = { total: 0, count: 0 }
      groups[key].total += l.price
      groups[key].count += 1
    }

    const result = {}
    for (const [key, { total, count }] of Object.entries(groups)) {
      const [make, model, year] = key.split('|')
      result[key] = {
        make,
        model,
        year: Number(year),
        averagePrice: Math.round(total / count),
        sampleSize: count,
      }
    }
    return result
  }

  /**
   * Attach deal score and comparison fields to a listing.
   * @param {object} listing
   * @returns {ScoredListing}
   */
  _score(listing) {
    const key = `${listing.make}|${listing.model}|${listing.year}`
    const avg = this._averages[key]

    const averagePrice     = avg ? avg.averagePrice : listing.price
    const priceDiff        = averagePrice - listing.price
    const pricePct         = averagePrice > 0 ? (priceDiff / averagePrice) * 100 : 0
    const isBelowAverage   = pricePct > 0

    // Expected km based on car age
    const currentYear      = new Date().getFullYear()
    const age              = Math.max(0, currentYear - listing.year)
    const expectedMileage  = age * SA_KM_PER_YEAR
    const mileageDiff      = expectedMileage - listing.mileage   // positive = lower than expected
    const mileagePct       = expectedMileage > 0 ? (mileageDiff / expectedMileage) * 100 : 0

    // Price score: 60 pts max — capped at 30 % below average
    const priceScore   = Math.min(60, Math.max(0, pricePct * 2))
    // Mileage score: 40 pts max — capped at 50 % below expected
    const mileageScore = Math.min(40, Math.max(0, mileagePct * 0.8))
    const dealScore    = Math.round(priceScore + mileageScore)

    return {
      ...listing,
      averagePrice,
      priceSavings:    Math.round(priceDiff),
      priceSavingsPct: Math.round(pricePct * 10) / 10,
      expectedMileage,
      mileageDiff:     Math.round(mileageDiff),
      mileagePct:      Math.round(mileagePct * 10) / 10,
      isBelowAverage,
      dealScore,
    }
  }
}

export default CarSearchAgent
