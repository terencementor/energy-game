import { useState } from 'react'
import { GameProvider } from './context/GameContext'
import GameBoard from './components/GameBoard'
import Notifications from './components/Notifications'
import CarSearch from './components/CarSearch'
import EmailConfig from './components/EmailConfig'
import './App.css'

type Tab = 'game' | 'cars' | 'email'

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('game')

  return (
    <GameProvider>
      <div className="app">
        <header>
          <h1>Energy Game</h1>
          <p>Real-time Economy Simulation</p>
        </header>

        <nav className="app-tabs">
          <button
            className={`app-tab ${activeTab === 'game' ? 'active' : ''}`}
            onClick={() => setActiveTab('game')}
          >
            ⚡ Energy Game
          </button>
          <button
            className={`app-tab ${activeTab === 'cars' ? 'active' : ''}`}
            onClick={() => setActiveTab('cars')}
          >
            🚗 Car Deals
          </button>
          <button
            className={`app-tab ${activeTab === 'email' ? 'active' : ''}`}
            onClick={() => setActiveTab('email')}
          >
            📧 Email Report
          </button>
        </nav>

        <div className="tab-content">
          {activeTab === 'game' && (
            <>
              <GameBoard />
              <Notifications />
            </>
          )}
          {activeTab === 'cars'  && <CarSearch />}
          {activeTab === 'email' && <EmailConfig />}
        </div>
      </div>
    </GameProvider>
  )
}

export default App
