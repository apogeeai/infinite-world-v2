import State from '@/State/State.js'

const SOUND_LABELS = {
    greenNoise: 'Green Noise',
    wind:       'Wind',
    leaves:     'Leaves',
    ocean:      'Ocean',
    crickets:   'Crickets',
}

export default class UI
{
    constructor()
    {
        this.state = State.getInstance()
        this._buildDom()
        this._setupAudio()
        this._wireEvents()
    }

    _buildDom()
    {
        const root = document.createElement('div')
        root.className = 'hud'
        root.innerHTML = `
            <div class="hud-top-left">
                <div class="hud-card hud-stats">
                    <div class="hud-label">Score</div>
                    <div class="hud-score" data-score>0</div>
                    <div class="hud-level-row">
                        <span class="hud-level-badge" data-level>Lv 1</span>
                        <span class="hud-level-xp" data-level-xp>0 / 500</span>
                    </div>
                    <div class="hud-progress hud-level-bar"><div class="hud-progress-fill" data-level-fill></div></div>
                </div>
            </div>
            <div class="hud-top-right">
                <div class="hud-card hud-mission" data-mission-card>
                    <div class="hud-label">Mission</div>
                    <div class="hud-mission-title" data-mission-title>—</div>
                    <div class="hud-progress"><div class="hud-progress-fill" data-mission-fill></div></div>
                    <div class="hud-mission-progress" data-mission-progress>0 / 0</div>
                </div>
                <div class="hud-zen" data-zen-line>Zen Mode: drift, breathe, explore</div>
            </div>
            <div class="hud-bottom-center">
                <div class="hud-card hud-breeze">
                    <div class="hud-label">Breeze</div>
                    <div class="hud-breeze-bar"><div class="hud-breeze-fill" data-breeze-fill></div></div>
                </div>
            </div>
            <div class="hud-bottom-left">
                <div class="hud-card hud-soundboard">
                    <div class="hud-label">Sounds <span class="hud-sound-mode" data-sound-mode>green noise</span></div>
                    <div class="hud-sound-buttons">
                        <button data-sound="greenNoise">Green Noise</button>
                        <button data-sound="wind">Wind</button>
                        <button data-sound="leaves">Leaves</button>
                        <button data-sound="ocean">Ocean</button>
                        <button data-sound="crickets">Crickets</button>
                        <button data-sound="mute">Mute</button>
                    </div>
                </div>
            </div>
            <div class="hud-hint">Press H to hide • Z zen • M mute • Esc pause</div>
            <div class="hud-toast" data-toast></div>
            <div class="hud-summary" data-summary>
                <div class="hud-summary-panel">
                    <div class="hud-summary-eyebrow">Break complete</div>
                    <div class="hud-summary-title">The meadow feels lighter.</div>
                    <div class="hud-summary-score">
                        <div class="hud-label">Final Score</div>
                        <div class="hud-summary-score-value" data-summary-score>0</div>
                    </div>
                    <ul class="hud-summary-missions" data-summary-missions></ul>
                    <div class="hud-summary-breath">Take a slow breath in… and gently out.</div>
                    <div class="hud-summary-actions">
                        <button data-summary-zen>Keep drifting (Zen)</button>
                        <button data-summary-restart>Begin new break</button>
                    </div>
                </div>
            </div>
        `

        // Pause overlay lives OUTSIDE the HUD root so it remains visible even when the HUD is hidden
        const pause = document.createElement('div')
        pause.className = 'hud-pause'
        pause.setAttribute('data-pause-overlay', '')
        pause.innerHTML = `
            <div class="hud-pause-panel">
                <div class="hud-pause-title">Paused</div>
                <button data-pause-resume>Resume</button>
                <button data-pause-zen>Toggle Zen Mode</button>
                <button data-pause-hud>Toggle HUD</button>
                <div class="hud-pause-section">
                    <div class="hud-label">Sounds <span class="hud-sound-mode" data-pause-sound-mode>green noise</span></div>
                    <div class="hud-sound-buttons">
                        <button data-sound="greenNoise">Green Noise</button>
                        <button data-sound="wind">Wind</button>
                        <button data-sound="leaves">Leaves</button>
                        <button data-sound="ocean">Ocean</button>
                        <button data-sound="crickets">Crickets</button>
                        <button data-sound="mute">Mute</button>
                    </div>
                </div>
                <div class="hud-pause-controls">
                    <strong>Controls</strong><br>
                    WASD move • Space/E up • Q down • Ctrl boost<br>
                    H hide HUD • Z zen • M mute • Esc pause
                </div>
            </div>
        `

        document.body.appendChild(root)
        document.body.appendChild(pause)

        this.dom = {
            root,
            pause,
            score:           root.querySelector('[data-score]'),
            level:           root.querySelector('[data-level]'),
            levelXp:         root.querySelector('[data-level-xp]'),
            levelFill:       root.querySelector('[data-level-fill]'),
            missionCard:     root.querySelector('[data-mission-card]'),
            missionTitle:    root.querySelector('[data-mission-title]'),
            missionFill:     root.querySelector('[data-mission-fill]'),
            missionProgress: root.querySelector('[data-mission-progress]'),
            breezeFill:      root.querySelector('[data-breeze-fill]'),
            soundMode:       root.querySelector('[data-sound-mode]'),
            pauseSoundMode:  pause.querySelector('[data-pause-sound-mode]'),
            zenLine:         root.querySelector('[data-zen-line]'),
            toast:           root.querySelector('[data-toast]'),
            summary:         root.querySelector('[data-summary]'),
            summaryScore:    root.querySelector('[data-summary-score]'),
            summaryMissions: root.querySelector('[data-summary-missions]'),
            summaryZen:      root.querySelector('[data-summary-zen]'),
            summaryRestart:  root.querySelector('[data-summary-restart]'),
            pauseOverlay:    pause,
        }

        this.dom.summaryZen.addEventListener('click', () =>
        {
            this.state.zenMode = true
            this._summaryDismissed = true
        })
        this.dom.summaryRestart.addEventListener('click', () =>
        {
            this.state.resetMissions()
            this._summaryDismissed = false
        })
        this._summaryDismissed = false
        this._summaryVisible = false

        // Sound buttons (HUD + pause panel)
        const handleSoundButtons = (container) =>
        {
            container.querySelectorAll('[data-sound]').forEach(btn =>
            {
                btn.addEventListener('click', () =>
                {
                    const mode = btn.getAttribute('data-sound')
                    this.state.setSoundMode(mode)
                })
            })
        }
        handleSoundButtons(root)
        handleSoundButtons(pause)

        pause.querySelector('[data-pause-resume]').addEventListener('click', () => { this.state.paused = false })
        pause.querySelector('[data-pause-zen]').addEventListener('click',    () => { this.state.zenMode = !this.state.zenMode })
        pause.querySelector('[data-pause-hud]').addEventListener('click',    () => { this.state.hudHidden = !this.state.hudHidden })
    }

