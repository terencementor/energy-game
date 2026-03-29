import React, { useState, useEffect } from 'react'
import './CarSearch.css'

const API_URL = '/api'

interface CarListing {
  id: number
  make: string
  model: string
  year: number
  price: number
  mileage: number
  type: string
  seats: number
  province: string
  city: string
  source: string
  sourceUrl: string
  listedAt: string
  averagePrice: number
  priceSavings: number
  priceSavingsPct: number
  expectedMileage: number
  mileageDiff: number
  mileagePct: number
  isBelowAverage: boolean
  dealScore: number
}

interface FilterOptions {
  makes: string[]
  models: string[]
  types: string[]
  provinces: string[]
  sources: string[]
  years: number[]
}

interface SearchFilters {
  make: string
  model: string
  minYear: string
  maxYear: string
  minPrice: string
  maxPrice: string
  maxMileage: string
  type: string
  sevenSeater: boolean
  province: string
  source: string
  sortBy: string
  sortOrder: string
  dealsOnly: boolean
}

const DEFAULT_FILTERS: SearchFilters = {
  make: '',
  model: '',
  minYear: '',
  maxYear: '',
  minPrice: '',
  maxPrice: '',
  maxMileage: '',
  type: '',
  sevenSeater: false,
  province: '',
  source: '',
  sortBy: 'dealScore',
  sortOrder: 'desc',
  dealsOnly: false,
}

function zarFormat(n: number) {
  return `R${Number(n).toLocaleString('en-ZA')}`
}

function dealBadge(score: number): { label: string; cls: string } {
  if (score >= 70) return { label: '🔥 Hot Deal',   cls: 'badge-hot' }
  if (score >= 45) return { label: '⭐ Good Deal',  cls: 'badge-good' }
  return                  { label: '✅ Fair Price',  cls: 'badge-fair' }
}

