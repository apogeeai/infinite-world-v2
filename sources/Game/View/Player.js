import * as THREE from 'three'

import Game from '@/Game.js'
import View from '@/View/View.js'
import Debug from '@/Debug/Debug.js'
import State from '@/State/State.js'

const PALETTE = {
    ribbon: '#DDFEFF',
    wisp: '#E9FFFF',
    leaf: '#9CFF6A',
    pollen: '#FFFBC2'
}

// Procedurally generate a soft circular sprite texture (no external assets)
function makeSoftTexture()
{
    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.4, 'rgba(255,255,255,0.5)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(canvas)
    tex.needsUpdate = true
    return tex
}

export default class Player
{
    constructor()
    {
        this.game = Game.getInstance()
        this.state = State.getInstance()
        this.view = View.getInstance()
        this.debug = Debug.getInstance()

        this.scene = this.view.scene

        // Tunables
        this.hoverHeight = 1.6
        this.echoCount = 14
        this.wispCount = 8
        this.leafCount = 18
        this._echoTimer = 0

        // Smoothed velocity for nicer ribbon orientation
        this._smoothedVel = new THREE.Vector3()

        this.softTexture = makeSoftTexture()

        this.setGroup()
        this.setEchoes()
        this.setWisps()
        this.setLeaves()
        this.setDebug()
    }

    setGroup()
    {
        // Most things live in world space (so the trail doesn't follow body rotation)
        this.worldGroup = new THREE.Group()
        this.scene.add(this.worldGroup)
    }

    setEchoes()
    {
        // Soft translucent "afterimage" puffs spawned behind the breeze
        this.echoes = []
        for(let i = 0; i < this.echoCount; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.softTexture,
                color: new THREE.Color(PALETTE.ribbon),
                transparent: true,
                opacity: 0.0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.set(2.2, 2.2, 1)
            sprite.visible = false
            this.worldGroup.add(sprite)
            this.echoes.push({
                sprite,
                mat,
                active: false,
                life: 0,
                maxLife: 0.7
            })
        }
    }

    setWisps()
    {
        // Soft sprite "wisps" of wind that swirl around the breeze position
        this.wisps = []
        for(let i = 0; i < this.wispCount; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.softTexture,
                color: new THREE.Color(PALETTE.wisp),
                transparent: true,
                opacity: 0.0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.setScalar(0.6 + Math.random() * 0.6)
            this.worldGroup.add(sprite)
            this.wisps.push({
                sprite,
                mat,
                seed: Math.random() * 100,
                age: Math.random(),
                life: 1.4 + Math.random() * 1.0,
                orbitRadius: 0.6 + Math.random() * 1.2
            })
        }
    }

    setLeaves()
    {
        // Tiny leaf/pollen quads that get caught in the wake
        this.leaves = []
        const leafGeo = new THREE.PlaneGeometry(0.18, 0.26)

        for(let i = 0; i < this.leafCount; i++)
        {
            const isPollen = Math.random() < 0.45
            const colorHex = isPollen ? PALETTE.pollen : PALETTE.leaf
            const mat = new THREE.MeshBasicMaterial({
                color: new THREE.Color(colorHex),
                transparent: true,
                opacity: 0.0,
                side: THREE.DoubleSide,
                depthWrite: false
            })
            const mesh = new THREE.Mesh(isPollen ? new THREE.PlaneGeometry(0.08, 0.08) : leafGeo, mat)
            this.worldGroup.add(mesh)
            this.leaves.push({
                mesh,
                mat,
                seed: Math.random() * 100,
                spin: (Math.random() - 0.5) * 6,
                position: new THREE.Vector3(),
                lifetime: 0.0
            })
        }
    }

    setDebug()
    {
        if(!this.debug.active)
            return
        const playerFolder = this.debug.ui.getFolder('view/player')
        playerFolder.add(this, 'hoverHeight').min(0).max(5).step(0.1)
    }


