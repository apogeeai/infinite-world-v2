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

        this.autoUpdate = true
        this.timeProgress = 0
        this.progress = 0
        this.duration = 90 // Seconds — slower, more relaxing day

        // Phase amounts (0..1) — exposed to Sky/Sun and HUD
        this.dayAmount = 1
        this.duskAmount = 0
        this.nightAmount = 0

        // Optional manual time-of-day toggle (T key)
        const ctrl = this.state.controls
        if(ctrl && ctrl.events)
        {
            ctrl.events.on('timeOfDayDown', () =>
            {
                // Snap to next quarter (day → dusk → night → dawn → day...)
                this.timeProgress = (Math.floor(this.progress * 4) + 1) / 4
                this.progress = this.timeProgress % 1
            })
        }

        this.setDebug()
    }

    update()
    {
        const time = this.state.time

        if(this.autoUpdate)
        {
            this.timeProgress += time.delta / this.duration
            this.progress = this.timeProgress % 1
        }

        // The original day cycle drives sun.phi via `Math.sin(- (progress + 0.25) * 2π)`.
        // Sun is highest at progress = 0 (noon), sets near 0.25, midnight at 0.5, rises near 0.75.
        // Build smooth amounts from that:
        const angle = (this.progress + 0.25) * Math.PI * 2
        const sunHeight = Math.sin(angle) // 1 at noon, -1 at midnight

        this.dayAmount = Math.max(0, Math.min(1, sunHeight * 0.9 + 0.1))
        this.nightAmount = Math.max(0, Math.min(1, -sunHeight * 0.9 + 0.1))
        // Dusk = peak when sun near horizon
        this.duskAmount = Math.max(0, 1 - Math.abs(sunHeight) * 2.0)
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
