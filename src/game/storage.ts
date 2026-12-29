import { openDB } from 'idb'
import type { GameState } from './state'

const DATABASE_NAME = 'donnerclan-spielstand'
const STORE_NAME = 'spielstand'
const SAVE_KEY = 'aktueller-spielstand'

const database = openDB(DATABASE_NAME, 1, {
  upgrade(db) {
    db.createObjectStore(STORE_NAME)
  },
})

export async function loadGameState(): Promise<GameState | undefined> {
  const db = await database
  return db.get(STORE_NAME, SAVE_KEY) as Promise<GameState | undefined>
}

export async function saveGameState(state: GameState): Promise<void> {
  const db = await database
  await db.put(STORE_NAME, state, SAVE_KEY)
}
