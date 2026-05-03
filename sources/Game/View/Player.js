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
        this.ribbonCount = 4
        this.ribbonLength = 28
        this.wispCount = 8
        this.leafCount = 18

        // Smoothed velocity for nicer ribbon orientation
        this._smoothedVel = new THREE.Vector3()

        this.softTexture = makeSoftTexture()

        this.setGroup()
        this.setRibbons()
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

    setRibbons()
    {
        // Multiple thin curved lines that share the same trail-of-positions
        this.trailPositions = []
        for(let i = 0; i < this.ribbonLength; i++)
            this.trailPositions.push(new THREE.Vector3())

        this.ribbons = []
        for(let r = 0; r < this.ribbonCount; r++)
        {
            const verts = new Float32Array(this.ribbonLength * 3)
            const colors = new Float32Array(this.ribbonLength * 3)
            const geom = new THREE.BufferGeometry()
            geom.setAttribute('position', new THREE.BufferAttribute(verts, 3))
            geom.setAttribute('color', new THREE.BufferAttribute(colors, 3))
            const mat = new THREE.LineBasicMaterial({
                vertexColors: true,
                transparent: true,
                opacity: 0.0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const line = new THREE.Line(geom, mat)
            line.frustumCulled = false
            this.worldGroup.add(line)

            this.ribbons.push({
                line,
                geom,
                mat,
                seed: Math.random() * 100,
                phase: r * (Math.PI * 2 / this.ribbonCount),
                amplitude: 0.4 + Math.random() * 0.4,
                heightOffset: 0.6 + r * 0.25
            })
        }

        this._ribbonColor = new THREE.Color(PALETTE.ribbon)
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

        // ----- Ribbon trail -----
        for(let i = this.trailPositions.length - 1; i > 0; i--)
            this.trailPositions[i].copy(this.trailPositions[i - 1])
        this.trailPositions[0].set(px, breezeY, pz)

        for(let r = 0; r < this.ribbons.length; r++)
        {
            const ribbon = this.ribbons[r]
            const verts = ribbon.geom.attributes.position.array
            const cols = ribbon.geom.attributes.color.array
            for(let i = 0; i < this.ribbonLength; i++)
            {
                const p = this.trailPositions[i]
                const fade = 1 - i / this.ribbonLength
                const t = time * 4.0 + i * 0.5 + ribbon.phase + ribbon.seed
                verts[i * 3 + 0] = p.x + Math.sin(t * 1.2) * ribbon.amplitude * fade
                verts[i * 3 + 1] = p.y + ribbon.heightOffset + Math.sin(t * 0.8) * 0.4 * fade
                verts[i * 3 + 2] = p.z + Math.cos(t) * ribbon.amplitude * fade

                cols[i * 3 + 0] = this._ribbonColor.r * fade
                cols[i * 3 + 1] = this._ribbonColor.g * fade
                cols[i * 3 + 2] = this._ribbonColor.b * fade
            }
            ribbon.geom.attributes.position.needsUpdate = true
            ribbon.geom.attributes.color.needsUpdate = true
            // Stronger when moving — almost invisible at rest
            ribbon.mat.opacity = Math.min(0.45, 0.05 + speed * 0.04)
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
            w.sprite.scale.setScalar(fade * 1.0 + 0.2)
            w.mat.opacity = fade * (0.15 + Math.min(speed, 4.0) * 0.04)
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
