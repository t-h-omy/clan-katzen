import Phaser from 'phaser'
import {
  completeActivity,
  getSeason,
  type Activity,
  type GameState,
  type Season,
} from './state'

export type GameCommand =
  | { type: 'step'; dx: number; dy: number }
  | { type: 'interact' }

type StateChanged = (state: GameState, message: string) => void

const SEASON_COLORS: Record<Season, { ground: number; leaves: number }> = {
  Blattfrische: { ground: 0x82976f, leaves: 0x496b43 },
  Blattgrüne: { ground: 0x799269, leaves: 0x38633d },
  Blattfall: { ground: 0x9b8967, leaves: 0x956b3c },
  Blattleere: { ground: 0xa2a799, leaves: 0x74877a },
}

const ACTIONS: { activity: Activity; x: number; y: number; range: number }[] = [
  { activity: 'mentor', x: 190, y: 380, range: 74 },
  { activity: 'hunt', x: 450, y: 305, range: 82 },
  { activity: 'boundary', x: 830, y: 160, range: 76 },
  { activity: 'deliver', x: 125, y: 425, range: 78 },
  { activity: 'rest', x: 125, y: 425, range: 78 },
]

export class ForestScene extends Phaser.Scene {
  private state: GameState
  private onStateChanged: StateChanged
  private player!: Phaser.GameObjects.Container
  private prey!: Phaser.GameObjects.Container
  private ground!: Phaser.GameObjects.Rectangle
  private foliage: Phaser.GameObjects.Arc[] = []
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys
  private keys!: Record<'up' | 'left' | 'down' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>
  private interactKey!: Phaser.Input.Keyboard.Key

  constructor(initialState: GameState, onStateChanged: StateChanged) {
    super({ key: 'forest' })
    this.state = initialState
    this.onStateChanged = onStateChanged
  }