    update()
    {
        const playerState = this.state.player
        const time = this.state.time.elapsed
        const delta = Math.min(this.state.time.delta, 0.1)
        const px = playerState.position.current[0]
        const py = playerState.position.current[1]
        const pz = playerState.position.current[2]

        const breezeY = py + this.hoverHeight

        // Smoothed velocity
        const vx = playerState.position.delta[0] / Math.max(delta, 0.0001)
        const vz = playerState.position.delta[2] / Math.max(delta, 0.0001)
        this._smoothedVel.x += (vx - this._smoothedVel.x) * 0.2
        this._smoothedVel.z += (vz - this._smoothedVel.z) * 0.2
        const speed = Math.hypot(this._smoothedVel.x, this._smoothedVel.z)

        // ----- Echo trail (soft afterimage puffs behind breeze) -----
        this._echoTimer += delta
        if(speed > 0.2 && this._echoTimer > 0.06)
        {
            const echo = this.echoes.find(e => !e.active)
            if(echo)
            {
                const speedInv = 1.0 / Math.max(speed, 0.0001)
                const bx = -this._smoothedVel.x * speedInv * 0.8
                const bz = -this._smoothedVel.z * speedInv * 0.8
                echo.sprite.position.set(px + bx, breezeY + 0.35, pz + bz)
                echo.mat.opacity = 0.18
                echo.sprite.scale.setScalar(2.1)
                echo.sprite.visible = true
                echo.life = 0
                echo.active = true
            }
            this._echoTimer = 0
        }

        for(let i = 0; i < this.echoes.length; i++)
        {
            const e = this.echoes[i]
            if(!e.active) continue
            e.life += delta
            const t = e.life / e.maxLife
            if(t >= 1)
            {
                e.active = false
                e.mat.opacity = 0
                e.sprite.visible = false
                continue
            }
            e.mat.opacity = (1 - t) * 0.18
            e.sprite.scale.setScalar(2.2 + t * 1.4)
            e.sprite.position.y += delta * 0.15
        }

        // ----- Wisps -----
        for(let i = 0; i < this.wisps.length; i++)
        {
            const w = this.wisps[i]
            w.age += delta
            const t = w.age / w.life
            if(t >= 1.0)
            {
                w.age = 0
                w.life = 1.2 + Math.random() * 1.0
                w.orbitRadius = 0.6 + Math.random() * 1.2
            }
            const swirl = Math.sin(t * Math.PI * 4 + w.seed)
            w.sprite.position.set(
                px + swirl * w.orbitRadius,
                breezeY + 0.3 + Math.sin(time * 3 + w.seed) * 0.4,
                pz + Math.cos(t * 6 + w.seed) * w.orbitRadius
            )
            const fade = (1 - t)
            w.sprite.scale.setScalar(fade * 0.8 + 0.15)
            w.mat.opacity = fade * (0.07 + Math.min(speed, 4.0) * 0.02)
        }

        // ----- Leaves / pollen -----
        for(let i = 0; i < this.leaves.length; i++)
        {
            const l = this.leaves[i]
            l.lifetime += delta
            // Drift opposite to velocity (caught in the wake)
            l.position.x += -this._smoothedVel.x * 0.03 * delta * 30
            l.position.z += -this._smoothedVel.z * 0.03 * delta * 30
            // Flutter
            l.position.x += Math.sin(time * 4 + l.seed) * 0.03
            l.position.y += (Math.sin(time * 2.5 + l.seed) * 0.05 - 0.02) * delta * 30
            l.mesh.position.set(l.position.x + px, l.position.y + breezeY, l.position.z + pz)
            l.mesh.rotation.z += delta * l.spin
            l.mesh.rotation.x = Math.sin(time + l.seed) * 0.6
            l.mat.opacity *= 0.985

            // Reset when faded or too far
            const distSq = l.position.x * l.position.x + l.position.y * l.position.y + l.position.z * l.position.z
            if(l.mat.opacity < 0.04 || distSq > 36)
            {
                const angle = Math.random() * Math.PI * 2
                const r = 0.3 + Math.random() * 1.2
                l.position.set(Math.cos(angle) * r, Math.random() * 1.0 - 0.3, Math.sin(angle) * r)
                l.mat.opacity = 0.5 + Math.random() * 0.4
                l.lifetime = 0
            }
        }
    }
}