const CarSearch: React.FC = () => {
  const [filters, setFilters]   = useState<SearchFilters>(DEFAULT_FILTERS)
  const [options, setOptions]   = useState<FilterOptions | null>(null)
  const [listings, setListings] = useState<CarListing[]>([])
  const [total, setTotal]       = useState(0)
  const [loading, setLoading]   = useState(false)
  const [searched, setSearched] = useState(false)

  // Load filter dropdown options once on mount
  useEffect(() => {
    fetch(`${API_URL}/cars/options`)
      .then(r => r.json())
      .then(setOptions)
      .catch(console.error)
  }, [])

  const runSearch = async (f: SearchFilters) => {
    setLoading(true)
    setSearched(true)
    try {
      const params = new URLSearchParams()
      if (f.make)        params.set('make',        f.make)
      if (f.model)       params.set('model',       f.model)
      if (f.minYear)     params.set('minYear',     f.minYear)
      if (f.maxYear)     params.set('maxYear',     f.maxYear)
      if (f.minPrice)    params.set('minPrice',    f.minPrice)
      if (f.maxPrice)    params.set('maxPrice',    f.maxPrice)
      if (f.maxMileage)  params.set('maxMileage',  f.maxMileage)
      if (f.type)        params.set('type',        f.type)
      if (f.sevenSeater) params.set('sevenSeater', 'true')
      if (f.province)    params.set('province',    f.province)
      if (f.source)      params.set('source',      f.source)
      if (f.dealsOnly)   params.set('dealsOnly',   'true')
      params.set('sortBy',    f.sortBy)
      params.set('sortOrder', f.sortOrder)

      const res  = await fetch(`${API_URL}/cars/search?${params}`)
      const data = await res.json()
      setListings(data.listings)
      setTotal(data.count)
    } catch (err) {
      console.error('Car search failed:', err)
    } finally {
      setLoading(false)
    }
  }

  // Run default search (top deals) on first render
  useEffect(() => { runSearch(DEFAULT_FILTERS) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function handleChange(field: keyof SearchFilters, value: string | boolean) {
    setFilters(prev => ({ ...prev, [field]: value }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    runSearch(filters)
  }

  function handleReset() {
    setFilters(DEFAULT_FILTERS)
    runSearch(DEFAULT_FILTERS)
  }

  return (
    <div className="car-search">
      <div className="car-search-header">
        <h2>🚗 SA Second-Hand Car Deals</h2>
        <p>Prices sourced from AutoTrader, Cars.co.za and Gumtree South Africa. Deal Score = price savings + low mileage.</p>
      </div>

      {/* ── Filter panel ── */}
      <form className="car-filters" onSubmit={handleSubmit}>
        <div className="filters-grid">

          <div className="filter-group">
            <label>Make</label>
            <select value={filters.make} onChange={e => handleChange('make', e.target.value)}>
              <option value="">All makes</option>
              {options?.makes.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Model</label>
            <input
              type="text"
              placeholder="e.g. Fortuner"
              value={filters.model}
              onChange={e => handleChange('model', e.target.value)}
            />
          </div>

          <div className="filter-group">
            <label>Year (from)</label>
            <select value={filters.minYear} onChange={e => handleChange('minYear', e.target.value)}>
              <option value="">Any</option>
              {options?.years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Year (to)</label>
            <select value={filters.maxYear} onChange={e => handleChange('maxYear', e.target.value)}>
              <option value="">Any</option>
              {options?.years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Max Price (ZAR)</label>
            <input
              type="number"
              placeholder="e.g. 500000"
              value={filters.maxPrice}
              onChange={e => handleChange('maxPrice', e.target.value)}
            />
          </div>

          <div className="filter-group">
            <label>Max Mileage (km)</label>
            <input
              type="number"
              placeholder="e.g. 100000"
              value={filters.maxMileage}
              onChange={e => handleChange('maxMileage', e.target.value)}
            />
          </div>

          <div className="filter-group">
            <label>Body Type</label>
            <select value={filters.type} onChange={e => handleChange('type', e.target.value)}>
              <option value="">All types</option>
              {options?.types.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Province</label>
            <select value={filters.province} onChange={e => handleChange('province', e.target.value)}>
              <option value="">All provinces</option>
              {options?.provinces.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Source</label>
            <select value={filters.source} onChange={e => handleChange('source', e.target.value)}>
              <option value="">All sources</option>
              {options?.sources.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Sort By</label>
            <select value={filters.sortBy} onChange={e => handleChange('sortBy', e.target.value)}>
              <option value="dealScore">Deal Score</option>
              <option value="price">Price</option>
              <option value="mileage">Mileage</option>
              <option value="year">Year</option>
            </select>
          </div>

        </div>

        {/* Toggle row */}
        <div className="filter-toggles">
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={filters.sevenSeater}
              onChange={e => handleChange('sevenSeater', e.target.checked)}
            />
            <span className="toggle-chip">🪑 7-Seater vehicles only</span>
          </label>

          <label className="toggle-label">
            <input
              type="checkbox"
              checked={filters.dealsOnly}
              onChange={e => handleChange('dealsOnly', e.target.checked)}
            />
            <span className="toggle-chip">🏷️ Below-average prices only</span>
          </label>

          <label className="toggle-label">
            <input
              type="checkbox"
              checked={filters.sortOrder === 'asc'}
              onChange={e => handleChange('sortOrder', e.target.checked ? 'asc' : 'desc')}
            />
            <span className="toggle-chip">↑ Ascending order</span>
          </label>
        </div>

        <div className="filter-actions">
          <button type="submit" className="btn-search" disabled={loading}>
            {loading ? 'Searching…' : '🔍 Search'}
          </button>
          <button type="button" className="btn-reset" onClick={handleReset}>
            ✕ Reset
          </button>
        </div>
      </form>

      {/* ── Results ── */}
      {searched && (
        <div className="car-results">
          <div className="results-header">
            <span className="results-count">{total} listing{total !== 1 ? 's' : ''} found</span>
            {filters.sevenSeater && <span className="filter-pill">🪑 7-Seater</span>}
            {filters.dealsOnly   && <span className="filter-pill">🏷️ Deals only</span>}
          </div>

          {listings.length === 0 && !loading && (
            <p className="no-results">No listings match your filters.</p>
          )}

          <div className="listings-table-wrap">
            {listings.length > 0 && (
              <table className="listings-table">
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Price</th>
                    <th>Market Avg</th>
                    <th>Savings</th>
                    <th>Mileage</th>
                    <th>Location</th>
                    <th>Deal Score</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map(car => {
                    const badge = dealBadge(car.dealScore)
                    return (
                      <tr key={car.id} className={car.isBelowAverage ? 'row-deal' : ''}>
                        <td>
                          <div className="car-name">
                            <strong>{car.year} {car.make} {car.model}</strong>
                            <span className="car-meta">
                              {car.type}
                              {car.seats >= 7 && <span className="seven-seat-badge">🪑 {car.seats}-seat</span>}
                            </span>
                          </div>
                        </td>
                        <td className="price-cell">{zarFormat(car.price)}</td>
                        <td className="avg-cell">{zarFormat(car.averagePrice)}</td>
                        <td>
                          {car.isBelowAverage ? (
                            <span className="saving">▼ {zarFormat(Math.abs(car.priceSavings))} ({Math.abs(car.priceSavingsPct)}%)</span>
                          ) : (
                            <span className="above-avg">▲ {zarFormat(Math.abs(car.priceSavings))}</span>
                          )}
                        </td>
                        <td>
                          <div className="mileage-cell">
                            <span>{car.mileage.toLocaleString('en-ZA')} km</span>
                            {car.mileagePct > 0 && (
                              <span className="low-mileage">↓ {car.mileagePct}% vs expected</span>
                            )}
                          </div>
                        </td>
                        <td className="location-cell">{car.city}, {car.province}</td>
                        <td>
                          <span className={`deal-badge ${badge.cls}`}>
                            {badge.label}<br />
                            <small>{car.dealScore}/100</small>
                          </span>
                        </td>
                        <td>
                          <a href={car.sourceUrl} target="_blank" rel="noopener noreferrer" className="source-link">
                            {car.source}
                          </a>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default CarSearch
