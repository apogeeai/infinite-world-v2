import { vec3 } from 'gl-matrix'

import Game from '@/Game.js'
import State from '@/State/State.js'
import Camera from './Camera.js'

export default class Player
{
    constructor()
    {
        this.game = Game.getInstance()
        this.state = State.getInstance()
        this.time = this.state.time
        this.controls = this.state.controls

        this.rotation = 0
        this.inputSpeed = 10
        this.inputBoostSpeed = 30
        this.speed = 0

        // Vertical hover
        this.verticalOffset = 0
        this.verticalSpeed = 6
        this.maxAltitude = 6

        // Smoothing — time constants for ease-in/ease-out (in seconds)
        this.horizSmoothing = 0.28
        this.vertSmoothing = 0.22
        this._verticalRate = 0

        // Exposed for grass / missions / HUD
        this.breezeRadius = 8
        this.velocity = vec3.create() // smoothed velocity (units/sec)

        this.position = {}
        this.position.current = vec3.fromValues(10, 0, 1)
        this.position.previous = vec3.clone(this.position.current)
        this.position.delta = vec3.create()

        this.camera = new Camera(this)
    }

    update()
    {
        const paused = this.state.paused === true
        const dt = Math.max(this.time.delta, 0.0001)

        // ---------- Horizontal target velocity ----------
        let targetVx = 0
        let targetVz = 0

        const fwd  = this.controls.keys.down.forward
        const back = this.controls.keys.down.backward
        const left = this.controls.keys.down.strafeLeft
        const right = this.controls.keys.down.strafeRight
        const anyMove = fwd || back || left || right
        const cameraOK = this.camera.mode !== Camera.MODE_FLY

        // Direction comes from the mouse if it has moved; otherwise keyboard chooses it.
        // Speed only happens when W (forward) or S (backward) is held.
        if(!paused && cameraOK && anyMove)
        {
            const useMouse = this.controls.pointer.hasMoved && !this.controls.pointer.down && !this.state.viewport.pointerLock.active

            // ----- Mouse steers, keyboard accelerates -----
            if(useMouse && (fwd || back))
            {
                const vp = this.state.viewport
                const vw = vp.width || window.innerWidth
                const vh = vp.height || window.innerHeight
                const nx = (this.controls.pointer.position.x - vw * 0.5) / (vw * 0.5)
                const ny = (this.controls.pointer.position.y - vh * 0.5) / (vh * 0.5)
                const len = Math.hypot(nx, ny)
                const dead = 0.04

                if(len > dead)
                {
                    // Cursor up = forward (away from camera), right = strafe right
                    this.rotation = this.camera.thirdPerson.theta + Math.atan2(-nx, -ny)
                    if(back) this.rotation += Math.PI

                    const moveSpeed = this.controls.keys.down.boost ? this.inputBoostSpeed : this.inputSpeed
                    targetVx = -Math.sin(this.rotation) * moveSpeed
                    targetVz = -Math.cos(this.rotation) * moveSpeed
                }
            }
            // ----- Pure keyboard fallback (no mouse yet, or strafe-only press) -----
            else
            {
                this.rotation = this.camera.thirdPerson.theta

                if(fwd)
                {
                    if(left)       this.rotation += Math.PI * 0.25
                    else if(right) this.rotation -= Math.PI * 0.25
                }
                else if(back)
                {
                    if(left)       this.rotation += Math.PI * 0.75
                    else if(right) this.rotation -= Math.PI * 0.75
                    else           this.rotation -= Math.PI
                }
                else if(left)  this.rotation += Math.PI * 0.5
                else if(right) this.rotation -= Math.PI * 0.5

                const moveSpeed = this.controls.keys.down.boost ? this.inputBoostSpeed : this.inputSpeed
                targetVx = -Math.sin(this.rotation) * moveSpeed
                targetVz = -Math.cos(this.rotation) * moveSpeed
            }
        }

        // Smooth current velocity toward target (frame-rate independent)
        const horizAlpha = 1 - Math.exp(-dt / this.horizSmoothing)
        this.velocity[0] += (targetVx - this.velocity[0]) * horizAlpha
        this.velocity[2] += (targetVz - this.velocity[2]) * horizAlpha

        // Apply horizontal motion
        this.position.current[0] += this.velocity[0] * dt
        this.position.current[2] += this.velocity[2] * dt

        // ---------- Vertical target velocity ----------
        let verticalInput = 0
        if(!paused && this.controls.keys.down.jump)   verticalInput += 1
        if(!paused && this.controls.keys.down.crouch) verticalInput -= 1

        const targetVy = verticalInput * this.verticalSpeed
        const vertAlpha = 1 - Math.exp(-dt / this.vertSmoothing)
        this._verticalRate += (targetVy - this._verticalRate) * vertAlpha

        this.verticalOffset += this._verticalRate * dt

        // Gentle drift toward 0 when no input
        if(verticalInput === 0)
            this.verticalOffset *= Math.max(0, 1 - dt * 0.4)

        // Clamp altitude
        if(this.verticalOffset < 0)
        {
            this.verticalOffset = 0
            if(this._verticalRate < 0) this._verticalRate = 0
        }
        if(this.verticalOffset > this.maxAltitude)
        {
            this.verticalOffset = this.maxAltitude
            if(this._verticalRate > 0) this._verticalRate = 0
        }

        // ---------- Position delta + speed ----------
        vec3.sub(this.position.delta, this.position.current, this.position.previous)
        vec3.copy(this.position.previous, this.position.current)
        this.velocity[1] = this._verticalRate
        this.speed = vec3.len(this.position.delta)

        // Update camera
        this.camera.update()

        // Elevation
        const chunks = this.state.chunks
        const elevation = chunks.getElevationForPosition(this.position.current[0], this.position.current[2])
        const ground = elevation ? elevation : 0

        // Idle bobbing — only when nearly still and on the ground; positive offset only
        // so the breeze can never dip below the ground.
        const horizSpeed = Math.hypot(this.velocity[0], this.velocity[2])
        const idle = horizSpeed < 0.4 && Math.abs(verticalInput) < 0.001
        const bob = idle ? (Math.sin(this.time.elapsed * 1.8) * 0.5 + 0.5) * 0.16 : 0

        let finalY = ground + this.verticalOffset + bob
        if(finalY < ground) finalY = ground
        this.position.current[1] = finalY
    }
}
