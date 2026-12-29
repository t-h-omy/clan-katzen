import { useEffect, useRef, useState } from 'react'
import Phaser from 'phaser'
import { ForestScene, type GameCommand } from './game/ForestScene'
import {
  getSeason,
  getTutorialProgress,
  INITIAL_GAME_STATE,
  type GameState,
} from './game/state'
import { loadGameState, saveGameState } from './game/storage'
import './App.css'

const tutorialTasks = [
  { title: 'Lerne deine Mentorin kennen', done: (state: GameState) => state.mentorMet },
  { title: 'Fange eine Maus für den Clan', done: (state: GameState) => state.preyCaught > 0 },
  { title: 'Sichere eine Clangrenze', done: (state: GameState) => state.boundarySecured },
  { title: 'Bringe die Beute ins Lager', done: (state: GameState) => state.preyDelivered > 0 },
]

function App() {
  const gameHost = useRef<HTMLDivElement>(null)
  const scene = useRef<ForestScene | null>(null)
  const [gameState, setGameState] = useState<GameState>(INITIAL_GAME_STATE)
  const [isReady, setIsReady] = useState(false)
  const [message, setMessage] = useState('Folge Eichenblick in den Wald. Deine Geschichte beginnt hier.')
  const [saveError, setSaveError] = useState(false)

  useEffect(() => {
    let active = true
    loadGameState()
      .then((savedState) => {
        if (active) {
          setGameState(savedState ?? INITIAL_GAME_STATE)
          setIsReady(true)
        }
      })
      .catch(() => {
        if (active) {
          setMessage('Der lokale Spielstand ist nicht erreichbar. Du kannst trotzdem losziehen.')
          setIsReady(true)
        }
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isReady || !gameHost.current) return

    const forest = new ForestScene(gameState, (nextState, nextMessage) => {
      setGameState(nextState)
      setMessage(nextMessage)
      saveGameState(nextState).then(() => setSaveError(false)).catch(() => setSaveError(true))
    })
    scene.current = forest
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: gameHost.current,
      width: 960,
      height: 560,
      backgroundColor: '#78956a',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [forest],
      render: { antialias: true, pixelArt: false },
    })

    return () => {
      scene.current = null
      game.destroy(true)
    }
  }, [isReady])

  const sendCommand = (command: GameCommand) => scene.current?.events.emit('game-command', command)
  const progress = getTutorialProgress(gameState)
  const season = getSeason(gameState.day)

  return (
    <main className="game-shell">
      <header className="masthead">
        <div className="brand-mark" aria-hidden="true">✦</div>
        <div>
          <p className="eyebrow">Ein Waldabenteuer</p>
          <h1>Das Herz des DonnerClans</h1>
        </div>
        <div className="season-badge">
          <span className="season-dot" />
          {season} · Tag {gameState.day}
        </div>
      </header>

      <section className="game-layout" aria-label="Spielbereich">
        <div className="forest-column">
          <div className="game-frame">
            {!isReady && <div className="loading-screen">Der Wald erwacht …</div>}
            <div className="game-host" ref={gameHost} />
          </div>
          <div className="game-caption">
            <span className="location-pin" aria-hidden="true">⌖</span>
            <span>DonnerClan-Territorium</span>
            <span className="caption-divider">·</span>
            <span>Der Wald ist voller Leben</span>
          </div>
          <div className="touch-controls" aria-label="Bewegungssteuerung">
            <button type="button" className="control-up" aria-label="Nach Norden gehen" onClick={() => sendCommand({ type: 'step', dx: 0, dy: -1 })}>↑</button>
            <button type="button" className="control-left" aria-label="Nach Westen gehen" onClick={() => sendCommand({ type: 'step', dx: -1, dy: 0 })}>←</button>
            <button type="button" className="control-down" aria-label="Nach Süden gehen" onClick={() => sendCommand({ type: 'step', dx: 0, dy: 1 })}>↓</button>
            <button type="button" className="control-right" aria-label="Nach Osten gehen" onClick={() => sendCommand({ type: 'step', dx: 1, dy: 0 })}>→</button>
            <button type="button" className="interact-button" onClick={() => sendCommand({ type: 'interact' })}>
              <span className="keycap">E</span> Interagieren
            </button>
          </div>
          <p className="control-hint">Bewege dich mit <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> oder den Pfeiltasten · <kbd>E</kbd> zum Interagieren</p>
        </div>

        <aside className="side-panel">
          <div className="panel-heading">
            <span className="panel-kicker">DEIN ERSTER TAG</span>
            <span className="progress-count">{progress.completed}/{progress.total}</span>
          </div>
          <h2>Ein Pfad im Wald</h2>
          <p className="panel-intro">Eichenblick zeigt dir, wie du deinem Clan helfen kannst.</p>
          <ol className="task-list">
            {tutorialTasks.map((task) => {
              const complete = task.done(gameState)
              return (
                <li className={complete ? 'task complete' : 'task'} key={task.title}>
                  <span className="task-check" aria-hidden="true">{complete ? '✓' : ''}</span>
                  <span>{task.title}</span>
                </li>
              )
            })}
          </ol>
          <div className="clan-card">
            <div className="clan-card-top">
              <span className="clan-emblem" aria-hidden="true">✧</span>
              <span>Dein Clan braucht dich</span>
            </div>
            <div className="stat-row">
              <span>Frischbeute im Lager</span>
              <strong>{gameState.preyCaught - gameState.preyDelivered}</strong>
            </div>
            <div className="stat-row">
              <span>Vertrauen von Eichenblick</span>
              <strong>{gameState.mentorTrust}/2</strong>
            </div>
          </div>
          <div className="mentor-note" aria-live="polite">
            <span className="mentor-avatar" aria-hidden="true">E</span>
            <div>
              <span className="mentor-name">Eichenblick sagt</span>
              <p>{message}</p>
            </div>
          </div>
          <div className="memory-note">
            <span aria-hidden="true">✧</span>
            {gameState.memories.length > 0
              ? `Erinnerung: ${gameState.memories[gameState.memories.length - 1]}`
              : 'Deine ersten Erinnerungen warten auf dich.'}
          </div>
          <p className={saveError ? 'save-status save-error' : 'save-status'} role="status">
            {saveError ? 'Spielstand konnte nicht gespeichert werden.' : 'Spielstand wird lokal auf diesem Gerät gespeichert.'}
          </p>
        </aside>
      </section>

      <footer className="page-footer">
        <span>Einzelspieler · Offline spielbar · Keine Werbung</span>
        <span>Ein kleines Abenteuer beginnt mit einem Pfotenschritt.</span>
      </footer>
    </main>
  )
}

export default App