    _setupAudio()
    {
        // Lazy-create audio elements; gracefully no-op if files missing
        this.audio = {}
        const tracks = ['greenNoise', 'wind', 'leaves', 'ocean', 'crickets']
        for(const name of tracks)
        {
            try
            {
                const a = new Audio(`/sounds/${name}.mp3`)
                a.loop = true
                a.volume = 0
                a.preload = 'auto'
                a.addEventListener('error', () => { this._markSoundFailed(name) })
                this.audio[name] = a
            }
            catch(e) { /* graceful */ }
        }
        this._audioStarted = false
        // Browsers require user gesture before audio plays
        const startAudio = () =>
        {
            if(this._audioStarted) return
            this._audioStarted = true
            for(const name in this.audio)
            {
                const a = this.audio[name]
                a.play().catch(() => { /* missing file or blocked — fine */ })
            }
        }
        window.addEventListener('keydown', startAudio, { once: true })
        window.addEventListener('pointerdown', startAudio, { once: true })
    }

    _markSoundFailed(name)
    {
        if(!this.dom) return
        const sel = `[data-sound="${name}"]`
        document.querySelectorAll(sel).forEach(btn =>
        {
            btn.classList.add('is-failed')
            btn.title = `${SOUND_LABELS[name] || name} failed to load`
        })
    }

    _wireEvents()
    {
        // Nothing extra — state already toggles flags from controls events
    }

