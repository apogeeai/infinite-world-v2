import Time from './Time.js'
import Controls from './Controls.js'
import Viewport from './Viewport.js'
import DayCycle from './DayCycle.js'
import Sun from './Sun.js'
import Player from './Player.js'
import Terrains from './Terrains.js'
import Chunks from './Chunks.js'

const SOUND_MODES = ['greenNoise', 'wind', 'leaves', 'ocean', 'crickets']

export default class State
{
    static instance

    static getInstance()
    {
        return State.instance
    }

    constructor()
    {
        if(State.instance)
            return State.instance

        State.instance = this

        // Cozy game state — created BEFORE subsystems so Player.update can read them safely
        this.score = 0
        this.zenMode = false
        this.hudHidden = false
        this.paused = false
        this.muted = false
        this.soundMode = 'greenNoise'
        this.soundModes = SOUND_MODES
        this.currentMissionIndex = 0
        this.flowTimer = 0
        this.lastToast = null

        this.missions = [
            { id: 'seed_puffs', title: 'Blow away 10 seed puffs', progress: 0, target: 10, reward: 100, complete: false },
            { id: 'flowers',    title: 'Wake up 5 flowers',       progress: 0, target: 5,  reward: 150, complete: false },
            { id: 'sparkle',    title: 'Make the meadow sparkle', progress: 0, target: 100, reward: 200, complete: false },
        ]
        this.allMissionsDone = false

        this.time = new Time()
        this.controls = new Controls()
        this.viewport = new Viewport()
        this.day = new DayCycle()
        this.sun = new Sun()
        this.player = new Player()
        this.terrains = new Terrains()
        this.chunks = new Chunks()

        this._wireUiKeys()
    }

    _wireUiKeys()
    {
        const e = this.controls.events
        e.on('hudToggleDown',  () => { this.hudHidden = !this.hudHidden })
        e.on('zenToggleDown',  () => { this.zenMode = !this.zenMode })
        e.on('muteToggleDown', () => { this.muted = !this.muted })
        e.on('pauseDown',      () => { this.paused = !this.paused })
    }

    addScore(amount)
    {
        this.score += amount
    }

    setSoundMode(mode)
    {
        if(mode === 'mute')
        {
            this.muted = true
            return
        }
        if(SOUND_MODES.includes(mode))
        {
            this.muted = false
            this.soundMode = mode
        }
    }

    addMissionProgress(id, amount)
    {
        // Missions cycle — only the current mission accepts progress
        const mission = this.currentMission()
        if(!mission || mission.id !== id || mission.complete) return

        mission.progress = Math.min(mission.target, mission.progress + amount)
        if(mission.progress >= mission.target)
        {
            mission.complete = true
            this.score += mission.reward
            this.lastToast = { kind: 'mission', text: `${mission.title} ✓`, age: 0, life: 3.5 }
            this._advanceMission()
        }
    }

    _advanceMission()
    {
        // Find next incomplete mission
        const nextIdx = this.missions.findIndex(m => !m.complete)
        if(nextIdx === -1)
        {
            this.allMissionsDone = true
            this.lastToast = { kind: 'finale', text: 'The meadow feels lighter.', age: 0, life: 5.0 }
            return
        }
        this.currentMissionIndex = nextIdx
    }

    currentMission()
    {
        return this.missions[this.currentMissionIndex] || null
    }

    resize()
    {
        this.viewport.resize()
    }

    update()
    {
        this.time.update()
        this.controls.update()

        // Toast lifetime
        if(this.lastToast)
        {
            this.lastToast.age += this.time.delta
            if(this.lastToast.age > this.lastToast.life)
                this.lastToast = null
        }

        if(this.paused)
            return

        this.day.update()
        this.sun.update()
        this.player.update()
        this.chunks.update()

        // Flow combo — graceful sustained motion grants a tiny score trickle
        const horizSpeed = Math.hypot(this.player.velocity[0], this.player.velocity[2])
        if(horizSpeed > 1)
            this.flowTimer += this.time.delta
        else
            this.flowTimer = Math.max(0, this.flowTimer - this.time.delta * 2)

        if(this.flowTimer > 5)
            this.score += this.time.delta * 2
    }
}