  create() {
    const palette = SEASON_COLORS[getSeason(this.state.day)]
    this.ground = this.add.rectangle(480, 280, 960, 560, palette.ground).setDepth(-10)
    this.drawTrail()
    this.drawCamp()
    this.drawTrees(palette.leaves)
    this.drawBoundary()
    this.drawMentor()
    this.drawPrey()
    this.player = this.drawCat(240, 360, 0x88735b, 0xe7d8b8).setDepth(4)
    this.prey.setVisible(!this.state.hasHuntedToday)
    this.game.canvas.setAttribute('aria-label', 'Waldlichtung mit deiner Katze, Eichenblick und den Clangrenzen')
    this.setupInput()
    this.events.on('game-command', this.handleCommand, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off('game-command', this.handleCommand, this)
    })
  }

  update(_time: number, delta: number) {
    if (!this.player || !this.cursors || !this.keys || !this.interactKey) return

    const horizontal =
      Number(this.cursors.right.isDown || this.keys.right.isDown || this.keys.d.isDown) -
      Number(this.cursors.left.isDown || this.keys.left.isDown || this.keys.a.isDown)
    const vertical =
      Number(this.cursors.down.isDown || this.keys.down.isDown || this.keys.s.isDown) -
      Number(this.cursors.up.isDown || this.keys.up.isDown || this.keys.w.isDown)
    const length = Math.hypot(horizontal, vertical)

    if (length > 0) {
      const step = (185 * delta) / 1000 / length
      this.movePlayer(horizontal * step, vertical * step)
    }

    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) this.interact()
  }

  private setupInput() {
    const keyboard = this.input.keyboard
    if (!keyboard) return

    this.cursors = keyboard.createCursorKeys()
    this.keys = {
      up: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      left: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      down: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      right: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      w: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    }
    this.interactKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E)
  }

  private handleCommand(command: GameCommand) {
    if (command.type === 'step') {
      const length = Math.hypot(command.dx, command.dy) || 1
      this.movePlayer((command.dx / length) * 42, (command.dy / length) * 42)
    } else {
      this.interact()
    }
  }

  private movePlayer(dx: number, dy: number) {
    this.player.setPosition(
      Phaser.Math.Clamp(this.player.x + dx, 48, 912),
      Phaser.Math.Clamp(this.player.y + dy, 66, 506),
    )
  }

  private interact() {
    const action = ACTIONS
      .filter(({ activity }) => this.isAvailable(activity))
      .map((candidate) => ({
        ...candidate,
        distance: Phaser.Math.Distance.Between(this.player.x, this.player.y, candidate.x, candidate.y),
      }))
      .filter((candidate) => candidate.distance <= candidate.range)
      .sort((a, b) => a.distance - b.distance)[0]

    if (!action) {
      this.onStateChanged(this.state, 'Erkunde den Wald und folge den Spuren zu deiner nächsten Aufgabe.')
      return
    }

    const messages: Record<Activity, string> = {
      mentor: 'Eichenblick lächelt. „Gute Ohren und leise Pfoten — so beginnt jede Jagd.“',
      hunt: 'Du schleichst dich an und fängst eine Maus. Eine gute Beute für deinen Clan!',
      boundary: 'Der fremde Geruch ist verblasst. Du hast die Grenze aufmerksam geprüft.',
      deliver: 'Du legst die Maus zum Frischbeutehaufen. Dein Clan kann sich auf dich verlassen.',
      rest: 'Im Bau wird es still. Ein neuer Morgen und ein neuer Tag im Wald beginnen.',
    }
    const nextState = completeActivity(this.state, action.activity)
    if (nextState === this.state) return

    this.state = nextState
    this.prey.setVisible(!this.state.hasHuntedToday)
    const palette = SEASON_COLORS[getSeason(this.state.day)]
    this.ground.setFillStyle(palette.ground)
    this.foliage.forEach((leaf) => leaf.setFillStyle(palette.leaves))
    this.onStateChanged(this.state, messages[action.activity])
  }

  private isAvailable(activity: Activity) {
    switch (activity) {
      case 'mentor':
        return !this.state.mentorMet
      case 'hunt':
        return !this.state.hasHuntedToday
      case 'boundary':
        return !this.state.boundaryCheckedToday
      case 'deliver':
        return this.state.hasHuntedToday && !this.state.hasDeliveredToday
      case 'rest':
        return this.state.hasDeliveredToday
    }
  }

  private drawTrail() {
    const trail = this.add.graphics().setDepth(-5)
    trail.lineStyle(82, 0xcbbd8c, 0.9)
    trail.beginPath()
    trail.moveTo(125, 425)
    trail.lineTo(265, 380)
    trail.lineTo(450, 305)
    trail.lineTo(635, 245)
    trail.lineTo(830, 160)
    trail.strokePath()
    trail.lineStyle(3, 0xe0d4ad, 0.65)
    trail.beginPath()
    trail.moveTo(125, 425)
    trail.lineTo(265, 380)
    trail.lineTo(450, 305)
    trail.lineTo(635, 245)
    trail.lineTo(830, 160)
    trail.strokePath()
  }

  private drawCamp() {
    this.add.ellipse(125, 425, 126, 78, 0x667451).setDepth(-1)
    this.add.ellipse(125, 425, 100, 54, 0xb5a478).setDepth(0)
    this.add.triangle(125, 401, 90, 438, 160, 438, 0x795b43).setDepth(1)
    this.add.rectangle(125, 436, 50, 25, 0xd0b990).setDepth(2)
    this.add.text(125, 468, 'Lager', this.labelStyle()).setOrigin(0.5).setDepth(5)
    this.add.circle(82, 408, 9, 0xb75938).setDepth(3)
    this.add.circle(101, 414, 8, 0xb75938).setDepth(3)
    this.add.text(95, 393, 'Frischbeute', this.smallLabelStyle()).setOrigin(0.5).setDepth(5)
  }

  private drawTrees(leafColor: number) {
    const trees = [
      [52, 94, 31], [135, 120, 25], [303, 95, 32], [410, 120, 23],
      [575, 90, 30], [703, 111, 23], [919, 94, 32], [80, 264, 28],
      [372, 210, 25], [585, 380, 28], [752, 380, 34], [910, 314, 28],
      [350, 492, 31], [483, 480, 24], [674, 493, 30], [870, 470, 31],
    ]

    for (const [x, y, radius] of trees) {
      this.add.ellipse(x, y + radius * 0.7, radius * 1.5, radius * 0.55, 0x59644b).setDepth(0)
      this.add.rectangle(x, y + radius * 0.35, radius * 0.34, radius * 1.5, 0x70563b).setDepth(1)
      const leaves = this.add.circle(x, y, radius, leafColor).setDepth(2)
      this.foliage.push(leaves)
      this.add.circle(x - radius * 0.32, y - radius * 0.2, radius * 0.43, leafColor).setDepth(2)
    }
  }

  private drawBoundary() {
    this.add.circle(830, 160, 37, 0x596e4a, 0.45).setDepth(0)
    this.add.circle(830, 160, 26, 0xd6c778, 0.78).setDepth(1)
    this.add.circle(830, 160, 14, 0x809262).setDepth(2)
    this.add.text(830, 112, 'Clangrenze', this.labelStyle()).setOrigin(0.5).setDepth(5)
    this.add.text(830, 160, '⌁', { fontFamily: 'Georgia, serif', fontSize: '30px', color: '#f5efcc' }).setOrigin(0.5).setDepth(3)
  }

  private drawMentor() {
    this.add.ellipse(190, 393, 82, 42, 0x697850).setDepth(0)
    this.drawCat(190, 380, 0x5c5148, 0xc4b89f).setDepth(3)
    this.add.text(190, 345, 'Eichenblick', this.labelStyle()).setOrigin(0.5).setDepth(5)
  }

  private drawPrey() {
    this.prey = this.add.container(450, 305).setDepth(3)
    this.prey.add(this.add.ellipse(0, 0, 30, 18, 0x9d6943))
    this.prey.add(this.add.circle(-8, -8, 6, 0xad7950))
    this.prey.add(this.add.circle(-10, -9, 2, 0x342820))
    this.prey.add(this.add.line(9, 3, 0, 0, 19, 9, 0xad7950).setLineWidth(2))
    this.add.text(450, 277, 'Maus', this.smallLabelStyle()).setOrigin(0.5).setDepth(5)
  }

  private drawCat(x: number, y: number, fur: number, markings: number) {
    const cat = this.add.container(x, y)
    const tail = this.add.graphics()
    tail.lineStyle(8, fur, 1)
    tail.beginPath()
    tail.moveTo(-10, 4)
    tail.lineTo(-24, 10)
    tail.lineTo(-28, 4)
    tail.strokePath()
    cat.add(tail)
    cat.add(this.add.ellipse(0, 7, 42, 27, fur))
    cat.add(this.add.ellipse(16, -9, 29, 27, fur))
    cat.add(this.add.triangle(7, -22, -1, -8, 10, -8, fur))
    cat.add(this.add.triangle(25, -22, 16, -8, 28, -8, fur))
    cat.add(this.add.ellipse(20, -8, 3, 5, markings))
    cat.add(this.add.ellipse(28, -8, 3, 5, markings))
    cat.add(this.add.ellipse(24, 0, 8, 5, markings))
    cat.add(this.add.ellipse(-4, 6, 13, 5, markings, 0.55))
    return cat
  }

  private labelStyle(): Phaser.Types.GameObjects.Text.TextStyle {
    return { fontFamily: 'Georgia, serif', fontSize: '16px', color: '#fff8e8', stroke: '#3d4937', strokeThickness: 4 }
  }

  private smallLabelStyle(): Phaser.Types.GameObjects.Text.TextStyle {
    return { fontFamily: 'Georgia, serif', fontSize: '13px', color: '#fff8e8', stroke: '#3d4937', strokeThickness: 3 }
  }
}
