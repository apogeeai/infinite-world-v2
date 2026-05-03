import * as THREE from 'three'

import View from '@/View/View.js'
import State from '@/State/State.js'

// Dandelion palette
const STEM_COLOR = 0x4d7a3a
const LEAF_COLOR = 0x3a6e2e
const BUD_COLOR  = 0xf6dd55
const FLUFF_COLOR = 0xffffff

// Build a shared puff geometry: N spokes radiating from origin to a unit-sphere point.
// Each spoke is a line segment (origin -> tip) — drawn as LineSegments.
function buildPuffSpokes(count = 28)
{
    const positions = new Float32Array(count * 2 * 3)
    const tips = new Float32Array(count * 3)
    for(let i = 0; i < count; i++)
    {
        // Distribute on sphere with golden-spiral
        const y = 1 - (i / (count - 1)) * 2
        const r = Math.sqrt(1 - y * y)
        const t = i * 2.39996
        const x = Math.cos(t) * r
        const z = Math.sin(t) * r
        const i6 = i * 6
        // origin
        positions[i6 + 0] = 0; positions[i6 + 1] = 0; positions[i6 + 2] = 0
        // tip
        positions[i6 + 3] = x; positions[i6 + 4] = y; positions[i6 + 5] = z
        const i3 = i * 3
        tips[i3 + 0] = x; tips[i3 + 1] = y; tips[i3 + 2] = z
    }
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    const tipGeo = new THREE.BufferGeometry()
    tipGeo.setAttribute('position', new THREE.Float32BufferAttribute(tips, 3))
    return { lineGeo, tipGeo }
}

function makeSparkleTexture()
{
    const size = 32
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.5, 'rgba(255,255,255,0.4)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
    return new THREE.CanvasTexture(canvas)
}

export default class MissionObjects
{
    constructor()
    {
        this.view = View.getInstance()
        this.state = State.getInstance()
        this.scene = this.view.scene

        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.spawnRadius = 22
        this.recycleRadius = 35

        this.sparkleTex = makeSparkleTexture()

        // Shared geometries/materials for dandelion puffs (cheap to instance)
        const puffParts = buildPuffSpokes(72)
        this._puffLineGeo = puffParts.lineGeo
        this._puffTipGeo  = puffParts.tipGeo
        this._puffLineMat = new THREE.LineBasicMaterial({
            color: FLUFF_COLOR, transparent: true, opacity: 0.85, depthWrite: false
        })
        this._puffTipMat  = new THREE.PointsMaterial({
            color: FLUFF_COLOR, size: 0.10, sizeAttenuation: true,
            map: this.sparkleTex, transparent: true, opacity: 0.98,
            depthWrite: false, blending: THREE.AdditiveBlending
        })

        this._setSeedPuffs()
        this._setFlowers()
        this._setSeeds()
        this._setSparkles()

        this._sparkleTimer = 0
        this._tmpVec = new THREE.Vector3()
    }

    _setSeedPuffs()
    {
        this.seedPuffs = []
        const count = 20
        const geo = new THREE.SphereGeometry(0.22, 10, 10)
        for(let i = 0; i < count; i++)
        {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.85,
                depthWrite: false
            })
            const mesh = new THREE.Mesh(geo, mat)
            // Soft halo sprite
            const haloMat = new THREE.SpriteMaterial({
                map: this.sparkleTex,
                color: 0xffffff,
                transparent: true,
                opacity: 0.45,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const halo = new THREE.Sprite(haloMat)
            halo.scale.setScalar(1.1)
            mesh.add(halo)

            this.group.add(mesh)
            this.seedPuffs.push({
                mesh,
                mat,
                haloMat,
                velocity: new THREE.Vector3(),
                completed: false,
                spawned: false
            })
        }
    }

