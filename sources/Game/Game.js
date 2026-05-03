import Debug from '@/Debug/Debug.js'
import State from '@/State/State.js'
import View from '@/View/View.js'
import UI from '@/UI.js'

export default class Game
{
    static instance

    static getInstance()
    {
        return Game.instance
    }

    constructor()
    {
        if(Game.instance)
            return Game.instance

        Game.instance = this

        this.seed = 'p'
        this.debug = new Debug()
        this.state = new State()
        this.view = new View()
        this.ui = new UI()

        window.addEventListener('resize', () =>
        {
            this.resize()
        })

        this.update()
    }

    update()
    {
        this.state.update()
        // Freeze world animations while paused; UI keeps updating so Resume works.
        // In photo mode the simulation is frozen but the renderer + camera keep
        // ticking so the player can frame their still moment and Save Photo works.
        if(!this.state.paused)
            this.view.update()
        else if(this.state.photoMode)
            this.view.updateRenderOnly()
        this.ui.update()

        window.requestAnimationFrame(() =>
        {
            this.update()
        })
    }

    resize()
    {
        this.state.resize()
        this.view.resize()
    }

    destroy()
    {

    }
}
