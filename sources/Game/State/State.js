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
        this.level = 1
        this.zenMode = false
        this.hudHidden = false
        this.paused = false
        this.muted = false
        this.soundMode = 'greenNoise'
        this.soundModes = SOUND_MODES
        this.currentMissionIndex = 0
        this.flowTimer = 0
        this.lastToast = null
        this.missionsCompletedTotal = 0

        // Ambience / whimsy state
        this.dailySeed = this._computeDailySeed()
        this.moodPreset = 'deep' // 'dreamy' | 'quiet' | 'deep'
        this.photoMode = false
        this.activeHaiku = null
        this.activeLandmark = null
        this.melodyNotes = 0
        this.raining = false
        this.wish = null

        this.missions = this._buildMissions(1)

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
        e.on('pauseDown',      () =>
        {
            // Esc always exits photo mode first; otherwise toggle pause normally
            if(this.photoMode) this.togglePhotoMode()
            else this.paused = !this.paused
        })
        e.on('photoModeDown',  () => { this.togglePhotoMode() })
        e.on('moodCycleDown',  () => { this.cycleMood() })
    }

    _computeDailySeed()
    {
        const d = new Date()
        return ((d.getFullYear() * 10000) + ((d.getMonth() + 1) * 100) + d.getDate()) >>> 0
    }

    cycleMood()
    {
        const order = ['deep', 'dreamy', 'quiet']
        const idx = order.indexOf(this.moodPreset)
        this.moodPreset = order[(idx + 1) % order.length]
        this.lastToast = { kind: 'mood', text: `Mood: ${this.moodPreset}`, age: 0, life: 2.5 }
    }

    togglePhotoMode()
    {
        if(!this.photoMode)
        {
            // Entering photo mode — freeze the world, but remember prior pause state
            this._prevPaused = this.paused
            this.photoMode = true
            this.paused = true
        }
        else
        {
            // Exiting — restore whatever pause state the user had before
            this.photoMode = false
            this.paused = !!this._prevPaused
            this._prevPaused = false
        }
    }

    // ---------- Levels ----------
    // Level N requires xpForLevel(N) total score. Curve: 500, 1200, 2100, 3200, ...
    xpForLevel(n)
    {
        if(n <= 1) return 0
        return 500 * (n - 1) + 100 * (n - 1) * (n - 2)
    }

    levelInfo()
    {
        const lvl = this.level
        const cur = this.xpForLevel(lvl)
        const next = this.xpForLevel(lvl + 1)
        const pct = (this.score - cur) / Math.max(1, (next - cur))
        return { level: lvl, current: cur, next, progress: Math.max(0, Math.min(1, pct)) }
    }

    addScore(amount)
    {
        this.score += amount
        // Level-ups
        while(this.score >= this.xpForLevel(this.level + 1))
        {
            this.level += 1
            this.lastToast = { kind: 'levelup', text: `Level ${this.level}! ✦`, age: 0, life: 4.0 }
        }
    }

    _buildMissions(cycle)
    {
        // Each cycle scales targets and rewards a little so progression feels meaningful
        const k = cycle
        return [
            { id: 'seed_puffs', title: `Blow away ${10 * k} seed puffs`, progress: 0, target: 10 * k, reward: 100 * k, complete: false },
            { id: 'flowers',    title: `Wake up ${5 * k} dandelions`,    progress: 0, target: 5  * k, reward: 150 * k, complete: false },
            { id: 'sparkle',    title: 'Make the meadow sparkle',        progress: 0, target: 100 * k, reward: 200 * k, complete: false },
        ]
    }

    resetMissions()
    {
        this.score = 0
        this.flowTimer = 0
        this.currentMissionIndex = 0
        this.allMissionsDone = false
        this.lastToast = null
        for(const m of this.missions)
        {
            m.progress = 0
            m.complete = false
        }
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
            this.missionsCompletedTotal += 1
            this.addScore(mission.reward)
            this.lastToast = { kind: 'mission', text: `${mission.title} ✓  +${mission.reward}`, age: 0, life: 3.5 }
            this._advanceMission()
        }
    }

    _advanceMission()
    {
        const nextIdx = this.missions.findIndex(m => !m.complete)
        if(nextIdx === -1)
        {
            // All missions complete — celebrate, then start a harder cycle
            const cycle = Math.floor(this.missionsCompletedTotal / 3) + 1
            this.lastToast = { kind: 'finale', text: 'The meadow feels lighter — new missions ahead.', age: 0, life: 5.0 }
            this.missions = this._buildMissions(cycle)
            this.currentMissionIndex = 0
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
