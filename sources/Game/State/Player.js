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

        // Vertical hover (above terrain)
        this.verticalOffset = 0
        this.verticalSpeed = 6
        this.maxAltitude = 6

        // Exposed for grass / missions / HUD
        this.breezeRadius = 8
        this.velocity = vec3.create()

        this.position = {}
        this.position.current = vec3.fromValues(10, 0, 1)
        this.position.previous = vec3.clone(this.position.current)
        this.position.delta = vec3.create()

        this.camera = new Camera(this)
    }

    update()
    {
        // Pause: don't take input but still update camera/elevation so the world reads sane
        const paused = this.state.paused === true

        if(!paused && this.camera.mode !== Camera.MODE_FLY && (this.controls.keys.down.forward || this.controls.keys.down.backward || this.controls.keys.down.strafeLeft || this.controls.keys.down.strafeRight))
        {
            this.rotation = this.camera.thirdPerson.theta

            if(this.controls.keys.down.forward)
            {
                if(this.controls.keys.down.strafeLeft)
                    this.rotation += Math.PI * 0.25
                else if(this.controls.keys.down.strafeRight)
                    this.rotation -= Math.PI * 0.25
            }
            else if(this.controls.keys.down.backward)
            {
                if(this.controls.keys.down.strafeLeft)
                    this.rotation += Math.PI * 0.75
                else if(this.controls.keys.down.strafeRight)
                    this.rotation -= Math.PI * 0.75
                else
                    this.rotation -= Math.PI
            }
            else if(this.controls.keys.down.strafeLeft)
            {
                this.rotation += Math.PI * 0.5
            }
            else if(this.controls.keys.down.strafeRight)
            {
                this.rotation -= Math.PI * 0.5
            }

            const speed = this.controls.keys.down.boost ? this.inputBoostSpeed : this.inputSpeed

            const x = Math.sin(this.rotation) * this.time.delta * speed
            const z = Math.cos(this.rotation) * this.time.delta * speed

            this.position.current[0] -= x
            this.position.current[2] -= z
        }

        vec3.sub(this.position.delta, this.position.current, this.position.previous)
        vec3.copy(this.position.previous, this.position.current)

        const dt = Math.max(this.time.delta, 0.0001)
        this.velocity[0] = this.position.delta[0] / dt
        this.velocity[1] = this.position.delta[1] / dt
        this.velocity[2] = this.position.delta[2] / dt

        this.speed = vec3.len(this.position.delta)

        // Update view
        this.camera.update()

        // Vertical input (jump/E = up, Q = down)
        let verticalInput = 0
        if(!paused && this.controls.keys.down.jump) verticalInput += 1
        if(!paused && this.controls.keys.down.crouch) verticalInput -= 1
        this.verticalOffset += verticalInput * this.verticalSpeed * this.time.delta

        // Drift back down gently when no input
        if(verticalInput === 0)
            this.verticalOffset *= Math.max(0, 1 - this.time.delta * 0.4)

        // Clamp between ground and max altitude
        if(this.verticalOffset < 0) this.verticalOffset = 0
        if(this.verticalOffset > this.maxAltitude) this.verticalOffset = this.maxAltitude

        // Update elevation
        const chunks = this.state.chunks
        const elevation = chunks.getElevationForPosition(this.position.current[0], this.position.current[2])
        const ground = elevation ? elevation : 0

        // Idle bobbing — only when nearly still and on the ground
        const horizSpeed = Math.hypot(this.velocity[0], this.velocity[2])
        const idle = horizSpeed < 0.4 && Math.abs(verticalInput) < 0.001
        const bob = idle ? Math.sin(this.time.elapsed * 1.8) * 0.08 : 0

        this.position.current[1] = ground + this.verticalOffset + bob
    }
}