    _updateAudio()
    {
        const speed = Math.hypot(this.state.player.velocity[0], this.state.player.velocity[2])
        const muted = this.state.muted || this.state.paused
        const mode = this.state.soundMode
        for(const name in this.audio)
        {
            const a = this.audio[name]
            if(!a) continue
            let target = 0
            if(!muted && name === mode)
            {
                // Wind mode scales with breeze speed; other modes hold a calm steady volume
                if(name === 'wind') target = 0.1 + Math.min(speed / 8, 1) * 0.5
                else                target = 0.45
            }
            // smooth
            a.volume = a.volume + (target - a.volume) * 0.15
        }
    }

    update()
    {
        const s = this.state
        const player = s.player

        // Score + Level
        this.dom.score.textContent = Math.floor(s.score).toString()
        const li = s.levelInfo()
        this.dom.level.textContent = `Lv ${li.level}`
        this.dom.levelXp.textContent = `${Math.floor(s.score - li.current)} / ${li.next - li.current}`
        this.dom.levelFill.style.width = (li.progress * 100).toFixed(1) + '%'

        // Mission
        const mission = s.currentMission()
        if(mission)
        {
            this.dom.missionTitle.textContent = mission.title
            const pct = Math.min(1, mission.progress / mission.target)
            this.dom.missionFill.style.width = (pct * 100).toFixed(1) + '%'
            this.dom.missionProgress.textContent = `${Math.floor(mission.progress)} / ${mission.target}`
        }
        else
        {
            this.dom.missionTitle.textContent = 'All missions complete'
            this.dom.missionFill.style.width = '100%'
            this.dom.missionProgress.textContent = '✓'
        }

        // Breeze strength bar
        const horizSpeed = Math.hypot(player.velocity[0], player.velocity[2])
        this.dom.breezeFill.style.width = Math.min(100, (horizSpeed / 30) * 100).toFixed(1) + '%'

        // Sound mode label
        const muted = s.muted
        const modeLabel = muted ? 'muted' : (SOUND_LABELS[s.soundMode] || s.soundMode)
        this.dom.soundMode.textContent = modeLabel
        if(this.dom.pauseSoundMode) this.dom.pauseSoundMode.textContent = modeLabel

        // HUD visibility
        const hideAll = s.hudHidden
        this.dom.root.classList.toggle('is-hidden', hideAll)
        this.dom.root.classList.toggle('is-zen', s.zenMode)

        // Mission card hidden in zen mode (the small zen line shows instead)
        this.dom.missionCard.style.visibility = (s.zenMode || hideAll) ? 'hidden' : 'visible'
        this.dom.zenLine.style.display = s.zenMode ? 'block' : 'none'

        // Active sound button styling (both HUD and pause panel)
        const updateActive = (container) =>
        {
            container.querySelectorAll('[data-sound]').forEach(btn =>
            {
                const mode = btn.getAttribute('data-sound')
                const active = (mode === 'mute' && s.muted) || (mode === s.soundMode && !s.muted)
                btn.classList.toggle('is-active', active)
            })
        }
        updateActive(this.dom.root)
        updateActive(this.dom.pause)

        // Toast
        if(s.lastToast && !s.zenMode)
        {
            const t = s.lastToast.age / s.lastToast.life
            const opacity = Math.sin(Math.min(1, t * 2.5) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.7) / 0.3)
            this.dom.toast.textContent = s.lastToast.text
            this.dom.toast.style.opacity = Math.max(0, opacity).toFixed(2)
            this.dom.toast.style.display = 'block'
        }
        else
        {
            this.dom.toast.style.display = 'none'
        }

        // Pause overlay
        this.dom.pauseOverlay.style.display = s.paused ? 'flex' : 'none'

        // End-of-session summary card
        if(!s.allMissionsDone) this._summaryDismissed = false
        const showSummary = s.allMissionsDone && !this._summaryDismissed && !s.hudHidden
        if(showSummary && !this._summaryVisible)
        {
            this.dom.summaryScore.textContent = Math.floor(s.score).toString()
            this.dom.summaryMissions.innerHTML = s.missions.map(m =>
                `<li><span class="hud-summary-check">✓</span> ${m.title} <span class="hud-summary-reward">+${m.reward}</span></li>`
            ).join('')
        }
        this._summaryVisible = showSummary
        this.dom.summary.classList.toggle('is-visible', showSummary)

        // Audio
        this._updateAudio()
    }
}
