import Game from '@/Game.js'
import State from '@/State/State.js'
import Debug from '@/Debug/Debug.js'

export default class DayCycle
{
    constructor()
    {
        this.game = Game.getInstance()
        this.state = State.getInstance()
        this.debug = Debug.getInstance()

        // Always-night world: progress is locked to midnight so the moon sits overhead
        this.autoUpdate = false
        this.timeProgress = 0.5
        this.progress = 0.5
        this.duration = 90

        // Phase amounts (0..1) — exposed to Sky/Sun and HUD
        this.dayAmount = 0
        this.duskAmount = 0
        this.nightAmount = 1

        this.setDebug()
    }

    update()
    {
        // Always-night: progress stays at midnight so Sun.update
        // places the sun below the horizon and the moon (mirror) sits overhead.
        this.progress = 0.5

        // Mood preset live-modulates the night-vs-twilight balance
        const mood = this.state.moodPreset
        if(mood === 'dreamy')
        {
            // Twilight blush — slight dusk, more colour in the sky
            this.dayAmount = 0
            this.duskAmount = 0.35
            this.nightAmount = 0.65
        }
        else if(mood === 'quiet')
        {
            // Moonless deep: pure night, very little ambient colour
            this.dayAmount = 0
            this.duskAmount = 0
            this.nightAmount = 1
        }
        else
        {
            // Deep night (default)
            this.dayAmount = 0
            this.duskAmount = 0
            this.nightAmount = 1
        }
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const folder = this.debug.ui.getFolder('state/dayCycle')

        folder.add(this, 'autoUpdate')
        folder.add(this, 'progress').min(0).max(1).step(0.001).listen()
        folder.add(this, 'duration').min(5).max(300).step(1)
        folder.add(this, 'dayAmount').min(0).max(1).step(0.001).listen()
        folder.add(this, 'duskAmount').min(0).max(1).step(0.001).listen()
        folder.add(this, 'nightAmount').min(0).max(1).step(0.001).listen()
    }
}
