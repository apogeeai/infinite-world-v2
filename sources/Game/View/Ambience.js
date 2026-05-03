import * as THREE from 'three'

import View from '@/View/View.js'
import State from '@/State/State.js'

function mulberry32(a)
{
    return function()
    {
        a |= 0; a = a + 0x6D2B79F5 | 0
        let t = a
        t = Math.imul(t ^ t >>> 15, t | 1)
        t ^= t + Math.imul(t ^ t >>> 7, t | 61)
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}

function radialTexture(stops, size = 64)
{
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    for(const [t, col] of stops) grad.addColorStop(t, col)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
    return new THREE.CanvasTexture(c)
}

const HAIKUS = [
    ['Quiet wind drifts low,', 'a single firefly winks—', 'the night exhales.'],
    ['Soft moon on the grass.', 'No words are needed here,', 'only the breath.'],
    ['One lantern rises.', 'Somewhere a chime answers it.', 'The dark feels warm.'],
    ['Bend, do not resist.', 'The breeze passes through you—', 'and so do the days.'],
    ['Stars like spilled sugar.', 'Walk slowly, you are also', 'made of small bright things.'],
    ['Set it down a moment', 'beside the still little pond—', 'it will still be there.'],
    ['A puff of dandelion', 'remembers the wish you held.', 'Let it travel on.'],
    ['Listen: even silence', 'has a soft, glowing colour', 'tonight, it is kind.'],
]

const LANDMARK_NAMES = [
    'Whisper Hill', 'Quiet Crest', 'Lantern Hollow', 'Moonwell',
    'Sleeping Stone', 'Old Pine Bend', 'Singing Reeds', 'Faraway Step',
    'Soft Field', 'Lullaby Brook',
]

// Sky-relative constellation patterns (unit-vectors, sky distance applied later)
const CONSTELLATIONS = [
    { name: 'Sleeping Cat',  points: [[ 0.30, 0.65, 0.40],[ 0.45, 0.62, 0.35],[ 0.55, 0.55, 0.30],[ 0.62, 0.45, 0.40],[ 0.50, 0.42, 0.55],[ 0.38, 0.50, 0.60]] },
    { name: 'Drifting Boat', points: [[-0.55, 0.40,-0.30],[-0.40, 0.42,-0.45],[-0.20, 0.40,-0.55],[-0.10, 0.50,-0.40],[-0.35, 0.55,-0.25]] },
    { name: 'Quiet Lantern', points: [[ 0.10, 0.75,-0.45],[ 0.18, 0.80,-0.40],[ 0.22, 0.72,-0.35],[ 0.14, 0.68,-0.40],[ 0.16, 0.85,-0.42]] },
]

export default class Ambience
{
    constructor()
    {
        this.view = View.getInstance()
        this.state = State.getInstance()
        this.scene = this.view.scene

        this.worldGroup = new THREE.Group()
        this.skyGroup = new THREE.Group()
        this.scene.add(this.worldGroup)
        this.scene.add(this.skyGroup)

        const seed = (this.state.dailySeed || 1) >>> 0
        this.rand = mulberry32(seed)
        const r = this.rand

        // Mood multipliers
        const moodScale = { dreamy: 1.4, quiet: 0.55, deep: 1.0 }
        const m = moodScale[this.state.moodPreset] || 1

        this.cfg = {
            fireflyCount: Math.floor((28 + r() * 18) * m),
            butterflyCount: Math.max(2, Math.floor(6 * m)),
            mushroomCount: 14,
            blossomTreeCount: 5,
            pondCount: 4,
            wishingDandelionCount: 2,
            musicSeedCount: 8,
            windChimeCount: 10,
            landmarkCount: 6,
            lanternCount: Math.max(2, Math.floor((4 + r() * 3) * m)),
            auroraHue: 0.32 + r() * 0.30,
            petalPoolSize: 80,
            rainPoolSize: 200,
        }

        this.spawnRadius = 28
        this.recycleRadius = 40

        this.sparkleTex  = radialTexture([[0,'rgba(255,255,255,1)'],[0.4,'rgba(255,255,255,0.5)'],[1,'rgba(255,255,255,0)']])
        this.fireflyTex  = radialTexture([[0,'rgba(255,255,180,1)'],[0.3,'rgba(220,255,140,0.75)'],[1,'rgba(180,255,120,0)']])
        this.lanternTex  = radialTexture([[0,'rgba(255,210,140,0.98)'],[0.55,'rgba(255,160,80,0.45)'],[1,'rgba(255,140,60,0)']])
        this.petalTex    = radialTexture([[0,'rgba(255,210,225,0.95)'],[1,'rgba(255,160,200,0)']])
        this.balloonTex  = this._makeBalloonTexture()
        this.noteTex     = this._makeNoteTexture()
        this.dropTex     = radialTexture([[0,'rgba(200,225,255,0.9)'],[1,'rgba(180,210,255,0)']], 16)

        this._tmp = new THREE.Vector3()

        this._setFireflies()
        this._setCompanionFirefly()
        this._setButterflies()
        this._setMushrooms()
        this._setBlossomTrees()
        this._setPonds()
        this._setWishingDandelions()
        this._setMusicSeeds()
        this._setGlowTrail()
        this._setLandmarks()
        this._setWindChimes()
        this._setRain()
        this._setAurora()
        this._northVec = new THREE.Vector3(0, 0, -1)
        this._camDir = new THREE.Vector3()
        this._setSkyLanterns()
        this._setBalloon()
        this._setConstellations()

        this._haikuTimer = 14 + r() * 16
        this._rainTimer = 80 + r() * 100
        this._rainActive = false
        this._rainEndTimer = 0
        this._petalTimer = 0
        this._melodyIndex = 0
    }

    // ---------- Procedural textures ----------
    _makeBalloonTexture()
    {
        const s = 128
        const c = document.createElement('canvas'); c.width = c.height = s
        const ctx = c.getContext('2d')
        // Balloon body (silhouette w/ slight gradient)
        const cx = s / 2, cy = s * 0.42
        const g = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, s * 0.32)
        g.addColorStop(0, 'rgba(255,200,170,0.95)')
        g.addColorStop(0.7, 'rgba(220,140,110,0.85)')
        g.addColorStop(1, 'rgba(120,70,60,0.65)')
        ctx.fillStyle = g
        ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.30, s * 0.34, 0, 0, Math.PI * 2); ctx.fill()
        // Basket
        ctx.fillStyle = 'rgba(80,55,30,0.85)'
        ctx.fillRect(cx - 10, s * 0.78, 20, 14)
        // Lines
        ctx.strokeStyle = 'rgba(60,40,20,0.65)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(cx - 12, cy + s * 0.30); ctx.lineTo(cx - 10, s * 0.78)
        ctx.moveTo(cx + 12, cy + s * 0.30); ctx.lineTo(cx + 10, s * 0.78)
        ctx.stroke()
        return new THREE.CanvasTexture(c)
    }

    _makeNoteTexture()
    {
        const s = 64
        const c = document.createElement('canvas'); c.width = c.height = s
        const ctx = c.getContext('2d')
        // Soft glow
        const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        g.addColorStop(0, 'rgba(255,235,180,0.7)')
        g.addColorStop(1, 'rgba(255,200,120,0)')
        ctx.fillStyle = g; ctx.fillRect(0, 0, s, s)
        // Eighth note glyph
        ctx.fillStyle = 'rgba(255,250,220,0.95)'
        ctx.beginPath(); ctx.ellipse(s * 0.42, s * 0.62, s * 0.13, s * 0.10, -0.4, 0, Math.PI * 2); ctx.fill()
        ctx.fillRect(s * 0.52, s * 0.25, s * 0.045, s * 0.36)
        ctx.beginPath()
        ctx.moveTo(s * 0.565, s * 0.25)
        ctx.quadraticCurveTo(s * 0.78, s * 0.32, s * 0.66, s * 0.50)
        ctx.lineTo(s * 0.62, s * 0.45)
        ctx.quadraticCurveTo(s * 0.72, s * 0.34, s * 0.565, s * 0.32)
        ctx.fill()
        return new THREE.CanvasTexture(c)
    }

    // ---------- Fireflies ----------
    _setFireflies()
    {
        this.fireflies = []
        const geo = new THREE.SphereGeometry(0.07, 6, 6)
        for(let i = 0; i < this.cfg.fireflyCount; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.fireflyTex, color: 0xfff7a8,
                transparent: true, opacity: 0,
                depthWrite: false, blending: THREE.AdditiveBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.setScalar(0.35 + this.rand() * 0.20)
            this.worldGroup.add(sprite)
            this.fireflies.push({
                sprite, mat,
                pos: new THREE.Vector3(),
                vel: new THREE.Vector3(),
                phase: this.rand() * Math.PI * 2,
                phaseSpeed: 0.6 + this.rand() * 1.0,
                spawned: false,
            })
        }
        // unused vars in warning lint silencer
        void geo
    }

    _updateFireflies(dt, px, py, pz, idleness)
    {
        for(const f of this.fireflies)
        {
            if(!f.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 4 + this.rand() * (this.spawnRadius - 4)
                f.pos.set(px + Math.cos(a) * r, py + 0.4 + this.rand() * 2.5, pz + Math.sin(a) * r)
                f.vel.set((this.rand() - 0.5) * 0.5, (this.rand() - 0.5) * 0.2, (this.rand() - 0.5) * 0.5)
                f.spawned = true
            }
            // Slow noise-ish drift
            const t = this.state.time.elapsed
            f.vel.x += Math.sin(t * 0.8 + f.phase) * 0.05 * dt
            f.vel.z += Math.cos(t * 0.9 + f.phase * 1.3) * 0.05 * dt
            f.vel.y += Math.sin(t * 0.5 + f.phase) * 0.02 * dt
            f.vel.multiplyScalar(0.97)
            f.pos.addScaledVector(f.vel, dt * 4)
            f.sprite.position.copy(f.pos)
            // Pulse opacity (brighter when player still)
            f.phase += dt * f.phaseSpeed
            const pulse = 0.45 + 0.55 * (Math.sin(f.phase) * 0.5 + 0.5)
            f.mat.opacity = pulse * (0.55 + idleness * 0.45)
            // Recycle if drifted out of range or below ground
            const dx = f.pos.x - px, dz = f.pos.z - pz
            if(Math.hypot(dx, dz) > this.recycleRadius || f.pos.y < py - 1)
                f.spawned = false
        }
    }

    // ---------- Companion firefly ----------
    _setCompanionFirefly()
    {
        const mat = new THREE.SpriteMaterial({
            map: this.fireflyTex, color: 0xffefa8,
            transparent: true, opacity: 0.95,
            depthWrite: false, blending: THREE.AdditiveBlending
        })
        const sprite = new THREE.Sprite(mat)
        sprite.scale.setScalar(0.7)
        this.worldGroup.add(sprite)
        this.companion = {
            sprite, mat,
            pos: new THREE.Vector3(),
            target: new THREE.Vector3(),
            blink: 0,
        }
    }

    _updateCompanion(dt, px, py, pz, idleness)
    {
        const c = this.companion
        const t = this.state.time.elapsed
        // Loosely orbits 1.5–2.5m above/around the player
        const orbit = 1.6 + Math.sin(t * 0.4) * 0.3
        c.target.set(
            px + Math.cos(t * 0.7) * orbit,
            py + 1.6 + Math.sin(t * 0.5) * 0.3,
            pz + Math.sin(t * 0.6) * orbit
        )
        c.pos.lerp(c.target, 1 - Math.exp(-dt * 1.6))
        c.sprite.position.copy(c.pos)
        // Blinks more when idle
        c.blink += dt * (1.5 + idleness * 2.5)
        const flicker = 0.55 + 0.45 * (Math.sin(c.blink) * 0.5 + 0.5)
        c.mat.opacity = flicker
    }

    // ---------- Butterflies ----------
    _setButterflies()
    {
        this.butterflies = []
        const colors = [0xffa8d8, 0xa8d8ff, 0xfff0a8, 0xd8a8ff, 0xa8ffd8]
        for(let i = 0; i < this.cfg.butterflyCount; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.sparkleTex, color: colors[i % colors.length],
                transparent: true, opacity: 0.85,
                depthWrite: false, blending: THREE.NormalBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.setScalar(0.32)
            this.worldGroup.add(sprite)
            this.butterflies.push({
                sprite, mat,
                pos: new THREE.Vector3(),
                vel: new THREE.Vector3(),
                phase: this.rand() * Math.PI * 2,
                spawned: false,
            })
        }
    }

    _updateButterflies(dt, px, py, pz, breezeRadius, speed)
    {
        for(const b of this.butterflies)
        {
            if(!b.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 5 + this.rand() * (this.spawnRadius - 5)
                const elev = this.state.chunks.getElevationForPosition(px + Math.cos(a) * r, pz + Math.sin(a) * r) || 0
                b.pos.set(px + Math.cos(a) * r, elev + 0.6 + this.rand() * 1.2, pz + Math.sin(a) * r)
                b.vel.set((this.rand() - 0.5) * 0.6, 0, (this.rand() - 0.5) * 0.6)
                b.spawned = true
            }
            // Wander
            const t = this.state.time.elapsed
            b.vel.x += Math.sin(t * 1.3 + b.phase) * 0.25 * dt
            b.vel.z += Math.cos(t * 1.1 + b.phase * 1.4) * 0.25 * dt
            // Pushed away by player breeze
            const dx = b.pos.x - px, dz = b.pos.z - pz
            const dist = Math.hypot(dx, dz)
            if(dist < breezeRadius * 0.7 && speed > 0.2)
            {
                const inv = 1 / Math.max(dist, 0.0001)
                const fall = 1 - dist / (breezeRadius * 0.7)
                b.vel.x += dx * inv * fall * (speed + 0.5) * 1.2 * dt
                b.vel.z += dz * inv * fall * (speed + 0.5) * 1.2 * dt
                b.vel.y += fall * 0.6 * dt
            }
            b.vel.multiplyScalar(0.97)
            b.pos.addScaledVector(b.vel, dt * 2.0)
            // Gentle flap (scale wobble)
            const flap = 0.95 + Math.sin(t * 14 + b.phase) * 0.18
            b.sprite.scale.setScalar(0.32 * flap)
            b.sprite.position.copy(b.pos)
            // Slight gravity to keep low
            b.vel.y -= dt * 0.4
            const elev = this.state.chunks.getElevationForPosition(b.pos.x, b.pos.z) || 0
            if(b.pos.y < elev + 0.4) { b.pos.y = elev + 0.4; b.vel.y = Math.max(b.vel.y, 0) }
            if(Math.hypot(b.pos.x - px, b.pos.z - pz) > this.recycleRadius) b.spawned = false
        }
    }

    // ---------- Glowing mushrooms ----------
    _setMushrooms()
    {
        this.mushrooms = []
        const stemGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.18, 6)
        const stemMat = new THREE.MeshBasicMaterial({ color: 0xeae0c8 })
        const capGeo = new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
        for(let i = 0; i < this.cfg.mushroomCount; i++)
        {
            const ringGroup = new THREE.Group()
            const capMat = new THREE.MeshBasicMaterial({
                color: new THREE.Color().setHSL(0.55 + this.rand() * 0.15, 0.6, 0.65),
                transparent: true, opacity: 0.95
            })
            const ringSize = 3 + Math.floor(this.rand() * 4)
            for(let k = 0; k < ringSize; k++)
            {
                const ang = (k / ringSize) * Math.PI * 2
                const r = 0.4 + this.rand() * 0.4
                const stem = new THREE.Mesh(stemGeo, stemMat)
                stem.position.set(Math.cos(ang) * r, 0.09, Math.sin(ang) * r)
                stem.scale.setScalar(0.7 + this.rand() * 0.7)
                ringGroup.add(stem)
                const cap = new THREE.Mesh(capGeo, capMat)
                cap.position.set(Math.cos(ang) * r, 0.18 * stem.scale.y, Math.sin(ang) * r)
                cap.scale.setScalar(0.7 + this.rand() * 0.6)
                ringGroup.add(cap)
            }
            // Soft halo sprite below the ring
            const haloMat = new THREE.SpriteMaterial({
                map: this.sparkleTex, color: capMat.color,
                transparent: true, opacity: 0,
                depthWrite: false, blending: THREE.AdditiveBlending
            })
            const halo = new THREE.Sprite(haloMat)
            halo.scale.setScalar(2.4)
            halo.position.y = 0.05
            ringGroup.add(halo)
            this.worldGroup.add(ringGroup)
            this.mushrooms.push({ group: ringGroup, capMat, haloMat, spawned: false })
        }
    }

    _updateMushrooms(dt, px, py, pz)
    {
        for(const m of this.mushrooms)
        {
            if(!m.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 6 + this.rand() * (this.spawnRadius - 6)
                const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(x, z) || 0
                m.group.position.set(x, elev, z)
                m.group.rotation.y = this.rand() * Math.PI * 2
                m.spawned = true
            }
            const dx = m.group.position.x - px, dz = m.group.position.z - pz
            const dist = Math.hypot(dx, dz)
            const near = Math.max(0, 1 - dist / 8)
            const t = this.state.time.elapsed
            const pulse = 0.4 + 0.6 * (Math.sin(t * 1.4 + m.group.position.x) * 0.5 + 0.5)
            m.haloMat.opacity = near * pulse * 0.85
            // Subtle cap glow
            m.capMat.opacity = 0.85 + near * 0.15 * pulse
            if(dist > this.recycleRadius) m.spawned = false
        }
    }

    // ---------- Cherry blossom trees ----------
    _setBlossomTrees()
    {
        this.trees = []
        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 2.4, 7)
        const trunkMat = new THREE.MeshBasicMaterial({ color: 0x4d3326 })
        const canopyGeo = new THREE.SphereGeometry(1.2, 14, 10)
        for(let i = 0; i < this.cfg.blossomTreeCount; i++)
        {
            const g = new THREE.Group()
            const trunk = new THREE.Mesh(trunkGeo, trunkMat)
            trunk.position.y = 1.2
            g.add(trunk)
            // 3 stacked canopies for fluffy look
            const canopyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.95 + this.rand() * 0.04, 0.55, 0.78) })
            for(let k = 0; k < 3; k++)
            {
                const c = new THREE.Mesh(canopyGeo, canopyMat)
                c.position.set((this.rand() - 0.5) * 0.4, 2.2 + k * 0.5, (this.rand() - 0.5) * 0.4)
                c.scale.setScalar(0.85 + this.rand() * 0.4)
                g.add(c)
            }
            this.worldGroup.add(g)
            this.trees.push({ group: g, spawned: false })
        }

        // Petal sprite pool (shared)
        this.petals = []
        for(let i = 0; i < this.cfg.petalPoolSize; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.petalTex, color: 0xffc8dc,
                transparent: true, opacity: 0,
                depthWrite: false
            })
            const s = new THREE.Sprite(mat)
            s.scale.setScalar(0.18)
            s.visible = false
            this.worldGroup.add(s)
            this.petals.push({ sprite: s, mat, active: false, life: 0, maxLife: 0, vx: 0, vy: 0, vz: 0, phase: 0 })
        }
    }

    _spawnPetalAt(x, y, z, driftX, driftZ)
    {
        for(const p of this.petals)
        {
            if(p.active) continue
            p.active = true
            p.life = 0
            p.maxLife = 2.6 + this.rand() * 1.6
            p.sprite.visible = true
            p.sprite.position.set(x + (this.rand() - 0.5) * 0.4, y, z + (this.rand() - 0.5) * 0.4)
            p.vx = driftX * 0.6 + (this.rand() - 0.5) * 0.5
            p.vz = driftZ * 0.6 + (this.rand() - 0.5) * 0.5
            p.vy = -0.15 - this.rand() * 0.2
            p.phase = this.rand() * Math.PI * 2
            p.mat.opacity = 0.95
            return
        }
    }

    _updateTrees(dt, px, py, pz, vx, vz, speed)
    {
        for(const tr of this.trees)
        {
            if(!tr.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 10 + this.rand() * (this.spawnRadius - 10)
                const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(x, z) || 0
                tr.group.position.set(x, elev, z)
                tr.group.rotation.y = this.rand() * Math.PI * 2
                tr.spawned = true
            }
            // When player passes, shed petals
            const dx = tr.group.position.x - px, dz = tr.group.position.z - pz
            const dist = Math.hypot(dx, dz)
            if(dist < 6 && speed > 1.5 && this._petalTimer <= 0)
            {
                this._spawnPetalAt(tr.group.position.x, tr.group.position.y + 2.6, tr.group.position.z, vx, vz)
                this._petalTimer = 0.06
            }
            if(dist > this.recycleRadius) tr.spawned = false
        }

        this._petalTimer -= dt
        for(const p of this.petals)
        {
            if(!p.active) continue
            p.life += dt
            const t = p.life / p.maxLife
            if(t >= 1) { p.active = false; p.sprite.visible = false; continue }
            p.phase += dt * 3
            p.sprite.position.x += (p.vx + Math.sin(p.phase) * 0.3) * dt
            p.sprite.position.y += p.vy * dt
            p.sprite.position.z += (p.vz + Math.cos(p.phase) * 0.3) * dt
            p.mat.opacity = 0.95 * (1 - t)
            p.sprite.material.rotation = p.phase
        }
    }

    // ---------- Reflective ponds ----------
    _setPonds()
    {
        this.ponds = []
        const geo = new THREE.CircleGeometry(1, 24)
        for(let i = 0; i < this.cfg.pondCount; i++)
        {
            const tex = this._makePondTexture()
            const mat = new THREE.MeshBasicMaterial({
                map: tex, transparent: true, opacity: 0.88, depthWrite: false
            })
            const m = new THREE.Mesh(geo, mat)
            m.rotation.x = -Math.PI / 2
            this.worldGroup.add(m)
            this.ponds.push({ mesh: m, mat, scale: 1.2 + this.rand() * 1.4, spawned: false })
        }
    }

    _makePondTexture()
    {
        const s = 128
        const c = document.createElement('canvas'); c.width = c.height = s
        const ctx = c.getContext('2d')
        const r = this.rand
        // Dark water disc
        const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        grad.addColorStop(0, '#0c1e3a')
        grad.addColorStop(0.85, '#0a162b')
        grad.addColorStop(1, 'rgba(10,22,43,0)')
        ctx.fillStyle = grad
        ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2 - 1, 0, Math.PI * 2); ctx.fill()
        // Reflected stars (seeded — deterministic per daily seed)
        ctx.fillStyle = 'rgba(220,235,255,0.85)'
        for(let i = 0; i < 18; i++)
        {
            const a = r() * Math.PI * 2
            const rr = r() * (s / 2 - 6)
            ctx.beginPath(); ctx.arc(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr, 0.6 + r() * 1.2, 0, Math.PI * 2); ctx.fill()
        }
        // Pale moon reflection blur
        ctx.fillStyle = 'rgba(245,238,210,0.18)'
        ctx.beginPath(); ctx.ellipse(s / 2 + 8, s / 2 - 6, 12, 4, 0.2, 0, Math.PI * 2); ctx.fill()
        return new THREE.CanvasTexture(c)
    }

    _updatePonds(dt, px, py, pz)
    {
        for(const p of this.ponds)
        {
            if(!p.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 12 + this.rand() * (this.spawnRadius - 12)
                const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(x, z) || 0
                p.mesh.position.set(x, elev + 0.04, z)
                p.mesh.scale.setScalar(p.scale)
                p.spawned = true
            }
            const dx = p.mesh.position.x - px, dz = p.mesh.position.z - pz
            if(Math.hypot(dx, dz) > this.recycleRadius) p.spawned = false
        }
    }

    // ---------- Wishing dandelions ----------
    _setWishingDandelions()
    {
        this.wishes = []
        const stemGeo = new THREE.CylinderGeometry(0.018, 0.030, 1.6, 6)
        const stemMat = new THREE.MeshBasicMaterial({ color: 0x4d7a3a })
        for(let i = 0; i < this.cfg.wishingDandelionCount; i++)
        {
            const g = new THREE.Group()
            const stem = new THREE.Mesh(stemGeo, stemMat)
            stem.position.y = 0.8
            g.add(stem)
            // Glowing puff core
            const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe0c8 })
            const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), coreMat)
            core.position.y = 1.7
            g.add(core)
            const haloMat = new THREE.SpriteMaterial({
                map: this.sparkleTex, color: 0xffb070,
                transparent: true, opacity: 0.7,
                depthWrite: false, blending: THREE.AdditiveBlending
            })
            const halo = new THREE.Sprite(haloMat)
            halo.scale.setScalar(1.8)
            halo.position.y = 1.7
            g.add(halo)
            this.worldGroup.add(g)
            this.wishes.push({ group: g, core, coreMat, halo, haloMat, spawned: false, used: false, phase: this.rand() * Math.PI * 2 })
        }
    }

    _grantWish(wish)
    {
        wish.used = true
        const now = this.state.time.elapsed
        this.state.wish = { until: now + 8, kind: 'glow' }
        // Burst extra fireflies near player
        const px = this.state.player.position.current[0]
        const py = this.state.player.position.current[1]
        const pz = this.state.player.position.current[2]
        let count = 0
        for(const f of this.fireflies)
        {
            if(count >= 14) break
            const a = this.rand() * Math.PI * 2
            const r = 1 + this.rand() * 3
            f.pos.set(px + Math.cos(a) * r, py + 0.6 + this.rand() * 1.8, pz + Math.sin(a) * r)
            f.vel.set((this.rand() - 0.5) * 1.5, this.rand() * 0.7, (this.rand() - 0.5) * 1.5)
            f.spawned = true
            count++
        }
        this._chime(720, 0.6)
        this.state.lastToast = { kind: 'wish', text: '✦ A wish takes flight ✦', age: 0, life: 4 }
        this.state.addScore(50)
    }

    _updateWishes(dt, px, py, pz)
    {
        for(const w of this.wishes)
        {
            if(!w.spawned)
            {
                // Rare: spawn far so the player has to wander into them
                const a = this.rand() * Math.PI * 2
                const r = 18 + this.rand() * (this.spawnRadius - 18)
                const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(x, z) || 0
                w.group.position.set(x, elev, z)
                w.spawned = true
                w.used = false
            }
            w.phase += dt * 2
            const pulse = 0.5 + 0.5 * (Math.sin(w.phase) * 0.5 + 0.5)
            w.haloMat.opacity = (w.used ? 0.0 : 0.7 * pulse)
            w.coreMat.color.setHSL(0.10 + Math.sin(w.phase * 0.5) * 0.06, 0.55, 0.72)
            const dx = w.group.position.x - px, dz = w.group.position.z - pz
            const dist = Math.hypot(dx, dz)
            if(!w.used && dist < 2.5) this._grantWish(w)
            if(w.used)
            {
                w.group.scale.multiplyScalar(0.96)
                if(w.group.scale.x < 0.05) { w.group.scale.setScalar(1); w.spawned = false }
            }
            if(dist > this.recycleRadius * 1.5) { w.group.scale.setScalar(1); w.spawned = false }
        }
    }

    // ---------- Music seeds ----------
    _setMusicSeeds()
    {
        this.notes = []
        for(let i = 0; i < this.cfg.musicSeedCount; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.noteTex, color: 0xfff2cf,
                transparent: true, opacity: 0.95,
                depthWrite: false, blending: THREE.AdditiveBlending
            })
            const s = new THREE.Sprite(mat)
            s.scale.setScalar(0.55)
            this.worldGroup.add(s)
            this.notes.push({ sprite: s, mat, spawned: false, collected: false, phase: this.rand() * Math.PI * 2 })
        }
        // Pentatonic melody (D minor pentatonic, pleasant + ambient)
        this.melody = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99]
    }

    _updateNotes(dt, px, py, pz)
    {
        for(const n of this.notes)
        {
            if(!n.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 8 + this.rand() * (this.spawnRadius - 8)
                const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(x, z) || 0
                n.sprite.position.set(x, elev + 1.2, z)
                n.spawned = true
                n.collected = false
                n.mat.opacity = 0.95
                n.sprite.scale.setScalar(0.55)
            }
            n.phase += dt * 1.5
            n.sprite.position.y += Math.sin(n.phase) * 0.005
            if(!n.collected)
            {
                const dx = n.sprite.position.x - px, dz = n.sprite.position.z - pz
                const dist = Math.hypot(dx, dz, n.sprite.position.y - py)
                if(dist < 1.4)
                {
                    n.collected = true
                    const idx = this._melodyIndex % this.melody.length
                    this._chime(this.melody[idx], 0.5, 'sine')
                    this._melodyIndex++
                    if(this.state) this.state.melodyNotes = this._melodyIndex
                    this.state.addScore(8)
                }
            }
            else
            {
                n.sprite.position.y += dt * 1.2
                n.sprite.scale.multiplyScalar(1.04)
                n.mat.opacity *= 0.94
                if(n.mat.opacity < 0.03) n.spawned = false
            }
            const dx = n.sprite.position.x - px, dz = n.sprite.position.z - pz
            if(Math.hypot(dx, dz) > this.recycleRadius) n.spawned = false
        }
    }

    // ---------- Glow trail ----------
    _setGlowTrail()
    {
        this.trail = { points: [], maxPoints: 60 }
        const positions = new Float32Array(this.trail.maxPoints * 3)
        const colors = new Float32Array(this.trail.maxPoints * 3)
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
        const mat = new THREE.LineBasicMaterial({
            vertexColors: true, transparent: true, opacity: 0.85,
            depthWrite: false, blending: THREE.AdditiveBlending
        })
        const line = new THREE.Line(geo, mat)
        line.frustumCulled = false
        this.worldGroup.add(line)
        this.trail.geometry = geo
        this.trail.material = mat
        this.trail.line = line
        this.trail.timer = 0
    }

    _updateTrail(dt, px, py, pz, speed)
    {
        this.trail.timer += dt
        const wishActive = this.state.wish && this.state.time.elapsed < this.state.wish.until
        const bright = wishActive ? 1.4 : Math.min(1, speed / 8)
        if(this.trail.timer > 0.06)
        {
            this.trail.timer = 0
            this.trail.points.push({ x: px, y: py + 0.6, z: pz, age: 0, b: bright })
            if(this.trail.points.length > this.trail.maxPoints) this.trail.points.shift()
        }
        const positions = this.trail.geometry.attributes.position.array
        const colors = this.trail.geometry.attributes.color.array
        for(let i = 0; i < this.trail.points.length; i++)
        {
            const p = this.trail.points[i]
            p.age += dt
            const fade = Math.max(0, 1 - p.age / 1.6)
            positions[i * 3] = p.x
            positions[i * 3 + 1] = p.y
            positions[i * 3 + 2] = p.z
            const intensity = fade * p.b
            colors[i * 3] = 0.7 * intensity
            colors[i * 3 + 1] = 0.95 * intensity
            colors[i * 3 + 2] = 1.0 * intensity
        }
        this.trail.geometry.setDrawRange(0, this.trail.points.length)
        this.trail.geometry.attributes.position.needsUpdate = true
        this.trail.geometry.attributes.color.needsUpdate = true
    }

    // ---------- Hidden landmarks ----------
    _setLandmarks()
    {
        this.landmarks = []
        // Place a few landmarks at fixed seeded positions (very large world coords)
        for(let i = 0; i < this.cfg.landmarkCount; i++)
        {
            const a = this.rand() * Math.PI * 2
            const r = 30 + this.rand() * 220
            const name = LANDMARK_NAMES[i % LANDMARK_NAMES.length]
            this.landmarks.push({
                x: Math.cos(a) * r, z: Math.sin(a) * r,
                name, discovered: false, lastVisible: 0,
            })
        }
        this._activeLandmark = null
    }

    _updateLandmarks(dt, px, py, pz)
    {
        let nearest = null, nearestDist = Infinity
        for(const lm of this.landmarks)
        {
            const dx = lm.x - px, dz = lm.z - pz
            const d = Math.hypot(dx, dz)
            if(d < 6 && d < nearestDist) { nearestDist = d; nearest = lm }
        }
        if(nearest && !nearest.discovered)
        {
            nearest.discovered = true
            this.state.addScore(25)
        }
        // Surface for UI
        this.state.activeLandmark = nearest ? { name: nearest.name, fade: Math.max(0, 1 - nearestDist / 6) } : null
    }

    // ---------- Wind chimes ----------
    _setWindChimes()
    {
        this.chimes = []
        for(let i = 0; i < this.cfg.windChimeCount; i++)
        {
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0xb8e8ff, transparent: true, opacity: 0,
                depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
            })
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 32), ringMat)
            ring.rotation.x = -Math.PI / 2
            ring.visible = false
            this.worldGroup.add(ring)
            this.chimes.push({
                ring, ringMat,
                spawned: false, triggered: false,
                cooldown: 0, freq: 440 + this.rand() * 350,
                rippleScale: 0.5, rippleAlpha: 0,
            })
        }
    }

    _updateChimes(dt, px, py, pz)
    {
        for(const c of this.chimes)
        {
            if(!c.spawned)
            {
                const a = this.rand() * Math.PI * 2
                const r = 8 + this.rand() * (this.spawnRadius - 8)
                const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(x, z) || 0
                c.ring.position.set(x, elev + 0.05, z)
                c.spawned = true
                c.triggered = false
                c.cooldown = 0
            }
            c.cooldown -= dt
            const dx = c.ring.position.x - px, dz = c.ring.position.z - pz
            const dist = Math.hypot(dx, dz)
            if(!c.triggered && c.cooldown <= 0 && dist < 1.6)
            {
                c.triggered = true
                c.cooldown = 4
                c.rippleScale = 0.5
                c.rippleAlpha = 0.85
                c.ring.visible = true
                this._chime(c.freq, 0.4, 'sine', 0.06)
                this.state.addScore(3)
            }
            if(c.triggered)
            {
                c.rippleScale += dt * 4
                c.rippleAlpha *= 0.94
                c.ring.scale.setScalar(c.rippleScale)
                c.ringMat.opacity = c.rippleAlpha
                if(c.rippleAlpha < 0.04) { c.triggered = false; c.ring.visible = false }
            }
            if(dist > this.recycleRadius) c.spawned = false
        }
    }

    // ---------- Calming rain ----------
    _setRain()
    {
        this.rain = { drops: [], active: false, pooled: 0 }
        for(let i = 0; i < this.cfg.rainPoolSize; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.dropTex, color: 0xc8e0ff,
                transparent: true, opacity: 0,
                depthWrite: false
            })
            const s = new THREE.Sprite(mat)
            s.scale.set(0.04, 0.18, 1)
            s.visible = false
            this.worldGroup.add(s)
            this.rain.drops.push({ sprite: s, mat, x: 0, y: 0, z: 0, vy: 0, active: false })
        }
    }

    _updateRain(dt, px, py, pz)
    {
        this._rainTimer -= dt
        if(this._rainTimer <= 0 && !this._rainActive)
        {
            this._rainActive = true
            this._rainEndTimer = 30 + this.rand() * 40
        }
        if(this._rainActive)
        {
            this._rainEndTimer -= dt
            // Spawn a few drops per frame
            let need = Math.floor(40 * dt)
            for(const d of this.rain.drops)
            {
                if(need <= 0) break
                if(d.active) continue
                d.active = true
                d.x = px + (this.rand() - 0.5) * 50
                d.z = pz + (this.rand() - 0.5) * 50
                d.y = py + 12 + this.rand() * 4
                d.vy = -8 - this.rand() * 4
                d.sprite.visible = true
                d.mat.opacity = 0.55
                need--
            }
            if(this._rainEndTimer <= 0)
            {
                this._rainActive = false
                this._rainTimer = 120 + this.rand() * 180
            }
        }
        for(const d of this.rain.drops)
        {
            if(!d.active) continue
            d.y += d.vy * dt
            d.sprite.position.set(d.x, d.y, d.z)
            const elev = this.state.chunks.getElevationForPosition(d.x, d.z) || 0
            if(d.y < elev + 0.05)
            {
                d.active = false
                d.sprite.visible = false
            }
        }
        // Soft ambient flag for HUD/audio
        this.state.raining = this._rainActive
    }

    // ---------- Aurora ----------
    _setAurora()
    {
        const tex = this._makeAuroraTexture()
        const mat = new THREE.MeshBasicMaterial({
            map: tex, transparent: true, opacity: 0,
            depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
        })
        const geo = new THREE.PlaneGeometry(800, 220, 1, 1)
        const mesh = new THREE.Mesh(geo, mat)
        mesh.position.set(0, 220, -360)
        mesh.rotation.x = -0.25
        this.skyGroup.add(mesh)
        this.aurora = { mesh, mat, tex, t: 0 }
    }

    _makeAuroraTexture()
    {
        const w = 512, h = 128
        const c = document.createElement('canvas'); c.width = w; c.height = h
        const ctx = c.getContext('2d')
        ctx.clearRect(0, 0, w, h)
        const hueShift = this.cfg.auroraHue
        // Multiple soft ribbons
        for(let band = 0; band < 4; band++)
        {
            const grad = ctx.createLinearGradient(0, 0, 0, h)
            const hue1 = (hueShift * 360 + band * 12) % 360
            const hue2 = (hueShift * 360 + 80 + band * 18) % 360
            grad.addColorStop(0, `hsla(${hue1}, 80%, 60%, 0)`)
            grad.addColorStop(0.4, `hsla(${hue1}, 85%, 65%, 0.45)`)
            grad.addColorStop(0.7, `hsla(${hue2}, 80%, 60%, 0.30)`)
            grad.addColorStop(1, `hsla(${hue2}, 70%, 40%, 0)`)
            ctx.fillStyle = grad
            ctx.beginPath()
            ctx.moveTo(0, h)
            const yOff = 30 + band * 10
            for(let x = 0; x <= w; x += 8)
            {
                const y = yOff + Math.sin(x * 0.012 + band) * 14 + Math.sin(x * 0.04 + band * 2) * 8
                ctx.lineTo(x, y)
            }
            ctx.lineTo(w, h); ctx.closePath(); ctx.fill()
        }
        const t = new THREE.CanvasTexture(c)
        t.wrapS = THREE.RepeatWrapping
        return t
    }

    _updateAurora(dt)
    {
        if(!this.aurora) return
        this.aurora.t += dt
        // Slow fade in/out cycle (~3 minutes)
        const cycle = (Math.sin(this.aurora.t * 0.035) * 0.5 + 0.5) * 0.55
        // Stronger when the player faces north (aurora plane sits at -Z in skyGroup)
        let facing = 1
        try
        {
            const cam = this.view.camera && this.view.camera.instance
            if(cam)
            {
                cam.getWorldDirection(this._camDir)
                // Dot with north (0,0,-1); remap [-1..1] to [0.25..1]
                const d = -this._camDir.z
                facing = 0.25 + Math.max(0, d) * 0.75
            }
        }
        catch(e) { /* ignore */ }
        this.aurora.mat.opacity = cycle * facing
        // Drift texture
        this.aurora.tex.offset.x = (this.aurora.t * 0.005) % 1
    }

    // ---------- Sky lanterns ----------
    _setSkyLanterns()
    {
        this.lanterns = []
        for(let i = 0; i < this.cfg.lanternCount; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.lanternTex, color: 0xffc070,
                transparent: true, opacity: 0,
                depthWrite: false, blending: THREE.AdditiveBlending
            })
            const s = new THREE.Sprite(mat)
            s.scale.setScalar(8)
            this.skyGroup.add(s)
            this.lanterns.push({
                sprite: s, mat,
                x: (this.rand() - 0.5) * 400,
                y: -20 + this.rand() * 50,
                z: -150 - this.rand() * 200,
                vy: 1.5 + this.rand() * 1.0,
                phase: this.rand() * Math.PI * 2,
                seed: this.rand(),
            })
        }
    }

    _updateLanterns(dt)
    {
        for(const L of this.lanterns)
        {
            L.y += L.vy * dt
            L.phase += dt * 0.8
            L.sprite.position.set(L.x + Math.sin(L.phase) * 6, L.y + Math.sin(L.phase * 1.2) * 1, L.z)
            // Gentle pulse
            L.mat.opacity = 0.55 + 0.20 * Math.sin(L.phase * 1.6 + L.seed * 4)
            // Recycle: when too high, drop back
            if(L.y > 220) { L.y = -30; L.x = (this.rand() - 0.5) * 400; L.z = -150 - this.rand() * 200 }
        }
    }

    // ---------- Distant balloon ----------
    _setBalloon()
    {
        const mat = new THREE.SpriteMaterial({
            map: this.balloonTex, color: 0xffffff,
            transparent: true, opacity: 0,
            depthWrite: false
        })
        const s = new THREE.Sprite(mat)
        s.scale.setScalar(28)
        this.skyGroup.add(s)
        this.balloon = { sprite: s, mat, t: 0, active: false, x: -300, y: 60, z: -300, vx: 4 }
    }

    _updateBalloon(dt)
    {
        const b = this.balloon
        b.t += dt
        if(!b.active && b.t > 60)
        {
            b.active = true
            b.t = 0
            b.x = -350
            b.y = 50 + this.rand() * 50
            b.z = -350 + this.rand() * 100
            b.vx = 3 + this.rand() * 2
            b.mat.opacity = 0.55
        }
        if(b.active)
        {
            b.x += b.vx * dt
            b.y += Math.sin(b.t * 0.5) * 0.05
            b.sprite.position.set(b.x, b.y, b.z)
            if(b.x > 350) { b.active = false; b.t = 0; b.mat.opacity = 0 }
        }
    }

    // ---------- Constellations ----------
    _setConstellations()
    {
        this.constellations = []
        const skyDist = 380
        for(const c of CONSTELLATIONS)
        {
            // Build line geometry through points
            const positions = []
            for(const p of c.points)
            {
                positions.push(p[0] * skyDist, p[1] * skyDist, p[2] * skyDist)
            }
            const geo = new THREE.BufferGeometry()
            geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
            const mat = new THREE.LineBasicMaterial({
                color: 0x9fc8ff, transparent: true, opacity: 0,
                depthWrite: false, blending: THREE.AdditiveBlending
            })
            const line = new THREE.Line(geo, mat)
            line.frustumCulled = false
            this.skyGroup.add(line)
            // Star sprites at vertices
            const starSprites = []
            for(const p of c.points)
            {
                const sm = new THREE.SpriteMaterial({
                    map: this.sparkleTex, color: 0xffffff,
                    transparent: true, opacity: 0,
                    depthWrite: false, blending: THREE.AdditiveBlending
                })
                const s = new THREE.Sprite(sm)
                s.scale.setScalar(3.5)
                s.position.set(p[0] * skyDist, p[1] * skyDist, p[2] * skyDist)
                this.skyGroup.add(s)
                starSprites.push({ sprite: s, mat: sm })
            }
            this.constellations.push({ line, mat, starSprites, name: c.name, phase: this.rand() * Math.PI * 2 })
        }
    }

    _updateConstellations(dt)
    {
        for(const c of this.constellations)
        {
            c.phase += dt * 0.05
            const fade = 0.5 + 0.5 * Math.sin(c.phase)
            c.mat.opacity = fade * 0.55
            for(const s of c.starSprites) s.mat.opacity = 0.4 + fade * 0.5
        }
    }

    // ---------- Audio (Web Audio synth, no files needed) ----------
    _ensureAudio()
    {
        if(this._audioCtx) return
        try
        {
            const Ctx = window.AudioContext || window.webkitAudioContext
            this._audioCtx = new Ctx()
            this._masterGain = this._audioCtx.createGain()
            this._masterGain.gain.value = 0.18
            this._masterGain.connect(this._audioCtx.destination)
        }
        catch(e) { /* ignore */ }
    }

    _chime(freq, dur = 0.5, type = 'sine', attack = 0.01)
    {
        this._ensureAudio()
        if(!this._audioCtx || this.state.muted) return
        const ctx = this._audioCtx
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = type
        osc.frequency.value = freq
        const now = ctx.currentTime
        gain.gain.setValueAtTime(0, now)
        gain.gain.linearRampToValueAtTime(0.5, now + attack)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
        osc.connect(gain).connect(this._masterGain)
        osc.start(now)
        osc.stop(now + dur + 0.05)
        // Light overtone for bell
        const osc2 = ctx.createOscillator()
        const g2 = ctx.createGain()
        osc2.type = 'sine'
        osc2.frequency.value = freq * 2
        g2.gain.setValueAtTime(0, now)
        g2.gain.linearRampToValueAtTime(0.18, now + attack + 0.02)
        g2.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.8)
        osc2.connect(g2).connect(this._masterGain)
        osc2.start(now)
        osc2.stop(now + dur + 0.05)
    }

    // ---------- Main update ----------
    update()
    {
        // Skip everything when paused / in photo mode (world is frozen)
        if(this.state.paused) return

        const dt = Math.min(this.state.time.delta, 0.1)
        const player = this.state.player
        const px = player.position.current[0]
        const py = player.position.current[1]
        const pz = player.position.current[2]
        const speed = Math.hypot(player.velocity[0], player.velocity[2])
        const idleness = Math.max(0, 1 - speed / 4)
        const breezeRadius = player.breezeRadius || 8

        this.skyGroup.position.set(px, py, pz)

        this._updateFireflies(dt, px, py, pz, idleness)
        this._updateCompanion(dt, px, py, pz, idleness)
        this._updateButterflies(dt, px, py, pz, breezeRadius, speed)
        this._updateMushrooms(dt, px, py, pz)
        this._updateTrees(dt, px, py, pz, player.velocity[0], player.velocity[2], speed)
        this._updatePonds(dt, px, py, pz)
        this._updateWishes(dt, px, py, pz)
        this._updateNotes(dt, px, py, pz)
        this._updateTrail(dt, px, py, pz, speed)
        this._updateLandmarks(dt, px, py, pz)
        this._updateChimes(dt, px, py, pz)
        this._updateRain(dt, px, py, pz)
        this._updateAurora(dt)
        this._updateLanterns(dt)
        this._updateBalloon(dt)
        this._updateConstellations(dt)

        // Haiku trigger
        this._haikuTimer -= dt
        if(this._haikuTimer <= 0)
        {
            const h = HAIKUS[Math.floor(this.rand() * HAIKUS.length)]
            this.state.activeHaiku = { lines: h, age: 0, life: 9 }
            this._haikuTimer = 35 + this.rand() * 30
        }
        if(this.state.activeHaiku)
        {
            this.state.activeHaiku.age += dt
            if(this.state.activeHaiku.age > this.state.activeHaiku.life) this.state.activeHaiku = null
        }
    }
}