    _setFlowers()
    {
        // Realistic dandelions: tall thin stem, jagged toothed leaves at base,
        // closed yellow bud → fluffy white seed-head, that bursts when the breeze hits.
        this.flowers = []
        const count = 14
        const stemHeight = 1.4
        const stemGeo = new THREE.CylinderGeometry(0.014, 0.026, stemHeight, 6)
        const stemMat = new THREE.MeshBasicMaterial({ color: STEM_COLOR })
        // Toothed leaf shape (lobed) using Shape
        const leafShape = new THREE.Shape()
        leafShape.moveTo(0, 0)
        leafShape.lineTo(0.04, 0.08)
        leafShape.lineTo(0.02, 0.14)
        leafShape.lineTo(0.06, 0.22)
        leafShape.lineTo(0.03, 0.32)
        leafShape.lineTo(0.05, 0.45)
        leafShape.lineTo(0.00, 0.58)
        leafShape.lineTo(-0.05, 0.45)
        leafShape.lineTo(-0.03, 0.32)
        leafShape.lineTo(-0.06, 0.22)
        leafShape.lineTo(-0.02, 0.14)
        leafShape.lineTo(-0.04, 0.08)
        leafShape.lineTo(0, 0)
        const leafGeo = new THREE.ShapeGeometry(leafShape)
        const leafMat = new THREE.MeshBasicMaterial({ color: LEAF_COLOR, side: THREE.DoubleSide })
        const budGeo  = new THREE.SphereGeometry(0.085, 10, 8)
        const budMat  = new THREE.MeshBasicMaterial({ color: BUD_COLOR })
        // Bud bracts (green cup hugging the bud)
        const calyxGeo = new THREE.ConeGeometry(0.095, 0.20, 8, 1, true)
        const calyxMat = new THREE.MeshBasicMaterial({ color: 0x3f6a2c, side: THREE.DoubleSide })
        // Yellow ray-petals tuft for the open flower (hint of bloom before it puffs)
        const petalGeo = new THREE.SphereGeometry(0.13, 12, 8)
        const petalMat = new THREE.MeshBasicMaterial({ color: 0xf8c93a })

        for(let i = 0; i < count; i++)
        {
            const flower = new THREE.Group()

            // Stem (slight bend left in for realism via slight tilt at top)
            const stem = new THREE.Mesh(stemGeo, stemMat)
            stem.position.y = stemHeight * 0.5
            flower.add(stem)

            // 5 toothed base leaves splayed out flat
            for(let l = 0; l < 5; l++)
            {
                const leaf = new THREE.Mesh(leafGeo, leafMat)
                const ang = (l / 5) * Math.PI * 2 + Math.random() * 0.2
                leaf.position.set(Math.cos(ang) * 0.04, 0.02, Math.sin(ang) * 0.04)
                // Lay leaves nearly flat with a small uplift
                leaf.rotation.set(-Math.PI / 2 + 0.25, ang + Math.PI * 0.5, 0)
                leaf.scale.setScalar(0.9 + Math.random() * 0.3)
                flower.add(leaf)
            }

            // Calyx (green cup)
            const calyx = new THREE.Mesh(calyxGeo, calyxMat)
            calyx.position.y = stemHeight + 0.04
            calyx.rotation.x = Math.PI
            flower.add(calyx)

            // Closed yellow bud
            const bud = new THREE.Mesh(budGeo, budMat)
            bud.position.y = stemHeight + 0.10
            bud.scale.set(1, 0.78, 1)
            flower.add(bud)

            // Hidden bright yellow petal tuft (shown briefly during bloom transition)
            const petals = new THREE.Mesh(petalGeo, petalMat)
            petals.position.y = stemHeight + 0.13
            petals.scale.set(1.0, 0.55, 1.0)
            petals.visible = false
            flower.add(petals)

            // Fluffy puff (lines + tip points), hidden until bloom
            const puff = new THREE.Group()
            puff.position.y = stemHeight + 0.14
            puff.visible = false
            const puffSpokes = new THREE.LineSegments(this._puffLineGeo, this._puffLineMat)
            const puffTips   = new THREE.Points(this._puffTipGeo, this._puffTipMat)
            puff.add(puffSpokes)
            puff.add(puffTips)
            const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff7c2 })
            const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), coreMat)
            puff.add(core)
            flower.add(puff)

            flower.scale.setScalar(1.25)
            this.group.add(flower)

            this.flowers.push({
                group: flower,
                bud, puff, petals,
                bloomed: false,
                dispersed: false,
                spawned: false,
                bloomT: 0
            })
        }
    }

    _setSeeds()
    {
        // Pool of dandelion seed sprites (parachute fluff that drifts after a hit)
        this.seeds = []
        const count = 240
        for(let i = 0; i < count; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.sparkleTex,
                color: 0xffffff,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.setScalar(0.18)
            sprite.visible = false
            this.group.add(sprite)
            this.seeds.push({
                sprite, mat,
                active: false,
                life: 0,
                maxLife: 1.6,
                vx: 0, vy: 0, vz: 0
            })
        }
    }

    _disperseDandelion(flower)
    {
        const px = flower.group.position.x
        const py = flower.group.position.y + (1.4 + 0.14) * (flower.group.scale.y || 1)
        const pz = flower.group.position.z

        // Inherit player's drift direction so seeds blow with the breeze
        const pv = this.state.player.velocity
        const driftX = (pv && pv[0]) || 0
        const driftZ = (pv && pv[2]) || 0

        let spawned = 0
        const total = 38 + Math.floor(Math.random() * 10) // 38–47 seeds per dandelion
        for(const seed of this.seeds)
        {
            if(spawned >= total) break
            if(seed.active) continue
            seed.active = true
            seed.life = 0
            seed.maxLife = 2.4 + Math.random() * 1.8
            seed.sprite.position.set(
                px + (Math.random() - 0.5) * 0.12,
                py + (Math.random() - 0.5) * 0.12,
                pz + (Math.random() - 0.5) * 0.12
            )
            seed.sprite.scale.setScalar(0.14 + Math.random() * 0.10)
            seed.mat.opacity = 0.95
            seed.sprite.visible = true
            const a = Math.random() * Math.PI * 2
            // Mostly horizontal burst with a slight upward bias
            const r = 0.7 + Math.random() * 1.6
            seed.vx = Math.cos(a) * r + driftX * 1.8
            seed.vz = Math.sin(a) * r + driftZ * 1.8
            seed.vy = 0.45 + Math.random() * 0.85
            // Per-seed slight wind sway phase
            seed.swayPhase = Math.random() * Math.PI * 2
            spawned++
        }
    }

    _setSparkles()
    {
        this.sparkles = []
        const count = 30
        for(let i = 0; i < count; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.sparkleTex,
                color: new THREE.Color('#FFFBC2'),
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.setScalar(0.35)
            sprite.visible = false
            this.group.add(sprite)
            this.sparkles.push({
                sprite,
                mat,
                active: false,
                life: 0,
                maxLife: 0.9
            })
        }
    }

    _ensureSpawn(item, px, pz)
    {
        if(item.spawned) return
        const a = Math.random() * Math.PI * 2
        const r = 4 + Math.random() * (this.spawnRadius - 4)
        const x = px + Math.cos(a) * r
        const z = pz + Math.sin(a) * r
        const elev = this.state.chunks.getElevationForPosition(x, z)
        const y = (elev || 0)
        if(item.mesh)
        {
            item.mesh.position.set(x, y + 0.4, z)
            item.velocity.set(0, 0, 0)
            item.mat.opacity = 0.85
            item.haloMat.opacity = 0.45
            item.completed = false
        }
        else if(item.group)
        {
            item.group.position.set(x, y, z)
            item.group.rotation.y = Math.random() * Math.PI * 2
            item.bloomed = false
            item.dispersed = false
            item.bloomT = 0
            item.group.scale.setScalar(1.15 + Math.random() * 0.25)
            if(item.bud) item.bud.visible = true
            if(item.petals) item.petals.visible = false
            if(item.puff) { item.puff.visible = false; item.puff.scale.setScalar(0.001) }
        }
        item.spawned = true
    }

    update()
    {
        if(this.state.paused) return

        const player = this.state.player
        const delta = Math.min(this.state.time.delta, 0.1)
        const px = player.position.current[0]
        const py = player.position.current[1]
        const pz = player.position.current[2]
        const breezeRadius = player.breezeRadius || 8
        const speed = Math.hypot(player.velocity[0], player.velocity[2])

        // ----- Seed puffs -----
        for(const puff of this.seedPuffs)
        {
            this._ensureSpawn(puff, px, pz)

            const dx = puff.mesh.position.x - px
            const dz = puff.mesh.position.z - pz
            const dist = Math.hypot(dx, dz)

            if(dist < breezeRadius && !puff.completed)
            {
                const inv = 1 / Math.max(dist, 0.0001)
                const fall = (1 - dist / breezeRadius)
                puff.velocity.x += dx * inv * delta * (speed + 1) * 4 * fall
                puff.velocity.z += dz * inv * delta * (speed + 1) * 4 * fall
                puff.velocity.y += delta * 0.8 * fall
            }

            puff.mesh.position.x += puff.velocity.x * delta
            puff.mesh.position.y += puff.velocity.y * delta
            puff.mesh.position.z += puff.velocity.z * delta
            puff.velocity.multiplyScalar(0.96)

            const speedSq = puff.velocity.x * puff.velocity.x + puff.velocity.z * puff.velocity.z
            if(!puff.completed && speedSq > 1.4)
            {
                puff.completed = true
                this.state.addMissionProgress('seed_puffs', 1)
                this.state.addScore(10)
            }

            if(puff.completed)
            {
                puff.mat.opacity *= 0.94
                puff.haloMat.opacity *= 0.94
                if(puff.mat.opacity < 0.04)
                    puff.spawned = false
            }

            // Recycle if drifted far
            const farX = puff.mesh.position.x - px
            const farZ = puff.mesh.position.z - pz
            if(Math.hypot(farX, farZ) > this.recycleRadius)
                puff.spawned = false
        }

        // ----- Dandelions -----
        for(const flower of this.flowers)
        {
            this._ensureSpawn(flower, px, pz)

            const dx = flower.group.position.x - px
            const dz = flower.group.position.z - pz
            const dist = Math.hypot(dx, dz)

            // First contact: bloom and immediately burst seeds
            if(!flower.bloomed && dist < 3.2)
            {
                flower.bloomed = true
                flower.bloomT = 0
                if(flower.bud) flower.bud.visible = false
                if(flower.petals) flower.petals.visible = true
                if(flower.puff) { flower.puff.visible = true; flower.puff.scale.setScalar(0.05) }
                this._disperseDandelion(flower)
                this.state.addMissionProgress('flowers', 1)
                this.state.addScore(15)
            }

            // Bloom → puff pop → quick fade as seeds drift away
            if(flower.bloomed)
            {
                flower.bloomT += delta
                const t = flower.bloomT
                if(flower.puff)
                {
                    // Quick pop in first ~0.25s, then shrink/fade over ~1.2s
                    let s
                    if(t < 0.25) s = 0.05 + (t / 0.25) * 0.55
                    else         s = Math.max(0.001, 0.6 * (1 - (t - 0.25) / 1.2))
                    flower.puff.scale.setScalar(s)
                    if(s < 0.02) flower.puff.visible = false
                }
                if(flower.petals)
                {
                    // Petals show briefly then fade as the puff disperses
                    const p = Math.max(0, 1 - t / 0.45)
                    flower.petals.scale.set(1.0 * (0.6 + p * 0.4), 0.55 * (0.6 + p * 0.4), 1.0 * (0.6 + p * 0.4))
                    if(p <= 0) flower.petals.visible = false
                }
                // After disperse fully done, recycle to new spot
                if(t > 2.6) flower.spawned = false
            }

            // Gentle sway in breeze (whole stem)
            if(dist < 6)
                flower.group.rotation.z = Math.sin(this.state.time.elapsed * 2 + flower.group.position.x) * 0.14 * (1 - dist / 6)
            else
                flower.group.rotation.z *= 0.95

            // Bloomed puff slowly rotates so the spokes catch light
            if(flower.bloomed && flower.puff && flower.puff.visible)
                flower.puff.rotation.y += delta * 0.3

            if(dist > this.recycleRadius)
                flower.spawned = false
        }

        // ----- Drifting seeds (dandelion fluff in flight) -----
        for(const seed of this.seeds)
        {
            if(!seed.active) continue
            seed.life += delta
            const t = seed.life / seed.maxLife
            if(t >= 1)
            {
                seed.active = false
                seed.sprite.visible = false
                continue
            }
            // High air-drag (very low ballistic coefficient — like real seed parachutes)
            seed.vx *= 0.978
            seed.vz *= 0.978
            // After initial burst, the seed nearly floats — only a whisper of gravity
            seed.vy = seed.vy * 0.96 - delta * 0.10
            // Tiny per-seed wind drift so they don't all fall straight
            const swayT = this.state.time.elapsed * 1.4 + (seed.swayPhase || 0)
            const swayX = Math.sin(swayT) * 0.18 * delta
            const swayZ = Math.cos(swayT * 0.9) * 0.18 * delta
            seed.sprite.position.x += seed.vx * delta + swayX
            seed.sprite.position.y += seed.vy * delta
            seed.sprite.position.z += seed.vz * delta + swayZ
            // Fade in fast, fade out slow
            const fadeIn = Math.min(1, seed.life / 0.15)
            const fadeOut = 1 - t
            seed.mat.opacity = 0.95 * fadeIn * fadeOut
        }

        // ----- Sparkles (count toward sparkle mission) -----
        this._sparkleTimer += delta
        if(speed > 0.6 && this._sparkleTimer > 0.08)
        {
            const s = this.sparkles.find(x => !x.active)
            if(s)
            {
                const a = Math.random() * Math.PI * 2
                const r = Math.random() * breezeRadius
                const sx = px + Math.cos(a) * r
                const sz = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(sx, sz)
                s.sprite.position.set(sx, (elev || 0) + 0.3 + Math.random() * 0.6, sz)
                s.mat.opacity = 0.85
                s.sprite.visible = true
                s.active = true
                s.life = 0
                this.state.addMissionProgress('sparkle', 1)
                this.state.addScore(0.2)
            }
            this._sparkleTimer = 0
        }

        for(const s of this.sparkles)
        {
            if(!s.active) continue
            s.life += delta
            const t = s.life / s.maxLife
            if(t >= 1)
            {
                s.active = false
                s.sprite.visible = false
                continue
            }
            s.mat.opacity = (1 - t) * 0.85
            s.sprite.position.y += delta * 0.5
        }
    }
}
