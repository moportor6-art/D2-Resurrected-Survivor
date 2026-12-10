/**
 * @module main
 * @description Top-level orchestrator. Owns the `Game` instance, the
 * fixed-step update loop, the spawn/wave director, the achievement check
 * heartbeat and the menu/state machine. This is the only module that
 * reaches into nearly every other one — keep new logic out of here when a
 * focused module fits.
 *
 * Dependencies: every other module under `src/`.
 *
 * Exports:
 *   - class Game
 *   - boot()              constructor + window-handle install
 *   - re-exports ACHIEVEMENTS, WAVES from data.js
 */

import { CONFIG, Difficulty, GameState, spawnRadius } from './config.js';
import { ACHIEVEMENTS, BOSSES, ENEMIES, WAVES, WEAPONS } from './data.js';
import {
    Enemy,
    ExpOrb,
    FloatingText,
    Particle,
    Player,
    findEnemyDef,
    registerWeaponClass
} from './entities.js';
import { Weapon } from './weapons.js';
import { villainOf } from './d2villains.js';
import { CLASS_TOKENS, Corpse, drawShadow, loadSprite, preloadAll, resetTintBudget, setExtraPreload, setSpriteSet, swapSpriteSet } from './d2sprites.js';
import { GFX, GfxPanel, AutoTuner, OptionsPanel, renderScale } from './gfx.js';
import { loadPotionPrefs, savePotionPrefs } from './rpg.js';
import { monsterHits, monsterLevel, ACT_TIME, MLVL } from './d2rules.js';
import { baseOf, loadItemAtlas, lootFilter } from './d2items.js';

// Juego de sprites según la calidad elegida (originales de D2 o mejorados con IA)
setSpriteSet(GFX.get().sprites);
import { D2CLASS, devastateStats } from './d2data.js';
import { D2Fx } from './d2combat.js';
import { D2Hud } from './d2hud.js';
import { D2Sfx } from './d2audio.js';
import { Updater } from './updater.js';
import { Act1 } from './d2act1.js';
import { PathUI } from './d2pathui.js';
import { pathById, PATH_FORCE_LEVEL, pathsFor } from './d2paths.js';
import { castableSupport, effLevel, fillSlots, storyHands, transformOf } from './d2skills.js';
import { confirmD2, confirmOpen, safeTap, tapGuard } from './d2confirm.js';
import { D2EscMenu, loadMenuAssets } from './d2menu.js';
import { installFront } from './d2front.js';
import { D2Music } from './d2music.js';
import { StoryWorld, survivorExpCurve } from './d2story.js';
import { NpcTalk } from './d2talk.js';
import { drawAutomap, loadAutomap, saveAutomap } from './d2automap.js';
import { ZOOMS, camCenter, clampZoom, loadCam, saveCam } from './d2camera.js';
import { applyRun, currentCharId, getChar, snapshotRun, updateChar } from './d2chars.js';
import { installHitHooks, proc as itemProc } from './d2hit.js';
import { SkillMissile, drawCharges, loadTree, skillInfo, tickAura, treeFor } from './d2skills.js';
import { SKILL_DB, isActive as isActiveSkill } from './d2skilldb.js';
import { D2TreeUI } from './d2tree.js';
import { CLASSES, RPG } from './rpg-data.js';
import { d2DropItems, generateUniqueCharm, rollDrops } from './rpg-items.js';
import { dropsReady, loadDrops, monKey, rollTC } from './d2drop.js';
/** 0.98: Survivor: probabilidad de que un monstruo tire su clase de tesoro de D2 (las hordas son enormes). */
const SURV_TC = { normal: 0.15, champion: 0.6, unique: 1 };
import { LootDrop, RpgState, loadClassPref, renderLootLabels } from './rpg.js';
import { loadFlippy, loadLootPrefs, saveLootPrefs } from './d2loot.js';
import { RpgUI } from './rpg-ui.js';
import { AudioEngine } from './audio.js';
import { InputManager } from './input.js';
import { HapticEngine } from './haptics.js';
import { loadKeymap, saveKeymap } from './keymap.js';
import { UI } from './ui.js';
import { FpsMeter, ShakeCamera } from './systems.js';
import { SpatialHash } from './spatial-hash.js';
import { Pool, resetFloatingText, resetParticle } from './pool.js';
import { EffectLayer } from './effects.js';
import { AchievementTracker } from './achievements.js';
import {
    SeededRng,
    accumulateTotals,
    getTouchButtonScale,
    loadSave,
    loadSpeedrunScores,
    recordHighScore,
    recordSpeedrunScore,
    resetSave,
    saveSave
} from './storage.js';
import { setLocale, t as _t } from './i18n.js';
import {
    DEFAULT_STAGE_ID,
    getBackgroundFor,
    getBossesFor,
    getStageModifiers,
    getWavesFor,
    pickWeighted
} from './stages.js';
import { dailyChallenge, saveDailyResult } from './daily.js';
import { TutorialState } from './tutorial.js';
import { ReplayPlayer, ReplayRecorder, loadReplay, saveReplay } from './replay.js';
import { KonamiDetector } from './konami.js';

registerWeaponClass(Weapon);

// ---------------------------------------------------------------------------
// Offscreen sprite cache. Pre-rasterising the tiny enemy sprites once and
// blitting the bitmap each frame is measurably faster than redoing the
// gradient/fill path every draw call. Cache key = `${id}-${size}`.
// ---------------------------------------------------------------------------
const SPRITE_CACHE = new Map();

function spriteKey(id, size) {
    return `${id}@${size}`;
}

function getEnemySprite(def, size) {
    const key = spriteKey(def.id, size);
    const cached = SPRITE_CACHE.get(key);
    if (cached) return cached;
    if (typeof document === 'undefined') return null; // SSR / test guard
    const pad = 4;
    const d = size * 2 + pad * 2;
    const off = document.createElement('canvas');
    off.width = d;
    off.height = d;
    const ox = d / 2;
    const oy = d / 2;
    const c = off.getContext('2d');
    c.fillStyle = def.color || '#ff4444';
    c.beginPath();
    c.arc(ox, oy, size, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath();
    c.arc(ox, oy, size * 0.5, 0, Math.PI * 2);
    c.fill();
    SPRITE_CACHE.set(key, off);
    return off;
}

export class Game {
    // 1.0: fuera de la partida en curso (pausa, panel, árbol…) se ocultan los avisos táctiles del mundo
    // («Hablar con…», «Usar punto de viaje», Portal): tocarlos abría menús encima de la pausa y te atrapaban.
    get state() {
        return this._state;
    }
    set state(v) {
        this._state = v;
        if (typeof document !== 'undefined') document.body?.classList.toggle('game-halted', v !== GameState.PLAYING);
    }
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.state = GameState.MENU;
        this.lastTime = 0;
        this.gameTime = 0;
        this.kills = 0;
        this.raf = 0;

        // Collections
        this.enemies = [];
        this.projectiles = [];
        this.enemyProjectiles = [];
        this.expOrbs = [];
        this.particles = [];
        this.floatingTexts = [];
        this.mines = [];
        this.lootDrops = [];
        this.corpses = [];
        this._dyingTimer = 0;

        this.player = null;
        // RPG layer (Diablo-II style). Null while the mode is off (speedrun,
        // daily, replay) so the base game is untouched.
        this.rpg = null;
        this._rpgOpen = false;

        // Systems
        this.spatial = new SpatialHash(CONFIG.SPATIAL_CELL_SIZE);
        this.camera = new ShakeCamera();
        this.fpsMeter = new FpsMeter();
        this.effects = new EffectLayer();

        // Object pools for the churny entities. `prealloc` avoids the
        // first-level burst triggering an allocation cascade.
        this.pools = {
            floatingText: new Pool(() => new FloatingText('', 0, 0, '#fff'), resetFloatingText, {
                maxSize: 256,
                prealloc: 32
            }),
            particle: new Pool(() => new Particle(0, 0, '#fff'), resetParticle, {
                maxSize: 512,
                prealloc: 64
            })
        };

        // Tab-visibility aware pause so resuming doesn't produce a huge dt.
        this._hiddenPaused = false;
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => this._onVisibilityChange());
        }

        // Save + settings
        this.save = loadSave();
        setLocale(this.save.settings.locale || 'es');
        if (this.save.settings.colorblind) document.body.classList.add('cb-mode');

        // Audio + input + UI
        this.audio = new AudioEngine(this.save.settings);
        this.music = new D2Music(this.save.settings); // 0.82: música original de D2
        {
            const av = this.audio.applyVolumes.bind(this.audio);
            this.audio.applyVolumes = () => (av(), this.music.refresh());
        }
        // Sonidos originales de D2. Los efectos sintetizados de la plantilla se
        // redirigen a ellos; la música sintetizada se apaga hasta la de D2 (0.6).
        this.sfx = new D2Sfx(() => {
            const st = this.save.settings;
            if (st.muted) return 0;
            return (st.masterVolume ?? 1) * (st.sfxVolume ?? 1);
        });
        this.hud = new D2Hud();
        this.d2Missiles = [];
        this.minions = [];
        this.fxList = [];
        this.d2Zones = [];
        this.d2Bolts = [];
        this.sentries = [];
        this.d2Staff = WEAPONS.D2_STAFF;
        this.tree = new D2TreeUI(this);
        loadTree();
        {
            const a = this.audio;
            const sf = this.sfx;
            a.hit = () => {};
            a.shoot = () => {};
            a.explosion = () => sf.play('explode', 0.5);
            a.pickup = () => sf.play('pickup', 0.4);
            a.levelUp = () => sf.play('levelup', 0.7, 0.3);
            a.damage = () => sf.play('hurt_' + (this.player?.anim?.tok || 'ba'), 0.55, 0.45);
            a.death = () => sf.play('death_' + (this.player?.anim?.tok || 'ba'), 0.8, 1);
            a.bossSpawn = () => sf.play('mattack_an', 0.8, 1);
            a.startMusic = () => {};
        }
        this._installHudInput();
        // Actualizador propio: consulta GitHub al abrir el juego (sin molestar si no hay nada)
        this.gfxPanel = new GfxPanel(this);
        loadItemAtlas();
        this.pathUI = new PathUI(this);
        const pct = (a) => a.map((v) => [v, `${Math.round(v * 100)} %`]);
        const yn = [[true, 'Sí'], [false, 'No']];
        this.potionPanel = new OptionsPanel(this, {
            title: 'POCIONES AUTOMÁTICAS',
            rows: [
                ['on', 'Pociones automáticas', yn],
                ['life', 'Vida', yn],
                ['lifeAt', 'Beber vida por debajo de', pct([0.3, 0.4, 0.45, 0.5, 0.6, 0.7])],
                ['mana', 'Maná', yn],
                ['manaAt', 'Beber maná por debajo de', pct([0.1, 0.2, 0.3, 0.4, 0.5])],
                ['rejuv', 'Rejuvenecedora (emergencia)', yn],
                ['rejuvAt', 'Rejuvenecedora por debajo de', pct([0.1, 0.15, 0.2, 0.25, 0.3])],
                ['antidote', 'Antídoto al estar envenenado', yn],
                ['thawing', 'Deshielo al estar enfriado', yn],
                ['order', 'Orden', [['small', 'Primero las pequeñas'], ['large', 'Primero las grandes']]]
            ],
            get: () => loadPotionPrefs(),
            change: (key, v) => savePotionPrefs({ ...loadPotionPrefs(), [key]: v }),
            note: () => 'Usa primero el cinturón y luego la mochila. Las pociones se apilan hasta 999.'
        });
        // 0.8: Sonido, Automapa y Controles (como las Opciones de D2)
        const vol = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => [v, `${Math.round(v * 100)} %`]);
        const snap = (v, d) => Math.round((v ?? d) * 10) / 10; // los deslizadores viejos guardaban cualquier valor
        this.soundPanel = new OptionsPanel(this, {
            title: 'SONIDO',
            rows: [
                ['masterVolume', 'Volumen general', vol],
                ['sfxVolume', 'Efectos', vol],
                ['musicVolume', 'Música', vol],
                ['musicEnabled', 'Música activada', yn],
                ['muted', 'Silenciar todo (M)', yn]
            ],
            get: () => {
                const st = this.save.settings;
                return { ...st, masterVolume: snap(st.masterVolume, 0.6), sfxVolume: snap(st.sfxVolume, 1), musicVolume: snap(st.musicVolume, 1), musicEnabled: st.musicEnabled !== false, muted: !!st.muted };
            },
            change: (key, v) => {
                this.save.settings[key] = v;
                saveSave(this.save);
                if (key === 'muted') this.audio.setMuted?.(v);
                if (key === 'musicEnabled') this.audio.toggleMusic(v);
                this.audio.applyVolumes();
            }
        });
        this.mapPanel = new OptionsPanel(this, {
            title: 'AUTOMAPA',
            rows: [
                ['on', 'Mostrar automapa', yn],
                ['size', 'Tamaño', [['s', 'Pequeño'], ['m', 'Mediano'], ['l', 'Grande']]],
                ['corner', 'Esquina', [['tl', 'Arriba a la izquierda'], ['tr', 'Arriba a la derecha']]],
                ['alpha', 'Opacidad', pct([0.4, 0.55, 0.7, 0.85, 1])],
                ['show', 'Monstruos', [['elite', 'Solo jefes y élites'], ['all', 'Todos']]]
            ],
            get: () => loadAutomap(),
            change: (key, v) => saveAutomap({ ...loadAutomap(), [key]: v }),
            note: () => 'Cruz blanca: tú. Naranja: jefes. Dorado: únicos. Azul: campeones. Puntos de color: botín único o de conjunto.'
        });
        // 0.975: modos de cámara (se guardan por modo: Historia y Survivor)
        this.camPanel = new OptionsPanel(this, {
            title: 'CÁMARA',
            rows: [
                ['zoom', 'Zoom', ZOOMS],
                ['look', 'Vista', [[true, 'Adelantada'], [false, 'Centrada']]],
                ['follow', 'Seguimiento', [['smooth', 'Suave'], ['rigid', 'Rígido']]],
                ['shake', 'Temblor', [[1, 'Normal'], [0.5, 'Reducido'], [0, 'Sin temblor']]]
            ],
            get: () => {
                const c = loadCam(this);
                return { ...c, zoom: ZOOMS.reduce((a, b) => (Math.abs(b[0] - c.zoom) < Math.abs(a[0] - c.zoom) ? b : a))[0] };
            },
            change: (key, v) => this.setCam({ [key]: v }),
            note: () => `Se guarda aparte para ${this.world || this.storyMode ? 'la Historia' : 'el Survivor'}. Adelantada: mira hacia donde caminas. Z cambia el zoom; en móvil, pellizca con dos dedos. Tab o tocar el minimapa: automapa grande.`
        });
        const ctrlRows = [['touchButtonScale', 'Tamaño de los botones táctiles', [[0.8, 'Pequeño'], [1, 'Normal'], [1.2, 'Grande']]]];
        if (this.haptics?.isSupported?.()) ctrlRows.push(['vibration', 'Vibración', yn]);
        this.ctrlPanel = new OptionsPanel(this, {
            title: 'CONFIGURAR CONTROLES',
            rows: ctrlRows,
            get: () => ({ touchButtonScale: this.save.settings.touchButtonScale ?? 1, vibration: this.save.settings.vibration !== false }),
            change: (key, v) => {
                this.save.settings[key] = v;
                saveSave(this.save);
                if (key === 'touchButtonScale') this._applyTouchScale();
            },
            actions: [['Cambiar teclas', () => this.openRemap()]],
            note: () => 'Táctil: el joystick aparece donde tocas. Teclado: WASD o flechas para moverte; C, T e I para personaje, habilidades e inventario.'
        });
        const lootOpts = [['all', 'Siempre'], ['important', 'Solo importantes'], ['none', 'Nunca']];
        this.lootPanel = new OptionsPanel(this, {
            title: 'BOTÍN Y FILTRO DE RECOGIDA',
            rows: [
                ['labels', 'Mostrar nombres en el suelo', lootOpts],
                ['walkPick', 'Recoger equipo al pasar por encima', yn],
                ['autoSell', 'Auto-vender lo que no quieres (al pasar)', yn],
                ['upgradesOnly', 'Normales, mágicos y raros: solo si mejoran lo tuyo', yn],
                ['unique', 'Recoger únicos', yn],
                ['set', 'Recoger de conjunto', yn],
                ['runeword', 'Recoger palabras rúnicas', yn],
                ['rare', 'Recoger raros', yn],
                ['magic', 'Recoger mágicos', yn],
                ['socketed', 'Recoger normales con ranuras', yn],
                ['normal', 'Recoger normales', yn],
                ['charm', 'Recoger hechizos (talismanes)', yn],
                ['rune', 'Recoger runas', yn],
                ['gem', 'Recoger gemas', yn],
                ['jewel', 'Recoger joyas', yn],
                ['potion', 'Recoger pociones', yn]
            ],
            get: () => loadLootPrefs(),
            change: (key, v) => saveLootPrefs({ ...loadLootPrefs(), [key]: v }),
            note: () => 'Lo que no se recoge se queda en el suelo con su nombre: tócalo para recogerlo. Con auto-vender se convierte en oro al pasar por encima.'
        });
        loadFlippy();
        installHitHooks();
        this.autoTuner = new AutoTuner(this);
        this.updater = new Updater();
        Updater.ready();
        setTimeout(() => this.updater.check({ silent: true }), 2500);
        document.getElementById('btnUpdate')?.addEventListener('click', () => this.updater.check({ silent: false }));
        const unlockSfx = () => this.sfx.unlock();
        window.addEventListener('pointerdown', unlockSfx);
        window.addEventListener('keydown', unlockSfx);
        window.addEventListener('touchstart', unlockSfx, { passive: true });
        this.input = new InputManager();
        // iter-19: haptic feedback engine. Reads the live save.settings ref
        // so toggling the Settings checkbox takes effect on the next event.
        this.haptics = new HapticEngine(this.save.settings);
        // iter-19: load custom keymap (or fall back to default WASD + arrows
        // + Esc/P + H/? + M) and hand it to the input manager. Persisted
        // changes from previous sessions are picked up here.
        this.keymap = loadKeymap();
        this.input.setKeymap(this.keymap);
        this.ui = new UI(this);
        // Traduce desde el arranque los textos fijos del HTML (por defecto, español).
        this.ui.onLocaleChanged?.();
        this.rpgUI = new RpgUI(this);
        this.rpgUI.mountClassPicker();
        this._installEscMenu();
        this.front = installFront(this); // 0.8: menú principal y selección de personaje de D2

        // Achievements tracker persists the lifetime record.
        this.achievements = new AchievementTracker(this.save);

        this._bossesSpawned = new Set();
        this._spawnAccumulator = 0;
        this._bossWarnedAt = new Set();
        this._lastAnnouncedWave = null;

        // Active stage descriptor + per-stage waves/bosses snapshot. Keyed off
        // the persisted setting so a returning player resumes on whatever map
        // they last picked. Re-derived in start() so a stage swap mid-session
        // takes effect on the next run.
        this.stageId = this.save?.settings?.stage || DEFAULT_STAGE_ID;
        this.stageWaves = getWavesFor(this.stageId);
        this.stageBosses = getBossesFor(this.stageId);
        this.currentWave = this.stageWaves[0] || WAVES[0];

        // Speedrun bookkeeping. When `speedrunMode` is truthy, spawn picks
        // are deterministic, real-time splits are tracked and the result
        // lands in the speedrun leaderboard instead of the normal one.
        this.speedrunMode = false;
        this.speedrunRng = null;
        this.speedrunStart = 0;
        this.speedrunSplits = [];
        this._nextSplitIdx = 0;

        // Daily-challenge bookkeeping. When `dailyMode` is true the seed +
        // stage + boss schedule are pinned by `daily.dailyChallenge(...)`.
        this.dailyMode = false;
        this.dailyChallenge = null;

        // Per-run bookkeeping used by achievements.
        this.run = this.achievements.run;

        this._bindInput();
        this._bindDomButtons();
        this._bindLeaderboardImport();
        this._bindGlobalHotkeys();
        this._bindRpgHotkeys();
        // iter-20: Konami code detector. Active only on the main menu (state
        // === MENU); the listener is hot-installed but checks the state on
        // every push so it never interferes with gameplay input.
        this._bindKonamiCode();

        // iter-13: paint the Stage chip on the main menu so a returning
        // player sees which map their next Start Run would launch.
        this.ui.updateStageChip(this.stageId);

        // iter-15: tutorial state machine + replay bookkeeping. Both are
        // inert until explicitly engaged by the player (via Try Tutorial /
        // Replay Last Run). Recorder is created on every run start in
        // `start()` and only persisted when the run ends; replay player is
        // only created on demand.
        this.tutorial = new TutorialState();
        this.replayRecorder = null;
        this.replayPlayer = null;
        this.replayActive = false;
        // Per-frame snapshot of move vector for the recorder (kept on the
        // game so other systems can also peek at the most recent input).
        this._lastMoveVec = { x: 0, y: 0 };
        // Cached tutorial banner element handle; assigned lazily on first
        // tutorial activation so we don't pay for it on returning players.
        this._tutorialBanner = null;

        // First-launch How-to-Play: show once, persist a flag so we don't
        // nag returning players. Wrapped in a microtask so DOM is settled.
        // iter-15: same one-time gate now also offers the 5-step tutorial.
        if (!this.save?.flags?.howToSeen) {
            Promise.resolve().then(() => {
                this.ui.showHowToPlay(() => {
                    this.save.flags = this.save.flags || {};
                    this.save.flags.howToSeen = true;
                    saveSave(this.save);
                    // After the how-to-play closes, offer the interactive
                    // tutorial if it hasn't already been completed.
                    if (!this.save.flags.tutorialDone) this._offerTutorial();
                });
            });
        } else if (!this.save?.flags?.tutorialDone) {
            // Returning player who saw HTP but never finished the tutorial:
            // nudge once on the next cold-boot, no other interruption.
            Promise.resolve().then(() => this._offerTutorial());
        }

        // Apply any persisted mute on boot so a refresh keeps the choice.
        if (this.save.settings.muted) this.audio.setMuted(true);

        // iter-14: apply touch-button scale to CSS custom properties.
        this._applyTouchScale();
        // iter-14: PWA install prompt (one-shot per save). Listens for the
        // browser's `beforeinstallprompt` once; if it fires before the user
        // has dismissed it ever, we surface our own little banner.
        this._wirePwaPrompt();

        window.addEventListener('resize', () => this._resize());
        window.addEventListener('orientationchange', () => setTimeout(() => this._resize(), 200));
        this.applyGfx();
    }

    /**
     * Bind global hotkeys that operate from the main menu *and* during
     * gameplay: M toggles mute, H (or ?) toggles the help overlay. Pause
     * already has its own binding via InputManager.onTogglePause.
     */
    _bindGlobalHotkeys() {
        // iter-19: M (mute) and H/? (help) are now dispatched by the input
        // layer through the customisable keymap. We keep the per-frame
        // suppression for INPUT/TEXTAREA targets as a capture-phase guard so
        // typing into the leaderboard import textarea doesn't pause/help.
        if (typeof window === 'undefined') return;
        window.addEventListener(
            'keydown',
            (e) => {
                const tag = (e.target && e.target.tagName) || '';
                if (tag === 'INPUT' || tag === 'TEXTAREA') {
                    // Stop the input-manager's default handler from firing
                    // for typed text. We do this rather than gating inside
                    // input.js so keymap remapping stays tiny.
                    e.stopPropagation();
                }
            },
            true
        );
    }

    /**
     * iter-20: install the Konami Code detector. Listens on the main menu
     * only — the gameplay input layer already owns arrows during a run, and
     * we don't want a stray cheat-code press during combat to flicker an
     * unlock toast. On a successful sequence we flip a per-run flag, run
     * the achievement check immediately, and surface a small announcement
     * via the existing live-region helper. The unlock weapon is wired
     * through UNLOCKS so the next Start Run gets it as a starter option.
     */
    _bindKonamiCode() {
        if (typeof window === 'undefined') return;
        this._konami = new KonamiDetector(() => this._onKonamiUnlocked());
        window.addEventListener('keydown', (e) => {
            if (this.state !== GameState.MENU) return;
            // Ignore when typing into the leaderboard import textarea etc.
            const tag = (e.target && e.target.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            this._konami.push(e.key);
        });
    }

    /** Konami sequence completed: flip the per-run flag and unlock the cheat. */
    _onKonamiUnlocked() {
        // `this.run` is aliased to `this.achievements.run` (see constructor +
        // start()), so setting the flag in one place is enough for the
        // achievement check to read it.
        if (this.run) this.run.konamiCode = true;
        try {
            this.achievements.check(this);
        } catch {
            /* swallow — boot-time miss is fine */
        }
        this._flushAchievementToasts?.();
        this._announce('Cheat code unlocked. Retro Blaster available.');
    }

    /** Toggle a global mute and persist so a refresh keeps the choice. */
    toggleMute() {
        const next = !this.save.settings.muted;
        this.save.settings.muted = next;
        saveSave(this.save);
        this.audio.setMuted(next);
        this._announce(next ? 'Audio muted' : 'Audio unmuted');
    }

    /** Open the help overlay; close it if it's already open. */
    toggleHelp() {
        const el = this.ui.els.helpScreen;
        if (el && el.style.display === 'flex') {
            this.ui.hideHelp();
        } else {
            this.ui.showHelp();
        }
    }

    /**
     * Listen for the `vs-leaderboard-import` CustomEvent that `UI.showLeaderboard`
     * dispatches when the user pastes JSON and clicks Import. We merge the
     * incoming runs into both the normal and speedrun stores, dedupe by
     * `date+timeSurvived` (or `date+timeMs` for speedrun), then re-rank and
     * persist. The UI is then refreshed if it's still on screen.
     */
    _bindLeaderboardImport() {
        if (typeof window === 'undefined') return;
        window.addEventListener('vs-leaderboard-import', (ev) => {
            const payload = ev.detail || {};
            try {
                if (Array.isArray(payload.normal)) {
                    const seen = new Set(
                        (this.save.highScores || []).map((r) => `${r.date}|${r.timeSurvived}`)
                    );
                    for (const r of payload.normal) {
                        const k = `${r.date}|${r.timeSurvived}`;
                        if (!seen.has(k)) {
                            recordHighScore(this.save, r);
                            seen.add(k);
                        }
                    }
                    saveSave(this.save);
                }
                if (Array.isArray(payload.speedrun)) {
                    const existing = loadSpeedrunScores();
                    const seen = new Set(existing.map((r) => `${r.date}|${r.timeMs}`));
                    for (const r of payload.speedrun) {
                        const k = `${r.date}|${r.timeMs}`;
                        if (!seen.has(k)) {
                            recordSpeedrunScore(r);
                            seen.add(k);
                        }
                    }
                }
                // Refresh the open leaderboard view if the dialog is still up.
                this.ui.showLeaderboard?.(
                    this.save.highScores || [],
                    loadSpeedrunScores(),
                    () => {}
                );
            } catch (err) {
                console.warn('[main] leaderboard import failed', err);
            }
        });
    }

    // --- Lifecycle --------------------------------------------------------
    _bindInput() {
        this.input.attach(window);
        this.input.onTogglePause = () => this.togglePause();
        // iter-19: help/mute actions are routed through the keymap rather
        // than the legacy global keydown listener. Both still default to
        // H/M but a remap takes effect immediately.
        this.input.onActionHelp = () => this.toggleHelp();
        this.input.onActionMute = () => this.toggleMute();
        // Virtual joystick
        const joy = document.getElementById('joystickBase');
        const knob = document.getElementById('joystickKnob');
        if (joy && knob) {
            // Joystick dinámico: nace donde se toca la pantalla durante la partida.
            this.input.attachJoystick(joy, knob, {
                zone: document.getElementById('gameContainer'),
                ignore: (x, y, target) => {
                    if (this.state !== GameState.PLAYING || this._rpgOpen || this.tree?.isOpen) return true;
                    if (target && target !== this.canvas && target.closest?.('button, .overlay, .d2tree, .hud, .icon-btn, .rpg-panel, [data-no-joystick]')) return true;
                    const r = this.canvas.getBoundingClientRect();
                    const lx = ((x - r.left) / r.width) * CONFIG.CANVAS_WIDTH;
                    const ly = ((y - r.top) / r.height) * CONFIG.CANVAS_HEIGHT;
                    return !!this.hud?.hit(lx, ly, this) || !!this._lootAt(lx, ly) || this._inMap(lx, ly);
                }
            });
        }
        // iter-14: mobile special-skill button. The button is a placeholder
        // for now — wires through to togglePause until per-build skills are
        // implemented, so the press at least gives the player a way out.
        const special = document.getElementById('specialSkillBtn');
        if (special) {
            this.input.attachSpecialButton(special);
            this.input.onTouchSpecial = () => this.togglePause();
        }
        // iter-14: gamepad confirm/cancel/menu wiring. We map A→togglePause
        // and B→togglePause as well for now (overlay UIs read DOM keystrokes
        // directly), but Start is the canonical pause toggle.
        this.input.onGamepadConfirm = () => {
            // Forward as a synthetic Enter keypress so existing menu close
            // handlers fire without each one having to know about gamepads.
            this._dispatchKey('Enter');
        };
        this.input.onGamepadCancel = () => {
            this._dispatchKey('Escape');
        };
        this.input.onGamepadCycleNext = () => this._dispatchKey('Tab');
        this.input.onGamepadCyclePrev = () => this._dispatchKey('Tab', { shiftKey: true });
    }

    /** Dispatch a synthetic keydown so DOM listeners react to gamepad nav. */
    _dispatchKey(key, opts = {}) {
        if (typeof window === 'undefined' || typeof KeyboardEvent === 'undefined') return;
        const ev = new KeyboardEvent('keydown', { key, bubbles: true, ...opts });
        (document.activeElement || document.body).dispatchEvent(ev);
    }

    /**
     * iter-14: write the touch-button scale to CSS custom properties on the
     * document root. Multiplies the base sizes (defined in styles.css under
     * `:root`) by the user's setting so the joystick + special button stay
     * proportional. No-op outside the browser (test env).
     */
    _applyTouchScale() {
        if (typeof document === 'undefined' || !document.documentElement) return;
        const scale = getTouchButtonScale(this.save);
        const base = 140;
        const knob = 58;
        const special = 96;
        const root = document.documentElement.style;
        root.setProperty('--touch-button-size', `${Math.round(base * scale)}px`);
        root.setProperty('--touch-knob-size', `${Math.round(knob * scale)}px`);
        root.setProperty('--touch-special-size', `${Math.round(special * scale)}px`);
    }

    /**
     * iter-14: install-prompt plumbing. Browsers fire `beforeinstallprompt`
     * once when the page meets the install criteria. We stash the deferred
     * event, surface a small in-page banner the first time, and remember the
     * user's choice (install / dismiss) so we never nag them again. We
     * intentionally avoid auto-prompting — Chrome ranks repeated prompts as
     * spam; the user has to click our button.
     */
    _wirePwaPrompt() {
        if (typeof window === 'undefined') return;
        if (this.save?.flags?.pwaPromptSeen) return;
        let deferred = null;
        const banner = document.getElementById('pwaInstallPrompt');
        const installBtn = document.getElementById('pwaInstallBtn');
        const dismissBtn = document.getElementById('pwaInstallDismiss');
        if (!banner || !installBtn || !dismissBtn) return;
        const markSeen = () => {
            this.save.flags = this.save.flags || {};
            this.save.flags.pwaPromptSeen = true;
            saveSave(this.save);
            banner.style.display = 'none';
        };
        window.addEventListener(
            'beforeinstallprompt',
            (e) => {
                e.preventDefault?.();
                deferred = e;
                banner.style.display = 'flex';
            },
            { once: true }
        );
        installBtn.addEventListener('click', async () => {
            if (deferred) {
                deferred.prompt?.();
                try {
                    await deferred.userChoice;
                } catch {
                    /* ignore */
                }
            }
            markSeen();
        });
        dismissBtn.addEventListener('click', markSeen);
    }

    _bindDomButtons() {
        const q = (id) => document.getElementById(id);
        q('btnStart')?.addEventListener('click', () => {
            this.audio.unlock();
            this.speedrunMode = false;
            this.dailyMode = false;
            this.start();
        });
        q('btnSpeedrun')?.addEventListener('click', () => {
            this.audio.unlock();
            this.startSpeedrun();
        });
        q('btnStage')?.addEventListener('click', () => this.openStagePicker());
        q('btnDaily')?.addEventListener('click', () => {
            this.audio.unlock();
            this.startDaily();
        });
        q('btnLeaderboard')?.addEventListener('click', () => this.openLeaderboard());
        q('btnSettings')?.addEventListener('click', () => this.openSettings());
        q('btnAchievements')?.addEventListener('click', () => this.openAchievements());
        q('btnViewStreak')?.addEventListener('click', () => this.openStreak());
        q('btnHowTo')?.addEventListener('click', () => this.openHowToPlay());
        // iter-15: replay-last-run + tutorial entry points on the start menu.
        q('btnReplay')?.addEventListener('click', () => this.openReplay());
        q('btnTutorial')?.addEventListener('click', () => this.startTutorialRun());
        q('btnRetry')?.addEventListener('click', () => {
            this.ui.hideGameOver();
            if (this.dailyMode) this.startDaily();
            else if (this.speedrunMode) this.startSpeedrun();
            else this.start();
        });
        q('btnMenu')?.addEventListener('click', () => {
            this.ui.hideGameOver();
            this.ui.showStart();
            this.state = GameState.MENU;
            this.speedrunMode = false;
        });
        // 0.76: los botones del menú de pausa no responden a toques fantasma (ver d2confirm.js)
        safeTap(q('btnResume'), () => this.togglePause());
        safeTap(q('btnGfxPause'), () => this.gfxPanel.open());
        q('btnGfxMenu')?.addEventListener('click', () => this.gfxPanel.open());
        safeTap(q('btnPotPause'), () => this.potionPanel.open());
        q('btnPotMenu')?.addEventListener('click', () => this.potionPanel.open());
        safeTap(q('btnLootPause'), () => this.lootPanel.open());
        q('btnLootMenu')?.addEventListener('click', () => this.lootPanel.open());
        q('btnPickAll')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.pickAllLoot();
        });
        // 0.76: salir pide confirmación
        safeTap(q('btnQuit'), () => this._askQuit());
        // al abrir o cerrar un panel, los botones quedan un instante sin responder
        window.addEventListener('d2-panel', () => {
            tapGuard();
            // con una ventana de opciones abierta, el menú de Esc de detrás no se ve
            const open = this._panels().some((pn) => pn?.isOpen);
            if (this.escMenu) this.escMenu.root.style.visibility = open ? 'hidden' : '';
        });
        this._installBackGuard();
    }

    /**
     * 0.76: el botón Atrás de Android ya no cierra el juego. Se deja una entrada en el historial
     * para que Atrás la consuma: cierra la ventana abierta o pausa/reanuda la partida.
     */
    _installBackGuard() {
        try {
            if (!window.Capacitor?.isNativePlatform?.()) return;
            history.pushState({ d2rs: 1 }, '');
            window.addEventListener('popstate', () => {
                history.pushState({ d2rs: 1 }, '');
                if (confirmOpen()) return;
                const panel = this._panels().find((pnl) => pnl?.isOpen);
                if (panel) return panel.close();
                const pauseShown = this.ui.els.pauseMenu?.style.display === 'flex';
                if (pauseShown && this.escMenu && this.escMenu.page !== 'main') return this.escMenu.show('main');
                if (this.state === GameState.PLAYING || pauseShown || this._rpgOpen || this.tree?.isOpen) this.togglePause();
            });
        } catch {
            /* sin historial: nada que proteger */
        }
    }

    /** 0.77: el menú de pausa es el de Esc de D2 (fuente original y pentagramas). */
    _installEscMenu() {
        const host = this.ui.els.pauseMenu;
        if (!host || typeof document === 'undefined') return;
        loadMenuAssets().then(() => {
            host.classList.add('d2');
            this.escMenu = new D2EscMenu(host, {
                sfx: this.sfx,
                pages: {
                    main: [
                        { label: 'Opciones', page: 'opts' },
                        // 0.8: como D2; solo con personaje (los modos diario/speedrun no se guardan)
                        { label: 'Guardar y salir', action: () => this.saveAndExit(), when: () => !!(this.rpg && this.charId) },
                        { label: 'Salir sin guardar', action: () => this._askQuit() },
                        { label: 'Volver a la partida', action: () => this.togglePause() }
                    ],
                    opts: [
                        { label: 'Sonido', action: () => this.soundPanel.open() },
                        { label: 'Vídeo', action: () => this.gfxPanel.open() },
                        { label: 'Automapa', action: () => this.mapPanel.open() },
                        { label: 'Cámara', action: () => this.camPanel.open() },
                        { label: 'Configurar controles', action: () => this.ctrlPanel.open() },
                        { label: 'Pociones automáticas', action: () => this.potionPanel.open() },
                        { label: 'Botín y filtro', action: () => this.lootPanel.open() },
                        // 0.92: halo con flecha que guía la misión (solo en la Historia)
                        { label: 'Guía de misión', action: () => this.world?.toggleGuide(), when: () => !!this.world },
                        { label: 'Menú anterior', page: 'main' }
                    ]
                }
            });
            const show = this.ui.showPause.bind(this.ui);
            this.ui.showPause = () => {
                show();
                this.escMenu.show('main');
            };
            if (host.style.display === 'flex') this.escMenu.show('main');
        });
    }

    /** Ventanas de opciones de D2 (Esc / atrás cierra la que esté abierta). */
    _panels() {
        return [this.gfxPanel, this.potionPanel, this.lootPanel, this.soundPanel, this.mapPanel, this.ctrlPanel];
    }

    /** 0.8: guarda la partida en curso en el personaje y vuelve al menú. */
    saveAndExit() {
        const snap = this.charId ? snapshotRun(this) : null;
        if (!snap || !updateChar(this.charId, { run: snap, played: Date.now() })) {
            confirmD2({ title: 'NO SE PUDO GUARDAR', text: 'No hay espacio para guardar la partida.', yes: 'Cerrar', no: false, sfx: this.sfx });
            return;
        }
        this.quitToMenu();
    }

    _askQuit() {
        confirmD2({
            title: '¿SALIR DE LA PARTIDA?',
            text: 'Volverás al menú principal y se perderá el progreso de esta partida.',
            yes: 'Salir',
            no: 'Cancelar',
            sfx: this.sfx,
            onYes: () => this.quitToMenu()
        });
    }

    /** 0.76.1: cambia sprites clásicos/escalados sin recargar ni salir de la partida. */
    swapSprites(set) {
        swapSpriteSet(set).then(() => this.hud?.showBanner?.(set === 'hd' ? 'SPRITES ESCALADOS' : 'SPRITES CLÁSICOS', '#c8b070', 1.4));
    }

    quitToMenu() {
        this.state = GameState.MENU;
        this.rpgUI?.setHudVisible(false);
        this.ui.hidePause();
        this.ui.showStart();
        cancelAnimationFrame(this.raf);
        this.audio.stopMusic();
    }

    /** Aplica las opciones gráficas guardadas (se llama al cambiar cualquiera). */
    applyGfx() {
        const g = GFX.get();
        if (this.save?.settings) {
            this.save.settings.showFps = g.showFps;
            this.save.settings.screenShake = g.shake;
            this.save.settings.damageNumbers = g.damageNumbers;
        }
        this._frameInterval = g.fpsCap ? 1000 / g.fpsCap : 0;
        this._resize();
    }

    /**
     * Resolución dinámica: la altura lógica es fija (800) y el ancho se adapta
     * a la pantalla (16:9, 20:9, 4:3…), así el juego llena todo el móvil o la
     * ventana sin franjas ni recortes. El lienzo se dibuja a la resolución real
     * del dispositivo (hasta 2x) para que se vea nítido.
     */
    _resize() {
        const container = document.getElementById('gameContainer');
        if (!container || !this.canvas) return;
        const vw = Math.max(320, window.innerWidth);
        const vh = Math.max(240, window.innerHeight);
        const LH = CONFIG.VIEW_HEIGHT || 800;
        const LW = Math.round(Math.min(CONFIG.VIEW_MAX_WIDTH || 2000, Math.max(CONFIG.VIEW_MIN_WIDTH || 1000, (LH * vw) / vh)));
        CONFIG.CANVAS_WIDTH = LW;
        CONFIG.CANVAS_HEIGHT = LH;
        const scale = Math.min(vw / LW, vh / LH);
        const cssW = Math.floor(LW * scale);
        const cssH = Math.floor(LH * scale);
        container.style.width = `${cssW}px`;
        container.style.height = `${cssH}px`;
        const dpr = window.devicePixelRatio || 1;
        let k = renderScale(scale, dpr);
        // no más de ~4,5 megapíxeles por fotograma
        while (LW * LH * k * k > 4.5e6 && k > 1) k -= 0.05;
        this.pixelScale = k;
        const bw = Math.round(LW * k);
        const bh = Math.round(LH * k);
        if (this.canvas.width !== bw || this.canvas.height !== bh) {
            this.canvas.width = bw;
            this.canvas.height = bh;
        }
        this.ctx.setTransform(k, 0, 0, k, 0, 0);
        this.ctx.imageSmoothingQuality = 'high';
        this.canvas.style.imageRendering = GFX.get().smooth === 'nitido' ? 'pixelated' : 'auto';
        if (this.player) this._updateCamera?.();
    }

    start() {
        this.state = GameState.PLAYING;
        this._restoredPos = false;
        this.gameTime = 0;
        this.kills = 0;
        this.enemies = [];
        this.projectiles = [];
        this.enemyProjectiles = [];
        this.expOrbs = [];
        this.particles = [];
        this.floatingTexts = [];
        this.mines = [];
        this.lootDrops = [];
        this.corpses = [];
        this._dyingTimer = 0;
        this._rpgOpen = false;
        this.rpgUI?.close();
        this._bossesSpawned.clear();
        this._bossWarnedAt.clear();
        this._spawnAccumulator = 0;
        this._lastAnnouncedWave = null;
        this._nextSplitIdx = 0;
        // iter-16 bug-bash: clear stale pause-anchor from any prior paused run.
        this._pauseStartedAt = 0;

        // Re-derive the stage snapshot at run start. Daily mode pins the
        // stage from the challenge spec; otherwise we honour the saved
        // setting so a stage-picker change between runs takes effect here.
        const stageOverride =
            this.dailyMode && this.dailyChallenge ? this.dailyChallenge.stage : null;
        this.stageId = stageOverride || this.save?.settings?.stage || DEFAULT_STAGE_ID;
        this.stageWaves = getWavesFor(this.stageId);
        this.stageBosses = this._applyDailyBossOffset(getBossesFor(this.stageId));
        this.currentWave = this.stageWaves[0];
        // iter-14: cache the active stage's gameplay modifiers (player speed,
        // enemy HP, cold tick). Looked up here so the per-frame hot path
        // doesn't pay the indirection — `getStageModifiers` walks STAGES.
        this.stageMods = getStageModifiers(this.stageId);
        this._coldTickAccum = 0;

        // Reset per-run achievement state.
        this.achievements.resetRun();
        this.run = this.achievements.run;
        // Seed the fields the v2.4 achievements depend on. Kept here (rather
        // than in AchievementTracker) because these tie together weapons/ui.
        this.run.passivesPicked = 0;
        this.run.maxedWeaponCount = 0;
        this.run.evolvedBefore = {};
        this.run.realSecondsToVoidLord = Infinity;
        this.run.noHitBoss = false;
        this.run.tookAnyDamage = false; // flipped by Player.takeDamage; drives no-hit badge
        this.run.bossFightNoHit = new Set(); // ids of bosses whose fight we've tracked
        this._runStartWallClock = performance.now();
        this.speedrunSplits = [];

        this.player = new Player(
            (CONFIG.ARENA_WIDTH ?? CONFIG.CANVAS_WIDTH) / 2,
            (CONFIG.ARENA_HEIGHT ?? CONFIG.CANVAS_HEIGHT) / 2
        );
        // RPG layer: off for deterministic modes (speedrun / daily) and replays
        // so leaderboards stay fair and recorded runs stay reproducible.
        this.rpg = null;
        Enemy.onDamaged = null;
        Enemy.onHitSplash = null;
        if (!this.speedrunMode && !this.dailyMode && !this.replayActive) {
            const classId = loadClassPref();
            this.rpg = new RpgState({ classId });
            this.rpg.attach(this.player, this);
            Enemy.onDamaged = (d, o) => {
                this.rpg?.onDamageDealt(d);
                if ((!o?.el || o.el === 'phys') && !o?.noSplash) this.rpg?.wear('weapon'); // 0.99.8: desgaste del arma (Historia)
            };
            Enemy.onHitSplash = (e, d) => this._devastate(e, d);
            Enemy.onLifeTap = (h) => this.player?.heal(h);
            // Esencia de la clase de D2: su ataque físico o hechizo inicial.
            const d2c = D2CLASS[classId];
            for (const id of d2c?.starters || []) {
                const wdef = Object.values(WEAPONS).find((w) => w.id === id);
                if (wdef) this.player.weapons.push(new Weapon(wdef));
            }

        } else {
            this.player.weapons.push(new Weapon(WEAPONS.D2_STRIKE_BA));
        }
        this.d2Missiles = [];
        this.minions = [];
        // Acto I (0.4): zonas, monstruos con comportamiento de D2, élites y jefes
        this.act1 = this.rpg ? new Act1(this) : null;
        if (!this.act1) this.music.stop();
        // 0.85: modo Historia (empieza en el Campamento de las Pícaras)
        this.world?.dispose();
        this.world = null;
        this.story = null;
        this.talk?.dispose();
        this.talk = null;
        if (this.storyMode && this.rpg) {
            this.world = new StoryWorld(this); // campamento, Páramo de Sangre y Guarida del Mal
            this.talk = new NpcTalk(this);
            // 1.0: en la Historia todo lo aprendido entra (sin límite de casillas), también en partidas ya empezadas
            fillSlots(this.rpg);
            this.syncSkillWeapons?.();
        } else if (this.player && this.rpg) survivorExpCurve(this.player); // 0.93: si vienes de la Historia
        Enemy.onHurt = this.act1 ? (e, d) => this.act1?.onHurt(e, d) : null;
        Player.chillMult = this.act1 ? () => this.act1?.speedMult ?? 1 : null;
        Player.chillCd = this.act1 ? () => (this.act1?.chill > 0 ? 1.5 : 1) : null;
        Player.statusTint = this.act1 ? () => this.act1?.playerTint ?? undefined : null;
        this.fxList = [];
        this.d2Zones = [];
        this.d2Bolts = [];
        this.sentries = [];
        // 0.6.1: los botones del minipanel se ven desde el inicio (se recuerda si los ocultas)
        this.hud.miniOpen = (() => {
            try {
                return localStorage.getItem('d2rs_minipanel') !== '0';
            } catch {
                return true;
            }
        })();
        this.syncSkillWeapons();
        this.rpgUI?.setRpg(this.rpg);
        // Personaje de Diablo II según la clase elegida.
        {
            const cid = this.rpg ? loadClassPref() : 'barbarian';
            this.player.setD2Class(CLASS_TOKENS[cid] || 'ba');
            this.player.setVillain(villainOf(cid)); // 0.96: roster de villanos
            // 0.79: también los efectos de las habilidades de la clase (antes se cargaban al usarse por primera vez)
            // 1.0: también la flecha básica y las auras (se cargaban al subir de nivel y daban un tirón)
            const fx = new Set(['spark', 'firehit', 'fireexplode', 'iceexplode', 'arrow']);
            for (const sk of treeFor(cid)?.skills || []) {
                const db = SKILL_DB[sk.key];
                if (!db) continue;
                for (const f of ['mis', 'hit', 'zone', 'fx', 'boltMis', 'mark', 'air', 'over', 'front', 'trail']) if (typeof db[f] === 'string') fx.add(db[f]);
                if (db.k === 'summon' && db.tok) loadSprite('monsters', db.tok).catch(() => null); // invocaciones (Cuervo…)
                if (db.pulse?.hitFx) fx.add(db.pulse.hitFx); // impactos de las auras
                for (const f of db.elemBurst || []) fx.add(f);
            }
            setExtraPreload([...fx]);
            preloadAll(cid);
            this.hud?.preloadIcons?.(cid); // 1.0: iconos de las habilidades de la clase
            loadSprite('flippy', 'flpgld').catch(() => null); // el oro que cae
            loadDrops(); // 0.98: tablas de botín de D2
        }
        // 0.8: continuar la partida guardada del personaje elegido («Guardar y salir»)
        this.charId = this.rpg ? currentCharId() : null;
        if (this.charId) {
            const ch = getChar(this.charId);
            if (ch?.run && applyRun(this, ch.run)) {
                this.syncSkillWeapons();
                this.rpgUI?.refreshHud(true);
                this.hud?.showBanner?.('PARTIDA CONTINUADA', '#c8b070', 1.6);
            }
            // la foto se gasta al continuar: si mueres o sales sin guardar, la próxima empieza de cero
            updateChar(this.charId, { run: null, played: Date.now() });
        }
        // Snap camera to player at run start so the first frame doesn't show
        // a one-tick lerp from (0,0).
        this._camPrefs = null; // 0.975: cada modo tiene su cámara
        this._camSt = {};
        this.mapBig = false;
        this._updateCamera();

        this.ui.hideStart();
        this.ui.hideGameOver();
        this.ui.hideLevelUp();
        this.ui.hidePause();

        this.save.runs = (this.save.runs || 0) + 1;
        saveSave(this.save);

        // iter-15: spin up a fresh replay recorder for the new run, unless
        // we're playing back an existing replay. We use a deterministic seed
        // when one is available (speedrun / daily) so playback can recreate
        // identical spawns. Outside those modes, the recorder records the
        // wall-clock seed so replay still mostly reproduces the run, but
        // RNG-driven systems (Math.random) will diverge — documented in
        // docs/USER_GUIDE.md and the CHANGELOG.
        if (!this.replayActive) {
            const seed = this.speedrunRng?.state || Date.now() & 0xffffffff || 1;
            this.replayRecorder = new ReplayRecorder({
                seed,
                stage: this.stageId,
                difficulty: this.save.settings.difficulty || 'normal',
                dt: 1 / 60
            });
        } else {
            this.replayRecorder = null;
        }

        this.audio.unlock();
        this.audio.startMusic();

        this.lastTime = performance.now();
        this._scheduleFrame();
    }

    /**
     * Speedrun mode: deterministic seed, fixed boss timeline (the `spawnAt`
     * fields in data.js are already fixed), real-time millisecond clock,
     * separate leaderboard. We toggle `speedrunMode` before delegating to
     * `start()` so the spawn path can branch on the seeded RNG.
     */
    startSpeedrun() {
        this.speedrunMode = true;
        this.dailyMode = false;
        this.speedrunRng = new SeededRng(CONFIG.SPEEDRUN_SEED);
        this.speedrunStart = performance.now();
        this.start();
        this._announce('Speedrun started — deterministic seed.');
    }

    /**
     * Daily challenge: deterministic seed pinned to the UTC date, stage is
     * also pinned (rotates daily), and boss timings are nudged by a per-day
     * offset. Final entry lands in `daily-{date}-{stage}` rather than the
     * regular leaderboard so the global ranks aren't polluted.
     */
    startDaily() {
        this.dailyMode = true;
        this.speedrunMode = false;
        this.dailyChallenge = dailyChallenge();
        // Re-use SeededRng for spawn determinism — same plumbing as speedrun.
        this.speedrunRng = new SeededRng(this.dailyChallenge.seed);
        this.speedrunStart = performance.now();
        this.start();
        this._announce(`Daily Challenge ${this.dailyChallenge.date} — ${this.stageId}.`);
    }

    /** Apply the daily challenge's bossOffset to a `getBossesFor` result. */
    _applyDailyBossOffset(bosses) {
        if (!this.dailyMode || !this.dailyChallenge?.bossOffset) return bosses;
        const off = this.dailyChallenge.bossOffset;
        return bosses.map((b) => ({ ...b, spawnAt: Math.max(30, b.spawnAt + off) }));
    }

    /** Show the stage picker overlay; persists the choice via `save.settings.stage`. */
    openStagePicker() {
        this.ui.showStagePicker(this.stageId, (newStageId) => {
            this.stageId = newStageId;
            this.save.settings.stage = newStageId;
            saveSave(this.save);
            // Refresh the chip on the main menu Stage button.
            this.ui.updateStageChip(newStageId);
        });
    }

    openStreak() {
        this.ui.showStreak();
    }

    openHowToPlay() {
        this.ui.showHowToPlay(() => {
            this.save.flags = this.save.flags || {};
            this.save.flags.howToSeen = true;
            saveSave(this.save);
        });
    }

    /**
     * iter-15: surface a small "Try Tutorial" prompt above the start menu
     * on first launch. Yes/skip button writes `tutorialDone=true` either way
     * so the prompt never re-appears.
     */
    _offerTutorial() {
        if (typeof document === 'undefined') return;
        if (this.save?.flags?.tutorialDone) return;
        // Ensure the host overlay exists (created lazily so the DOM stays
        // unchanged for users who never trigger it).
        let overlay = document.getElementById('tutorialOffer');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'tutorialOffer';
            overlay.className = 'tutorial-offer';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-live', 'polite');
            overlay.style.display = 'none';
            const container = document.getElementById('gameContainer');
            container?.appendChild(overlay);
        }
        const dismiss = () => {
            overlay.style.display = 'none';
            this.save.flags = this.save.flags || {};
            this.save.flags.tutorialDone = true;
            saveSave(this.save);
        };
        const accept = () => {
            overlay.style.display = 'none';
            this.startTutorialRun();
        };
        overlay.innerHTML = `
            <div class="overlay-card tutorial-offer-card">
                <h2>${_t('tutorialOffer')}</h2>
                <div class="btn-row">
                    <button id="tutorialOfferYes" class="btn primary">${_t('tryTutorial')}</button>
                    <button id="tutorialOfferNo" class="btn ghost">${_t('skipTutorial')}</button>
                </div>
            </div>`;
        overlay.style.display = 'flex';
        overlay.querySelector('#tutorialOfferYes')?.addEventListener('click', accept);
        overlay.querySelector('#tutorialOfferNo')?.addEventListener('click', dismiss);
    }

    /**
     * Begin the tutorial: hand the menu off to a normal `start()` then flip
     * the tutorial state on. Esc skips at any point. Once the last step is
     * acknowledged we persist `tutorialDone=true`.
     */
    startTutorialRun() {
        this.tutorial = new TutorialState();
        this.tutorial.start();
        this.audio.unlock();
        this.speedrunMode = false;
        this.dailyMode = false;
        this.start();
        this._renderTutorialBanner();
        // Esc handler that explicitly skips the tutorial. Only fires while
        // the tutorial is active and a step is on screen — once the run is
        // over (success or skip) we detach the listener.
        if (typeof window !== 'undefined') {
            const onKey = (e) => {
                if (!this.tutorial.active) return;
                if (e.key === 'Escape') {
                    e.preventDefault();
                    this.tutorial.skip();
                    this._renderTutorialBanner();
                    this.save.flags = this.save.flags || {};
                    this.save.flags.tutorialDone = true;
                    saveSave(this.save);
                    window.removeEventListener('keydown', onKey, true);
                }
            };
            window.addEventListener('keydown', onKey, true);
            this._tutorialKeyHandler = onKey;
        }
    }

    /** Lazily mount + repaint the tutorial banner overlay. */
    _renderTutorialBanner() {
        if (typeof document === 'undefined') return;
        let banner = this._tutorialBanner;
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'tutorialBanner';
            banner.className = 'tutorial-banner';
            banner.setAttribute('aria-live', 'polite');
            const container = document.getElementById('gameContainer');
            container?.appendChild(banner);
            this._tutorialBanner = banner;
        }
        const prompt = this.tutorial.currentPrompt();
        if (!prompt) {
            banner.style.display = 'none';
            // If the tutorial just completed cleanly, persist the flag.
            if (this.tutorial.completed) {
                this.save.flags = this.save.flags || {};
                this.save.flags.tutorialDone = true;
                saveSave(this.save);
                this._announce(_t('tutorialDone'));
            }
            return;
        }
        banner.innerHTML = `
            <strong>${prompt.title}</strong>
            <span class="tutorial-body">${prompt.body}</span>
            <span class="tutorial-skip-hint">${_t('tutorialSkipHint')}</span>`;
        banner.style.display = 'block';
    }

    /**
     * iter-15: open the replay menu. Loads the most recent saved replay
     * (single-slot) and lets the player pick a 1× / 2× / 4× playback speed.
     * If no replay is saved, surface a friendly note.
     */
    openReplay() {
        const blob = loadReplay();
        this.ui.showReplayMenu(blob, (speed) => {
            if (!blob) return;
            this._beginReplay(blob, speed);
        });
    }

    /**
     * Engage replay playback: build a ReplayPlayer, start the run with the
     * persisted seed/stage/difficulty, and route input through the player.
     */
    _beginReplay(blob, speed) {
        this.replayPlayer = new ReplayPlayer(blob, { speed });
        this.replayActive = true;
        // Pin the same stage + difficulty so spawn determinism holds.
        if (blob.stage) this.save.settings.stage = blob.stage;
        if (blob.difficulty) this.save.settings.difficulty = blob.difficulty;
        // Reuse the speedrun seeding plumbing for spawn determinism. We
        // explicitly toggle off speedrunMode (no leaderboard write) but keep
        // the seeded RNG branch alive by setting `_replaySeededRng`.
        this.speedrunMode = false;
        this.dailyMode = false;
        this.speedrunRng = new SeededRng(blob.seed);
        // Use start() to do the rest of the setup (player, weapons, UI).
        this.start();
        // After start() resets state, force-feed the replay seed back in
        // because start() does not touch speedrunRng outside its modes.
        this.speedrunRng = new SeededRng(blob.seed);
        // Banner the user so they know inputs are disabled.
        this._announce(_t('replayPlaying'));
    }

    /**
     * End an active replay session — called when the player runs out of
     * frames or hits Esc / Quit. Returns the engine to the menu cleanly.
     */
    _endReplay() {
        this.replayActive = false;
        this.replayPlayer = null;
        this.state = GameState.MENU;
        cancelAnimationFrame(this.raf);
        this.audio.stopMusic();
        this.ui.hideGameOver();
        this.ui.showStart();
    }

    togglePause() {
        if (this.talk?.isOpen()) return this.talk.closeSpeech(); // 0.85: Esc cierra la conversación
        // 0.8.1: con una ventana de opciones abierta (vídeo, sonido…) Esc la cierra y el juego SIGUE en pausa.
        // Antes reanudaba la partida con la ventana delante: te atacaban sin poder jugar.
        if (confirmOpen()) return;
        const panel = this._panels().find((pnl) => pnl?.isOpen);
        if (panel) return panel.close();
        if (this.state === GameState.PAUSED && this.escMenu && this.escMenu.page !== 'main') return this.escMenu.show('main');
        if (this.tree?.isOpen) {
            this.tree.close();
            return;
        }
        // Esc / P closes the RPG panel instead of opening the pause menu.
        if (this._rpgOpen) {
            this.closeRpg();
            return;
        }
        if (this.state === GameState.PLAYING) {
            this.state = GameState.PAUSED;
            this.ui.showPause();
            this.audio.stopMusic();
            // iter-16 bug-bash: stamp the pause moment so we can subtract the
            // paused duration from the speedrun wall-clock when we resume.
            // Without this, leaderboard timeMs (and split realMs) silently
            // counted seconds spent in the pause menu — penalising players
            // who paused to read a level-up dialog or take a breath.
            this._pauseStartedAt = performance.now();
            // iter-15: tutorial step 5 waits for a pause toggle.
            if (this.tutorial?.active) {
                this.tutorial.notifyPause();
                this._renderTutorialBanner();
            }
        } else if (this.state === GameState.PAUSED) {
            this.state = GameState.PLAYING;
            this.ui.hidePause();
            this.audio.startMusic();
            this.lastTime = performance.now();
            // iter-16 bug-bash: shift the speedrun + run-start anchors forward
            // by however long we were paused so wall-clock readings exclude
            // pause time. Both anchors are floats, so a simple addition keeps
            // the existing `performance.now() - anchor` math correct.
            if (this._pauseStartedAt) {
                const paused = performance.now() - this._pauseStartedAt;
                if (paused > 0 && Number.isFinite(paused)) {
                    if (this.speedrunStart) this.speedrunStart += paused;
                    if (this._runStartWallClock) this._runStartWallClock += paused;
                }
                this._pauseStartedAt = 0;
            }
            this._scheduleFrame();
        }
    }

    gameOver() {
        if (this.world) return this.world.onDeath(); // 0.85: en la Historia se reaparece en el campamento
        this.state = GameState.GAMEOVER;
        this.rpgUI?.setHudVisible(false);
        Enemy.onDamaged = null;
        cancelAnimationFrame(this.raf);
        this.audio.stopMusic();
        this.audio.death();
        // iter-19: long death-knell pattern. Fired once at the moment of
        // game over, before any leaderboard / replay finalisation work.
        this.haptics?.gameOver();
        // iter-15: snapshot + persist the recorded replay (single slot).
        // We do this before any of the leaderboard / achievement logic so a
        // crash inside those paths never loses the replay. Skipped during
        // playback (no recorder).
        if (this.replayRecorder) {
            try {
                this.replayRecorder.finalize({
                    kills: this.kills,
                    time: this.gameTime,
                    level: this.player?.level || 1
                });
                saveReplay(this.replayRecorder.serialize());
            } catch (err) {
                console.warn('[main] failed to persist replay', err);
            }
            this.replayRecorder = null;
        }

        // Update lifetime "unique builds" counter: a build = the sorted set
        // of weapon ids at death. If we haven't seen this combination before,
        // append it. Hard-cap the array at SEEN_BUILDS_CAP (1000) to keep the
        // save under a reasonable byte budget — older keys roll out FIFO.
        this.save.totals ??= { kills: 0, timePlayed: 0, runs: 0, bossKills: 0 };
        this.save.totals.seenBuilds ??= [];
        const buildKey = this.player.weapons
            .map((w) => w.id)
            .sort()
            .join('+');
        if (buildKey && !this.save.totals.seenBuilds.includes(buildKey)) {
            this.save.totals.seenBuilds.push(buildKey);
            const cap = CONFIG.SEEN_BUILDS_CAP || 1000;
            if (this.save.totals.seenBuilds.length > cap) {
                this.save.totals.seenBuilds.splice(0, this.save.totals.seenBuilds.length - cap);
            }
            this.save.totals.uniqueBuilds = this.save.totals.seenBuilds.length;
        }

        // Final achievement check.
        this.achievements.check(this);
        this._flushAchievementToasts();

        // Record run -------------------------------------------------------
        const weaponIds = this.player.weapons.map((w) => w.id);
        const entry = {
            kills: this.kills,
            timeSurvived: this.gameTime,
            level: this.player.level,
            date: Date.now(),
            weapons: weaponIds,
            // v2.6: stage tag so per-stage leaderboards split correctly.
            stage: this.stageId,
            // Authoritative: was the player hit even once across the whole
            // run? Falls back to the unhit-timer proxy for backwards compat
            // if a custom path bypassed Player.takeDamage.
            noHit: !this.run.tookAnyDamage
        };
        // Daily-mode runs go to the per-day slot rather than the global
        // leaderboard so they don't pollute the speedrun/normal pools.
        if (this.dailyMode && this.dailyChallenge) {
            saveDailyResult({
                ...entry,
                date: this.dailyChallenge.date,
                seed: this.dailyChallenge.seed,
                won: !!this.run.bossesDefeated?.void_lord
            });
        } else {
            recordHighScore(this.save, entry);
        }
        accumulateTotals(this.save, {
            kills: this.kills,
            gameTime: this.gameTime,
            bossKills: Object.keys(this.run.bossesDefeated).length
        });
        saveSave(this.save);

        // Speedrun: write to its own leaderboard, and store the split timeline
        // on the game so the UI can render it in the game-over screen.
        if (this.speedrunMode) {
            const sEntry = {
                timeMs: performance.now() - this.speedrunStart,
                splits: this.speedrunSplits,
                level: this.player.level,
                kills: this.kills,
                date: Date.now(),
                weapons: weaponIds,
                noHit: entry.noHit
            };
            const rank = recordSpeedrunScore(sEntry);
            this._speedrunRank = rank;
            this._speedrunEntry = sEntry;
        }

        this.ui.showGameOver(this);
    }

    openLeaderboard() {
        this.ui.showLeaderboard(this.save.highScores || [], loadSpeedrunScores(), () => {
            /* closed */
        });
    }

    // --- Frame loop -------------------------------------------------------
    _scheduleFrame() {
        this.raf = requestAnimationFrame((t) => this._frame(t));
    }

    _onVisibilityChange() {
        if (typeof document === 'undefined') return;
        // 0.93: al minimizar (Android) o cambiar de pestaña se calla la música (también en los menús) y las voces
        if (document.hidden) {
            if (this.music && !this.music.paused) {
                this._musicHidden = true;
                this.music.pause();
            }
            this.talk?.audio?.pause();
        } else if (this._musicHidden) {
            this._musicHidden = false;
            this.music?.resume();
        }
        if (document.hidden) {
            if (this.state === GameState.PLAYING) {
                this._hiddenPaused = true;
                this.state = GameState.PAUSED;
                this.ui.showPause();
                this.audio.stopMusic();
                // iter-16 bug-bash: track tab-hidden start so when the player
                // hits Resume the speedrun anchor shifts past the hidden
                // window. Mirrors togglePause()'s logic.
                this._pauseStartedAt = performance.now();
            }
        } else if (this._hiddenPaused && this.state === GameState.PAUSED) {
            // Don't auto-resume: leave the pause menu up so the player
            // explicitly opts back in. Just reset the clock to avoid a
            // massive dt when they do click Resume.
            this._hiddenPaused = false;
            this.lastTime = performance.now();
        }
    }

    _frame(now) {
        if (this.state !== GameState.PLAYING && this.state !== GameState.LEVEL_UP) return;
        // Límite de FPS (opciones gráficas): se salta el fotograma si llega antes de tiempo
        if (this._frameInterval && now - (this._lastDrawAt || 0) < this._frameInterval - 1.5) {
            this._scheduleFrame();
            return;
        }
        this._lastDrawAt = now;
        // Clamp dt so that (a) a paused+resumed tab does not nuke the sim in
        // one step, and (b) frame-rate spikes don't create tunneling bugs.
        const dt = Math.min((now - this.lastTime) / 1000, CONFIG.DT_CLAMP);
        this.lastTime = now;
        // iter-14: pull the gamepad once per frame so axes + button edges
        // are fresh by the time update() reads `getMoveVector`. Safe no-op
        // when no pad is attached.
        this.input.pollGamepad?.();
        // 1.0: red de seguridad: si un menú de la Historia se cerró sin soltar la pausa, el juego no se queda congelado
        if (this._areaLoading && this.world && !this.world.busy && !confirmOpen()) this._areaLoading = false;
        if (this.state === GameState.PLAYING && !this._areaLoading) {
            this.update(dt); // 0.97.5: quieto mientras se prepara el área siguiente (se sigue viendo la actual)
        }
        // iter-20: pass the canvas viewport so EffectLayer can recycle
        // off-screen emoji rain drops without reaching back into the DOM.
        this.effects.update(dt, {
            w: CONFIG.CANVAS_WIDTH,
            h: CONFIG.CANVAS_HEIGHT
        });
        this.render(dt);
        this.fpsMeter.tick(dt);
        if (this.state === GameState.PLAYING) this.autoTuner.tick(dt);
        this.ui.setFps(this.fpsMeter.fps, this.save.settings.showFps);
        this._scheduleFrame();
    }

    update(dt) {
        this.gameTime += dt;

        const { hpMult, dmgMult, diff } = this._computeDifficultyMults();
        this.enemyDmgMult = dmgMult; // used by enemy projectile spawn

        this.currentWave = this._selectWave();

        // iter-15: replay playback drives input by replacing
        // `input.getMoveVector` with the recorded vector for the current
        // frame. We tick the player AFTER this swap; the swap is undone via
        // `input.getMoveVector = original` only when the replay finishes.
        if (this.replayActive && this.replayPlayer) {
            const v = this.replayPlayer.getMoveVector();
            this.input.getMoveVector = () => v;
            this.replayPlayer.tick();
            if (this.replayPlayer.done) {
                // Out of frames: end the replay before computing player update
                // so the run terminates cleanly on the next loop iteration.
                this._endReplay();
                return;
            }
        }

        // iter-15: snapshot the current input so the recorder + tutorial
        // both see the same vector this frame. Reading `getMoveVector`
        // twice would otherwise be cheap but inconsistent under replay.
        const moveSnapshot = this.input.getMoveVector();
        this._lastMoveVec = { x: moveSnapshot.x, y: moveSnapshot.y };
        if (this.replayRecorder && !this.replayActive) {
            this.replayRecorder.record(this._lastMoveVec);
        }
        // Tutorial state-machine tick. Cheap no-op unless active.
        if (this.tutorial?.active) {
            this.tutorial.tick(dt, this._lastMoveVec);
            this._renderTutorialBanner();
        }

        // Muerte con la animación de D2 antes de la pantalla de "HAS MUERTO".
        if (this._dyingTimer > 0) {
            this._dyingTimer -= dt;
            this.player.anim?.update(dt);
            this._updateParticlesAndText(dt);
            if (this._dyingTimer <= 0) this.gameOver();
            return;
        }
        this.player.update(dt, this);
        if (this.player.dead) {
            if (this.player.transformed) this.player.setTransform(null); // la muerte vuelve a la forma humana
            if (this.player.anim?.has('dt') && !this.replayActive) {
                this.player.anim.play('dt', true);
                this._dyingTimer = 1.8;
                this.shake?.(0.3);
                return;
            }
            this.gameOver();
            return;
        }
        // iter-14: stage modifiers — cold tick (no-op on forest/crypt).
        this._applyColdTick(dt);

        // iter-20: pacifist-provoked timer. Counts up while the player has
        // zero kills; a single kill breaks the streak and forfeits the
        // window for the rest of the run (we cap at 60 + 1 to avoid
        // unbounded float growth and to make the achievement check trivial).
        if (this.run) {
            if (this.kills === 0) {
                if ((this.run.pacifistTimer || 0) < 61) {
                    this.run.pacifistTimer = (this.run.pacifistTimer || 0) + dt;
                }
            }
        }

        // Spatial hash rebuild BEFORE anyone queries it.
        this.spatial.insertAll(this.enemies);

        this._updateEnemies(dt, hpMult, dmgMult);
        this._updateProjectiles(dt);
        this._updateD2(dt);
        this._updateEnemyProjectiles(dt);
        this._updateMines(dt);
        this._updateExpOrbs(dt);
        this._updateRpg(dt);
        this._maybeTriggerLevelUp();
        this._updateParticlesAndText(dt);

        this.world?.update(dt);
        this.story?.update(dt);
        this.talk?.update();
        // 0.93: los campos de la Historia tienen la densidad de D2 (menos hordas que el Survivor)
        if (this.act1) this.act1.update(dt, hpMult, dmgMult, (diff.spawnMult || 1) * (this.world?.d2 ? 0.4 : 1));
        else this._spawnLogic(dt, hpMult, dmgMult, diff.spawnMult);

        // Speedrun splits: push once per threshold as gameTime crosses them.
        if (this.speedrunMode) {
            const thresholds = CONFIG.SPEEDRUN_SPLITS;
            while (
                this._nextSplitIdx < thresholds.length &&
                this.gameTime >= thresholds[this._nextSplitIdx]
            ) {
                const mark = thresholds[this._nextSplitIdx];
                this.speedrunSplits.push({
                    mark,
                    realMs: performance.now() - this.speedrunStart
                });
                this._nextSplitIdx++;
            }
        }

        // Achievement ticks (cheap: most checks short-circuit).
        this.achievements.check(this);
        this._flushAchievementToasts();

        // HUD
        this.ui.updateHud(this);

        // Camera
        this.camera.update(dt, this.save.settings.screenShake);
        this._updateCamera(dt);
    }

    /**
     * Position the camera so the player sits in the centre of the viewport,
     * clamped so the camera never shows arena out-of-bounds. Called every
     * frame from `update()` and once from `start()` to avoid a first-frame
     * snap. Stored on `this.camera.worldX/worldY` (top-left of the viewport
     * in arena coords). Render translates by `-worldX + shake.x` etc.
     */
    _updateCamera(dt) {
        if (!this.player) return;
        // 0.975: modos de cámara (zoom, adelantada, suave o rígida)
        const cp = this._camPrefs || (this._camPrefs = loadCam(this));
        if (this._zoom === undefined || !dt) this._zoom = cp.zoom;
        else if (!this._pinch) this._zoom += (cp.zoom - this._zoom) * Math.min(1, dt * 6);
        const z = (CONFIG.ZOOM = this._zoom);
        const vw = (CONFIG.VIEW_W = CONFIG.CANVAS_WIDTH / z);
        const vh = (CONFIG.VIEW_H = CONFIG.CANVAS_HEIGHT / z);
        const aw = CONFIG.ARENA_WIDTH ?? vw;
        const ah = CONFIG.ARENA_HEIGHT ?? vh;
        const [ccx, ccy] = camCenter((this._camSt ||= {}), this.player, cp, dt);
        let wx = ccx - vw / 2;
        let wy = ccy - vh / 2;
        // 1.0: con áreas cosidas (Historia) el tope es el conjunto del mapa y sus vecinos: al cruzar no salta la cámara
        let [x0, y0, x1, y1] = [0, 0, aw, ah];
        for (const nb of this.story?.nbrs || []) {
            if (nb.dx === undefined || !nb.m.meta) continue;
            x0 = Math.min(x0, nb.dx);
            y0 = Math.min(y0, nb.dy);
            x1 = Math.max(x1, nb.dx + nb.m.meta.w * nb.m.k);
            y1 = Math.max(y1, nb.dy + nb.m.meta.h * nb.m.k);
        }
        if (wx > x1 - vw) wx = x1 - vw;
        if (wy > y1 - vh) wy = y1 - vh;
        if (wx < x0) wx = x0;
        if (wy < y0) wy = y0;
        this.camera.worldX = wx;
        this.camera.worldY = wy;
    }

    // --- update() helpers (kept close to the orchestrator for locality) ---
    _computeDifficultyMults() {
        const diff =
            Difficulty[(this.save.settings.difficulty || 'normal').toUpperCase()] ||
            Difficulty.NORMAL;
        // 0.83: empezar directamente en Pesadilla/Infierno equivale a llegar tras vencer a Baal (75/150 min)
        // 0.95: mapas de 30 min: Baal llega a los 150 min y la dificultad sube a la mitad por minuto (igual al final de cada mapa)
        const off = [0, 4500, 9000][this.act1?.diff || 0] * ACT_TIME;
        const t = this.world ? this.world.areaT * ACT_TIME + off : Math.max(this.gameTime, off);
        const timeDiff = 1 + Math.floor(t / 60) * (0.3 / ACT_TIME);
        // Stage modifier folds into hpMult at the source so every spawn path
        // (waves, splitter children, bosses) inherits the +20% on tundra
        // without each call site reaching back into stages.js.
        const stageHpMult = this.stageMods?.enemyHpMult ?? 1;
        // 0.93: en la Historia los monstruos llevan los valores de D2 (StoryWorld.d2Stats), sin escalado por tiempo
        if (this.world?.d2) return { diff, hpMult: 1, dmgMult: 1 };
        return {
            diff,
            hpMult: diff.hpMult * timeDiff * stageHpMult,
            dmgMult: diff.dmgMult * timeDiff
        };
    }

    /**
     * iter-14: tundra cold tick. Drains 1 HP every `coldTickInterval` seconds
     * (default 10) on stages that opt in. Skipped on stages with
     * `coldTickInterval == 0` (forest, crypt). Bypasses i-frames and armor on
     * purpose — it's an attrition mechanic, not damage — and never kills the
     * player outright (clamps at 1 HP) so death is always attributable to a
     * real hit.
     */
    _applyColdTick(dt) {
        const mods = this.stageMods;
        if (!mods || !mods.coldTickInterval) return;
        if (!this.player || this.player.dead) return;
        this._coldTickAccum += dt;
        while (this._coldTickAccum >= mods.coldTickInterval) {
            this._coldTickAccum -= mods.coldTickInterval;
            const dmg = mods.coldTickDamage || 1;
            // Drain HP without going through takeDamage so we don't refresh
            // i-frames or trigger the no-hit invalidation (cold is ambient).
            const next = Math.max(1, this.player.hp - dmg);
            if (next < this.player.hp) {
                this.player.hp = next;
                this.createFloatingText(`-${dmg}❄`, this.player.x, this.player.y - 36, '#88ccff');
            }
        }
    }

    _updateEnemies(dt, hpMult, dmgMult) {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            e.update(dt, this);

            const dx = e.x - this.player.x;
            const dy = e.y - this.player.y;
            const d = Math.hypot(dx, dy);
            // D2: enfriado ataca a la mitad de velocidad; congelado no ataca
            const chilled = e.slowTimer > 0 ? 0.5 : 1;
            if (e._atkCd > 0) e._atkCd -= dt * chilled;
            if (d < e.size + this.player.size && !this.player.invincible && !(e._atkCd > 0) && !(e.st?.freeze > 0)) {
                const hd = e.hitDamage ?? e.damage;
                // D2: índice de ataque del monstruo contra tu defensa, y bloqueo con escudo
                const res = this.rpg ? monsterHits(this, e) : 'hit';
                e._atkCd = 0.7;
                if (res === 'block') {
                    this.createFloatingText('Bloqueo', this.player.x, this.player.y - 40, '#c7b377');
                    this.sfx.play('hit_blunt', 0.35, 0.1);
                    continue;
                }
                if (res === 'miss') continue;
                this.player.takeDamage(hd, this);
                this.act1?.onPlayerHit(e);
                // Doncella de Hierro y Espinas: el enemigo recibe parte del golpe
                const refl = (e.st?.curseT > 0 ? e.st.reflect : 0) + (this.rpg?.mods.thorns || 0);
                if (refl > 0) e.takeDamage(hd * refl, { noSplash: true });
                // objetos de D2: espinas (daño fijo al atacante), daño recibido al maná y «al recibir golpe»
                const m = this.rpg?.mods;
                if (m?.thornsFlat) e.takeDamage(m.thornsFlat, { noSplash: true });
                if (m?.dmgToMana && this.player.maxMana > 0) this.player.mana = Math.min(this.player.maxMana, this.player.mana + hd * m.dmgToMana);
                itemProc(this, 'gethit', e);
                this.createFloatingText(
                    Math.round(hd),
                    this.player.x,
                    this.player.y - 30,
                    '#ff3333'
                );
            }

            if (e.hp <= 0) {
                this._onEnemyKilled(e, hpMult, dmgMult);
                this.enemies.splice(i, 1);
                continue;
            }

            if (d > CONFIG.DESPAWN_RADIUS / Math.min(1, CONFIG.ZOOM) && !e.boss) {
                this.enemies.splice(i, 1);
            }
        }
    }

    _onEnemyKilled(e, hpMult, dmgMult) {
        this.kills++;
        this.act1?.onKilled(e);
        if (e.d2) this.sfx.play('mdeath_' + e.d2.tok, e.boss ? 0.9 : 0.35, e.boss ? 0 : 0.09);
        if (e.d2 && e.anim?.sprite) {
            this.corpses.push(new Corpse(e, e.d2));
            while (this.corpses.length > (GFX.get().corpses || 80)) this.corpses.shift();
        }
        this.createParticles(e.x, e.y, e.color, e.boss ? 40 : 8);
        this.effects.hit(e.x, e.y, this._rgbFromHex(e.color));
        this.dropExp(e.x, e.y, e.expValue);
        this._rpgOnKill(e);
        if (e.boss) {
            this.shake(0.5);
            this.audio.explosion();
            this.achievements.onBossDefeated(e.id);
            this._announce(`${e.type?.name || e.id} derrotado`);
            // Mark no-hit-boss if the player's unhit streak is longer than
            // the fight itself. We use the unhit timer (seconds without
            // damage) as a cheap proxy; any damage during the fight resets it.
            if (this.player.unhitTimer >= 8) this.run.noHitBoss = true;
            // Speedrun: record wall-clock seconds until each boss.
            if (e.id === 'void_lord') {
                this.run.realSecondsToVoidLord =
                    (performance.now() - this._runStartWallClock) / 1000;
            }
            // iter-20: hidden Speedrunner Plus achievement. Any boss kill in
            // under 5 minutes wall-clock counts. The pause anchor inside
            // `togglePause` keeps `_runStartWallClock` honest, so a player
            // can't pad the timer by sitting in the pause menu.
            if (this._runStartWallClock) {
                const realSec = (performance.now() - this._runStartWallClock) / 1000;
                if (realSec < 300) this.run.fastBossClear = true;
            }
        }
        if (e.splitter && e.type.splitInto) {
            const childDef = findEnemyDef(e.type.splitInto);
            if (childDef) {
                const n = e.type.splitCount || 2;
                for (let k = 0; k < n; k++) {
                    const a = (k / n) * Math.PI * 2;
                    this.enemies.push(
                        new Enemy(
                            e.x + Math.cos(a) * 14,
                            e.y + Math.sin(a) * 14,
                            childDef,
                            hpMult,
                            dmgMult
                        )
                    );
                }
            }
        }
        this.audio.hit();
    }

    _updateProjectiles(dt) {
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.update(dt, this);
            // Historia: los proyectiles chocan con las paredes como en D2 (Survivor no).
            if (!p.shouldRemove && this._wallHit(p)) {
                p._onEnd(this);
                p.shouldRemove = true;
            }
            if (p.shouldRemove) {
                this.projectiles.splice(i, 1);
                continue;
            }

            const range = p.size + 32;
            for (const enemy of this.spatial.queryRect(p.x, p.y, range)) {
                if (p.hitEnemies.has(enemy)) continue;
                const d = Math.hypot(p.x - enemy.x, p.y - enemy.y);
                if (d < enemy.size + p.size) {
                    let dmg = p.damage;
                    const chance = this.player.getCritChance();
                    const crit = chance > 0 && Math.random() < chance;
                    if (crit) dmg *= 2;
                    enemy.takeDamage(dmg);
                    p.hitEnemies.add(enemy);
                    if (enemy.hp > 0) {
                        this.createFloatingText(
                            Math.round(dmg),
                            enemy.x,
                            enemy.y - 20,
                            crit ? '#ffee44' : '#fff',
                            { crit }
                        );
                    }
                    // iter-15 polish: brief red flash on critical hits, opt-out
                    // via Settings → criticalFlash. Suppressed when reduced
                    // motion is on so it never overrides accessibility.
                    if (
                        crit &&
                        this.save.settings.criticalFlash !== false &&
                        !this.save.settings.reducedMotion
                    ) {
                        this.effects.criticalHit();
                    }
                    this.effects.hit(enemy.x, enemy.y);
                    if (!p.piercing) {
                        p._onEnd(this);
                        p.shouldRemove = true;
                        break;
                    }
                }
            }
        }
    }

    _updateEnemyProjectiles(dt) {
        for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
            const ep = this.enemyProjectiles[i];
            ep.update(dt, this);
            if (!ep.shouldRemove && this._wallHit(ep)) ep.shouldRemove = true;
            if (ep.shouldRemove) this.enemyProjectiles.splice(i, 1);
        }
    }

    _wallHit(p) {
        const st = this.story;
        return !!(st?.ready && st.blocked(p.x, p.y));
    }

    _updateMines(dt) {
        for (let i = this.mines.length - 1; i >= 0; i--) {
            const m = this.mines[i];
            m.update(dt, this);
            if (m.shouldRemove) this.mines.splice(i, 1);
        }
    }

    _updateExpOrbs(dt) {
        // iter-15: snapshot the orb-collected counter before the per-frame
        // update so we can fire `tutorial.notifyOrbPickup()` on the rising
        // edge. ExpOrb.update bumps `game.run.orbsCollected`; comparing the
        // two values is cheaper than wrapping ExpOrb.
        const before = this.run?.orbsCollected || 0;
        for (let i = this.expOrbs.length - 1; i >= 0; i--) {
            const o = this.expOrbs[i];
            o.update(dt, this);
            if (o.shouldRemove) this.expOrbs.splice(i, 1);
        }
        if (this.tutorial?.active) {
            const after = this.run?.orbsCollected || 0;
            for (let k = 0; k < after - before; k++) {
                this.tutorial.notifyOrbPickup();
            }
            if (after !== before) this._renderTutorialBanner();
        }
    }

    // --- RPG layer ---------------------------------------------------------
    /** Item level of fresh drops: hero level plus a bonus for time survived. */
    rpgIlvl() {
        return Math.max(1, (this.player?.level || 1) + Math.floor(this.gameTime / 60));
    }

    _updateRpg(dt) {
        if (!this.rpg) return;
        this.rpg.tick(dt);
        for (let i = this.lootDrops.length - 1; i >= 0; i--) {
            const d = this.lootDrops[i];
            d.update(dt, this);
            if (d.shouldRemove) this.lootDrops.splice(i, 1);
        }
        this._updatePickAllBtn();
        this.rpgUI?.refreshHud();
    }

    _rpgOnKill(e) {
        if (!this.rpg) return;
        // objetos de D2: vida/maná por cada muerte y «al matar»
        const m = this.rpg.mods;
        if (m.lifeOnKill) this.player.heal(m.lifeOnKill);
        if (m.manaOnKill && this.player.maxMana > 0) this.player.mana = Math.min(this.player.maxMana, this.player.mana + m.manaOnKill);
        itemProc(this, 'kill', e);
        const drops = this._d2Drops(e) || rollDrops({
            ilvl: Math.max(this.rpgIlvl(), monsterLevel(e, this.gameTime)), // 0.83: como D2, el nivel del monstruo manda
            mf: this.rpg.mods.magicFind || 0,
            gf: this.rpg.mods.goldFind || 0,
            boss: !!e.boss,
            elite: !!e._elite && e._elite !== 'minion',
            classId: this.rpg.classId,
            allow: lootFilter(this.rpg) // solo cae lo que tu personaje puede usar
        });
        // Bound the world list so a huge horde can never bloat the frame.
        for (const payload of drops) {
            if (this.lootDrops.length >= 120) this.lootDrops.shift();
            this.lootDrops.push(new LootDrop(e.x, e.y, payload, { scatter: e.boss ? 80 : 26 }));
        }
    }

    /**
     * 0.98: botín de D2 (clases de tesoro originales). Historia: como D2 (la primera muerte de un jefe de misión usa su
     * botín de misión). Survivor: la misma esencia escalada a las hordas: los monstruos normales tiran su tesoro una de
     * cada SURV_TC veces (campeones y únicos más, jefes siempre) y solo cae equipo que tu personaje puede usar.
     */
    _d2Drops(e) {
        if (!dropsReady()) return null;
        const story = !!this.world;
        const elite = e._elite && e._elite !== 'minion' ? e._elite : null;
        const boss = !!e.boss;
        if (!story) {
            const p = boss ? 1 : elite === 'unique' ? SURV_TC.unique : elite === 'champion' ? SURV_TC.champion : SURV_TC.normal;
            if (Math.random() >= p) return [];
        }
        const mlvl = monsterLevel(e, this.gameTime);
        const mf = this.rpg.mods.magicFind || 0;
        const list = rollTC({
            key: monKey(e),
            base: e._boss?.base,
            elite,
            boss,
            quest: story && boss && this.world.firstQuestKill?.(e._boss?.id),
            diff: MLVL.diff || 0,
            mlvl,
            mf: Math.round(mf * 100) // magicFind va en fracción (0.5 = 50 %)
        });
        if (!list) return null;
        const out = d2DropItems(list, { ilvl: mlvl, gf: this.rpg.mods.goldFind || 0, classId: this.rpg.classId, allow: story ? null : lootFilter(this.rpg), totem: story });
        // Survivor: los hechizos únicos de siempre (Antorcha, Annihilus, Fortuna de Gheed), muy raros (en D2 son de eventos)
        const uc = story ? 0 : (boss ? 0.02 : elite ? 0.004 : 0) * (1 + Math.min(2, mf) * 0.25);
        if (uc && Math.random() < uc) out.push(generateUniqueCharm(mlvl, Math.random, this.rpg.classId));
        return out;
    }

    /** Objeto cuya etiqueta está bajo el punto (coordenadas del lienzo). */
    _lootAt(x, y) {
        if (!this.lootDrops?.length || !this.camera) return null;
        const wx = x / CONFIG.ZOOM + this.camera.worldX - this.camera.x;
        const wy = y / CONFIG.ZOOM + this.camera.worldY - this.camera.y;
        for (let i = this.lootDrops.length - 1; i >= 0; i--) {
            const r = this.lootDrops[i].lbl;
            if (r && wx >= r.x - 4 && wx <= r.x + r.w + 4 && wy >= r.y - 4 && wy <= r.y + r.h + 4) return this.lootDrops[i];
        }
        return null;
    }

    /** Tocar la etiqueta de un objeto lo recoge (como el clic de D2). */
    _tapLoot(x, y) {
        const d = this._lootAt(x, y);
        if (!d || !this.rpg) return false;
        d.pickNow(this);
        return true;
    }

    /** Botón «Recoger todo»: lo que se ve en pantalla y quepa. */
    pickAllLoot() {
        if (!this.rpg) return;
        let n = 0;
        for (const d of this.lootDrops) if (d.lbl && !d.shouldRemove && d.pickNow(this)) n++;
        if (!n) this.createFloatingText('Nada que recoger', this.player.x, this.player.y - 56, '#d8c38a');
        this._updatePickAllBtn(true);
    }

    _updatePickAllBtn(force) {
        this._pickBtnT = (this._pickBtnT || 0) - (force ? 99 : 1);
        if (this._pickBtnT > 0) return;
        this._pickBtnT = 15;
        const b = this._pickBtn || (this._pickBtn = document.getElementById('btnPickAll'));
        if (!b) return;
        const any = this.state === GameState.PLAYING && this.lootDrops.some((d) => d.lbl && !d.shouldRemove && d.payload.kind !== 'gold');
        if (b.hidden === any) b.hidden = !any;
    }

    /** Put an item back on the ground next to the hero (Drop button). */
    dropLoot(item) {
        if (!this.player) return;
        this.lootDrops.push(new LootDrop(this.player.x, this.player.y + 30, item, { delay: 0.2, scatter: 40, manual: true }));
    }

    /** Árbol de habilidades de D2 (pausa el juego mientras está abierto). */
    openTree() {
        if (!this.rpg || this.tree.isOpen) {
            if (this.tree.isOpen) this.tree.close();
            return;
        }
        if (this.state !== GameState.PLAYING && this.state !== GameState.LEVEL_UP) return;
        const prev = this.state;
        this.state = GameState.PAUSED;
        this._pauseStartedAt = performance.now();
        this.sfx.play('window', 0.5);
        this.tree.open(() => {
            if (this.state === GameState.PAUSED) this.state = prev === GameState.LEVEL_UP ? GameState.PLAYING : prev;
            this.syncSkillWeapons();
            this._resumeLoop();
        });
    }

    /** Aviso del nivel 12: elegir camino (se recuerda en cada nivel; al 15 con auto-aprender, se elige solo). */
    promptPath() {
        const rpg = this.rpg;
        if (!rpg || rpg.path || this.pathUI.isOpen) return;
        if (rpg.level >= PATH_FORCE_LEVEL && rpg.auto.skills) {
            const first = pathsFor(rpg.classId)[0];
            if (first) this.pathUI.pick(first.id);
            return;
        }
        this._pathPending = true;
        setTimeout(() => this.openPath(), 450); // después del destello de subida de nivel
    }

    /** Reanuda el bucle tras una ventana que pausó el juego (árbol, camino…). */
    _resumeLoop() {
        if (this.state !== GameState.PLAYING) return;
        this.lastTime = performance.now();
        if (this.raf) cancelAnimationFrame(this.raf);
        this._scheduleFrame();
    }

    openPath(change = false) {
        const rpg = this.rpg;
        if (!rpg || this.pathUI.isOpen) return;
        if (this.state !== GameState.PLAYING && this.state !== GameState.LEVEL_UP && !change) return;
        if (this.tree?.isOpen && !change) return;
        const prev = this.state;
        if (prev !== GameState.PAUSED) {
            this.state = GameState.PAUSED;
            this._pauseStartedAt = performance.now();
        }
        this.pathUI.open(
            () => {
                if (!change && this.state === GameState.PAUSED) this.state = prev === GameState.LEVEL_UP ? GameState.PLAYING : prev;
                if (change && this.tree?.isOpen) this.tree.render();
                this._resumeLoop();
            },
            { change }
        );
    }

    onPathChosen(id, refund = 0, gear = null) {
        this._pathPending = false;
        const rpg = this.rpg;
        const p = pathById(rpg.classId, id);
        this.hud.showBanner(p ? `CAMINO: ${p.name.toUpperCase()}` : 'CAMINO LIBRE', '#ffd060', 2.2);
        if (gear?.given?.length) setTimeout(() => this.hud.showBanner(`EQUIPADO: ${gear.given.join(' + ').toUpperCase()}`, '#c8b070', 2), 2300);
        this.sfx.play('levelup', 0.8);
        this.ringFx?.(this.player.x, this.player.y, 160, '#ffd060');
        this.applyTransform();
    }

    /** Aplica la transformación del camino (Hombre lobo) al sprite del héroe. */
    applyTransform() {
        if (!this.player || !this.rpg) return;
        this.player.setTransform?.(transformOf(this.rpg));
    }

    openRpg(tab = 'inv', npc) {
        if (!this.rpg) return;
        if (tab === 'skills') return this.openTree();
        if (this.state === GameState.PLAYING) {
            this.state = GameState.PAUSED;
            this._rpgOpen = true;
            this._pauseStartedAt = performance.now();
            this.rpgUI.open(tab, npc);
        } else if (this._rpgOpen) {
            if (this.rpgUI.tab === tab) this.closeRpg();
            else this.rpgUI.setTab(tab);
        }
    }

    closeRpg() {
        if (!this._rpgOpen) return;
        this._rpgOpen = false;
        this.rpgUI.close();
        this.state = GameState.PLAYING;
        this.lastTime = performance.now();
        // Same wall-clock bookkeeping as togglePause(): panel time isn't run time.
        if (this._pauseStartedAt) {
            const paused = performance.now() - this._pauseStartedAt;
            if (paused > 0 && Number.isFinite(paused)) {
                if (this.speedrunStart) this.speedrunStart += paused;
                if (this._runStartWallClock) this._runStartWallClock += paused;
            }
            this._pauseStartedAt = 0;
        }
        this._scheduleFrame();
    }

    /** C / T / I open the panel, 1-4 drink belt potions. */
    _bindRpgHotkeys() {
        if (typeof window === 'undefined') return;
        window.addEventListener('keydown', (e) => {
            if (!this.rpg || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
            const tag = (e.target && e.target.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            const k = e.key.toLowerCase();
            const tabs = { c: 'stats', t: 'skills', i: 'inv' };
            if (tabs[k]) {
                e.preventDefault();
                this.openRpg(tabs[k]);
            } else if (k === 'z' && this.state === GameState.PLAYING) {
                this.cycleZoom();
            } else if (e.key === 'Tab' && this.state === GameState.PLAYING) {
                e.preventDefault();
                this.mapBig = !this.mapBig; // 0.975: automapa grande superpuesto (como el Tab de D2)
            } else if (k >= '1' && k <= String(RPG.BELT_SLOTS) && this.state === GameState.PLAYING) {
                this.rpg.usePotion(Number(k) - 1);
                this.rpgUI.refreshHud(true);
            }
        });
    }

    _maybeTriggerLevelUp() {
        if (this._pendingLevelUps > 0 && this.state === GameState.PLAYING) {
            this._pendingLevelUps--;
            this.state = GameState.LEVEL_UP;
            this.audio.levelUp();
            this.effects.levelUp(this.player.x, this.player.y);
            // iter-19: ascending-ramp vibration. Distinct shape from the
            // hurt single-pulse and the boss triple so the player can
            // tell what just happened from the haptic alone.
            this.haptics?.levelUp();
            this._announce(`Nivel ${this.player.level}`);
            // Con la capa de D2 no hay cartas: los puntos van al árbol original.
            if (this.rpg) {
                this.state = GameState.PLAYING;
                this.hud.showBanner(`NIVEL ${this.player.level}`, '#ffd060', 1.3);
                const learned = this.rpg.lastAutoLearned || [];
                this.rpg.lastAutoLearned = [];
                if (learned.length) {
                    const names = learned.map((k) => skillInfo(this.rpg.classId, k)?.name || k);
                    this.createFloatingText('+ ' + [...new Set(names)].join(', '), this.player.x, this.player.y - 100, '#9fd0ff');
                }
                if (this.rpg.skillPoints > 0 && !this.rpg.auto.skills) this.openTree();
                return;
            }
            // iter-15: notify the tutorial state machine — its "level up"
            // step waits for exactly this event.
            if (this.tutorial?.active) {
                this.tutorial.notifyLevelUp();
                this._renderTutorialBanner();
            }
            this.ui.showLevelUp(this.player, (choice) => this._applyUpgrade(choice));
        }
    }

    _updateParticlesAndText(dt) {
        for (let i = this.corpses.length - 1; i >= 0; i--) {
            const c = this.corpses[i];
            c.update(dt);
            if (c.shouldRemove) this.corpses.splice(i, 1);
        }
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const part = this.particles[i];
            part.update(dt);
            if (part.life <= 0) {
                this.pools.particle.release(part);
                this.particles.splice(i, 1);
            }
        }
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.update(dt);
            if (ft.life <= 0) {
                this.pools.floatingText.release(ft);
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    /** Broadcast a short message to screen readers via the a11y live region. */
    _announce(msg) {
        if (typeof document === 'undefined') return;
        const el = document.getElementById('a11yLiveRegion');
        if (!el) return;
        // Toggle textContent to force SR re-announce if the message repeats.
        el.textContent = '';
        // Microtask flush before writing so ATs pick up the change.
        Promise.resolve().then(() => {
            el.textContent = msg;
        });
    }

    _applyUpgrade(choice) {
        if (choice) {
            if (choice.type === 'weapon') {
                const existing = this.player.weapons.find((w) => w.id === choice.data.id);
                if (existing) {
                    const prevLvl = existing.level;
                    existing.levelUp();
                    if (existing.level >= CONFIG.WEAPON_MAX_LEVEL) {
                        this.achievements.onWeaponMaxed();
                        // Track how many distinct weapons have been maxed this run.
                        if (prevLvl < CONFIG.WEAPON_MAX_LEVEL) {
                            this.run.maxedWeaponCount = (this.run.maxedWeaponCount || 0) + 1;
                        }
                    }
                    // Early-Evolve achievement: fire when the weapon actually
                    // crosses into its evolution tier before 7:00.
                    if (
                        existing.def.evolveLevel &&
                        prevLvl < existing.def.evolveLevel &&
                        existing.level >= existing.def.evolveLevel &&
                        this.gameTime < CONFIG.EARLY_EVOLVE_THRESHOLD
                    ) {
                        this.run.evolvedBefore = this.run.evolvedBefore || {};
                        this.run.evolvedBefore.sevenMin = true;
                    }
                } else {
                    this.player.weapons.push(new Weapon(choice.data));
                }
            } else {
                this.player.passives[choice.data.id] ??= { def: choice.data, count: 0 };
                if (this.player.passives[choice.data.id].count < CONFIG.PASSIVE_MAX_STACK) {
                    this.player.passives[choice.data.id].count++;
                    this.player.recalculateStats();
                    this.run.passivesPicked = (this.run.passivesPicked || 0) + 1;
                }
            }
        }
        this.ui.hideLevelUp();
        this.state = GameState.PLAYING;
        this.lastTime = performance.now();
    }

    _selectWave() {
        const t = this.gameTime;
        const list = this.stageWaves && this.stageWaves.length ? this.stageWaves : WAVES;
        let match = list[list.length - 1];
        for (const w of list) {
            if (t >= w.from && t < w.to) {
                match = w;
                break;
            }
        }
        if (this._lastAnnouncedWave !== match.label) {
            this._lastAnnouncedWave = match.label;
        }
        return match;
    }

    _spawnLogic(dt, hpMult, dmgMult, diffSpawnMult) {
        const wave = this.currentWave;
        const waveMult = wave.spawnMult || 1;
        const maxEnemies = Math.min(CONFIG.MAX_ENEMIES, 20 + Math.floor(this.gameTime / 10));
        const interval = Math.max(0.2, 1.2 - this.gameTime / 200) / (diffSpawnMult * waveMult);
        this._spawnAccumulator += dt;

        while (this._spawnAccumulator >= interval && this.enemies.length < maxEnemies) {
            this._spawnAccumulator -= interval;
            this._spawnOne(wave.pool, hpMult, dmgMult);
        }

        // Boss triggers (warning 5s before). Use the per-stage boss list so
        // stage-specific timing overrides (e.g. crypt's earlier Reaper) fire.
        const bossList =
            this.stageBosses && this.stageBosses.length ? this.stageBosses : Object.values(BOSSES);
        for (const boss of bossList) {
            const warnAt = boss.spawnAt - 5;
            if (this.gameTime >= warnAt && !this._bossWarnedAt.has(boss.id)) {
                this._bossWarnedAt.add(boss.id);
                this.audio.bossWarn();
            }
            if (this.gameTime >= boss.spawnAt && !this._bossesSpawned.has(boss.id)) {
                this._bossesSpawned.add(boss.id);
                this._spawnBoss(boss, hpMult, dmgMult);
            }
        }
    }

    _spawnOne(pool, hpMult, dmgMult) {
        // Speedrun + Daily both want determinism; either uses speedrunRng.
        const rng =
            (this.speedrunMode || this.dailyMode) && this.speedrunRng ? this.speedrunRng : null;
        const frnd = rng ? () => rng.nextFloat() : Math.random;
        // pickWeighted honours the active stage's poolOverrides; with default
        // stage (forest) all weights are 1 so it degrades to a uniform pick.
        const pick =
            pickWeighted(pool, this.stageId, frnd) || pool[Math.floor(frnd() * pool.length)];
        const type = findEnemyDef(pick) || ENEMIES.BAT;
        const angle = frnd() * Math.PI * 2;
        const dist = spawnRadius() + frnd() * 120;
        const x = this.player.x + Math.cos(angle) * dist;
        const y = this.player.y + Math.sin(angle) * dist;
        this.enemies.push(new Enemy(x, y, type, hpMult, dmgMult));
    }

    _spawnBoss(bossDef, hpMult, dmgMult) {
        const angle = Math.random() * Math.PI * 2;
        const d = spawnRadius() * 0.8;
        const x = this.player.x + Math.cos(angle) * d;
        const y = this.player.y + Math.sin(angle) * d;
        this.enemies.push(new Enemy(x, y, bossDef, hpMult, dmgMult));
        this.ui.showBossBanner();
        this.audio.bossSpawn();
        this.effects.bossSpawn();
        // iter-15 polish: bump boss-spawn camera shake by +50% (0.8 → 1.2).
        // The reduced-motion gate inside `shake()` still applies so
        // accessibility users are unaffected.
        this.shake(1.2);
        // iter-19: triple-pulse vibration so the player feels the warning
        // even with audio off / sleeve-pocket play.
        this.haptics?.bossSpawn();
        this._announce(`Boss incoming: ${bossDef.name || bossDef.id}`);
    }

    _flushAchievementToasts() {
        const toasts = this.achievements.takeToasts();
        if (toasts.length) saveSave(this.save); // 1.0: el logro queda guardado al momento (la Historia no termina «partida»)
        for (const ach of toasts) {
            this.ui.showAchievementToast(ach);
            this.audio.achievement();
            this.effects.achievement();
            this._announce(`Achievement unlocked: ${ach.name}. ${ach.description}`);
            // iter-20: harmless emoji-rain celebration the first time the
            // player crosses the 15-minute Survivor threshold. We trigger
            // off the achievement-just-unlocked event rather than polling
            // the save flag so a returning player who already has the
            // achievement doesn't get rained on every run.
            if (ach.id === 'survive_15min' && !this.act1) {
                const w = CONFIG.CANVAS_WIDTH;
                const h = CONFIG.CANVAS_HEIGHT;
                this.effects.celebrate(w, h);
            }
        }
    }

    _rgbFromHex(hex) {
        // Accept '#rrggbb' and return 'r,g,b' for effects layer.
        if (!hex || hex[0] !== '#') return '255,255,255';
        const n = parseInt(hex.slice(1), 16);
        return `${(n >> 16) & 0xff},${(n >> 8) & 0xff},${n & 0xff}`;
    }

    // --- Helpers ----------------------------------------------------------
    dropExp(x, y, amount) {
        this.expOrbs.push(new ExpOrb(x, y, amount));
    }
    createParticles(x, y, color, n) {
        const pm = GFX.get().particles ?? 1;
        if (pm < 1) n = Math.floor(n * pm + Math.random());
        if (this.save.settings.reducedMotion) n = Math.min(n, 2);
        for (let i = 0; i < n; i++) {
            this.particles.push(this.pools.particle.acquire(x, y, color));
        }
    }
    createFloatingText(text, x, y, color, opts) {
        if (this.save.settings.reducedMotion) return;
        // damageNumbers toggle (default on). Backwards-compatible: an older
        // save without the field still gets numbers because we treat
        // `undefined` as on.
        if (this.save.settings.damageNumbers === false) return;
        this.floatingTexts.push(this.pools.floatingText.acquire(text, x, y, color, opts || {}));
    }
    /** 0.975: cambia y guarda las opciones de cámara del modo actual. */
    setCam(p) {
        saveCam(this, p);
        this._camPrefs = loadCam(this);
    }

    /** 0.975: Z: cerca → normal → lejos. */
    cycleZoom() {
        const z = this._camPrefs?.zoom ?? 1;
        const i = ZOOMS.findIndex((x) => Math.abs(x[0] - z) < 0.05);
        const n = ZOOMS[(i + 1) % ZOOMS.length];
        this.setCam({ zoom: n[0] });
        this.hud?.showBanner?.('ZOOM: ' + n[1].toUpperCase(), '#c7b377', 1.2);
    }

    shake(amount) {
        amount *= this._camPrefs?.shake ?? 1; // 0.975: temblor reducido o sin temblor
        if (!amount) return;
        // Reduced-motion users get no camera shake even if the setting is on.
        const prm =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        if (this.save.settings.screenShake && !prm && !this.save.settings.reducedMotion) {
            this.camera.shake(amount);
        }
    }

    // called by Player via takeDamage
    onPlayerHurt(_amount) {
        this.rpg?.wear('armor'); // 0.99.8: desgaste de la armadura (Historia)
        this.audio.damage();
        this.shake(0.25);
        // iter-19: short single-pulse vibration. No-ops on platforms without
        // navigator.vibrate or when the user has switched it off.
        this.haptics?.hurt();
    }

    onBossAbility(boss) {
        if (boss.ability === 'summon') {
            const childDef = findEnemyDef('skeleton');
            for (let i = 0; i < 3; i++) {
                const a = Math.random() * Math.PI * 2;
                const r = 80;
                this.enemies.push(
                    new Enemy(boss.x + Math.cos(a) * r, boss.y + Math.sin(a) * r, childDef, 2, 1.5)
                );
            }
            this.createParticles(boss.x, boss.y, '#aa33ff', 20);
        } else if (boss.ability === 'charge') {
            const dx = this.player.x - boss.x;
            const dy = this.player.y - boss.y;
            const d = Math.hypot(dx, dy) || 1;
            boss.x += (dx / d) * 120;
            boss.y += (dy / d) * 120;
            this.createParticles(boss.x, boss.y, '#ff3366', 15);
        }
    }

    // --- Rendering --------------------------------------------------------
    render(_dt) {
        if (this._holdFrame) return; // 0.97.5: se queda el último fotograma mientras llega el suelo del área nueva
        const ctx = this.ctx;
        const k = this.pixelScale || 1;
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ctx.imageSmoothingEnabled = GFX.get().smooth !== 'nitido';
        // 1) Background fill in screen space (no transform). This guarantees
        //    the viewport is always cleared even when the camera sits flush
        //    against an arena edge and a sliver would otherwise be unfilled.
        // 0.83: con el suelo de D2 ya listo, ese suelo tapa toda la pantalla (el relleno era una pasada de más)
        if (!this.act1?.tiles?.groundCanvas) {
            const bg = getBackgroundFor(this.stageId);
            ctx.fillStyle = bg.fill;
            ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
        }

        // 2) World-space pass: translate by -camera + shake so entity coords
        //    (which live in arena space) project into the viewport.
        ctx.save();
        ctx.scale(CONFIG.ZOOM, CONFIG.ZOOM); // 0.975: zoom de la cámara
        ctx.translate(-this.camera.worldX + this.camera.x, -this.camera.worldY + this.camera.y);

        if (this.act1) this.act1.drawGround(ctx);
        else {
            this._drawGround();
            this._drawGrid();
        }

        {
            const cam = this.camera;
            const x0 = cam.worldX - cam.x - 140;
            const y0 = cam.worldY - cam.y - 120;
            const x1 = x0 + CONFIG.VIEW_W + 280;
            const y1 = y0 + CONFIG.VIEW_H + 240;
            for (const c of this.corpses) if (c.x > x0 && c.x < x1 && c.y > y0 && c.y < y1) c.render(ctx);
        }
        for (const z of this.d2Zones) z.render(ctx);
        for (const t of this.sentries) t.render(ctx);
        for (const o of this.expOrbs) o.render(ctx);
        for (const d of this.lootDrops) d.render(ctx);
        for (const m of this.mines) m.render(ctx);
        // Enemigos y jugador ordenados por profundidad (y), como en D2.
        this._renderActors(ctx);
        if (this.player) {
            // Orbit shards live on the weapon, so render per-weapon extras here.
            for (const w of this.player.weapons) w.renderExtras?.(ctx);
        }
        for (const p of this.projectiles) p.render(ctx);
        for (const ep of this.enemyProjectiles) ep.render(ctx);
        for (const p of this.particles) p.render(ctx);
        for (const t of this.floatingTexts) t.render(ctx);

        ctx.restore();

        // Radio de luz del héroe (como en D2): oscurece lo lejano, enemigos incluidos.
        if (this.player && GFX.get().light) {
            // máscara de luz pre-dibujada a la resolución real (se rehace al cambiar el tamaño)
            const K = this.pixelScale || 1;
            const cw = this.canvas.width, ch = this.canvas.height;
            if (!this._lightMask || this._lightMask.k !== K || this._lightMask.w !== cw) {
                const c = document.createElement('canvas');
                c.width = cw * 2;
                c.height = ch * 2;
                const g = c.getContext('2d');
                const rg = g.createRadialGradient(cw, ch, 160 * K, cw, ch, 700 * K);
                rg.addColorStop(0, 'rgba(0,0,0,0)');
                rg.addColorStop(0.6, 'rgba(0,0,0,0.25)');
                rg.addColorStop(1, 'rgba(0,0,0,0.7)');
                g.fillStyle = rg;
                g.fillRect(0, 0, c.width, c.height);
                this._lightMask = { c, k: K, w: cw };
            }
            const px = (this.player.x - this.camera.worldX) * K * CONFIG.ZOOM;
            const py = (this.player.y - this.camera.worldY - 30) * K * CONFIG.ZOOM;
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(this._lightMask.c, Math.round(px - cw), Math.round(py - ch));
            ctx.restore();
        }

        // Etiquetas del botín (encima de la oscuridad, como en D2)
        if (this.lootDrops.length) {
            const cam = this.camera;
            ctx.save();
            ctx.scale(CONFIG.ZOOM, CONFIG.ZOOM);
            ctx.translate(-cam.worldX + cam.x, -cam.worldY + cam.y);
            const x0 = cam.worldX - cam.x;
            const y0 = cam.worldY - cam.y;
            renderLootLabels(ctx, this.lootDrops, { x0: x0 - 40, y0: y0 - 20, x1: x0 + CONFIG.VIEW_W + 40, y1: y0 + CONFIG.VIEW_H + 60 });
            ctx.restore();
        }

        // 3) Screen-space effects (flash, pulses, vignette) on top — these
        //    render relative to the viewport, not the world.
        this.effects.render(ctx, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
        // 4) HUD original de Diablo II
        if (this.player && this.state !== GameState.MENU) {
            if (this.act1) drawAutomap(ctx, this, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT); // 0.8
            this.hud.render(ctx, this);
            this.act1?.renderTopBar(ctx);
            this.world?.renderHud(ctx);
        }
    }

    /**
     * Draw enemies using the cached offscreen sprite when available. Bosses
     * and flashing enemies still go through the full per-frame path because
     * their visuals include HP bars and hit-flash highlights that the cached
     * bitmap cannot reproduce. This cuts per-enemy drawing calls from ~4
     * (gradient + two arcs + fill) to a single drawImage for the common case.
     */
    /** Toques y clics sobre el HUD de D2 (canvas). */
    _installHudInput() {
        const cv = this.canvas;
        if (!cv) return;
        const onDown = (ev) => {
            if (this.state !== GameState.PLAYING || !this.player) return;
            const r = cv.getBoundingClientRect();
            const pt = ev.touches ? ev.touches[0] : ev;
            const x = ((pt.clientX - r.left) / r.width) * CONFIG.CANVAS_WIDTH;
            const y = ((pt.clientY - r.top) / r.height) * CONFIG.CANVAS_HEIGHT;
            const hit = this.hud.hit(x, y, this);
            if (!hit && this._inMap(x, y)) {
                this.mapBig = !this.mapBig; // 0.975: tocar el minimapa abre o cierra el automapa grande
                ev.preventDefault?.();
                ev.stopPropagation?.();
                return;
            }
            if (!hit) {
                if (this._tapLoot(x, y)) {
                    ev.preventDefault?.();
                    ev.stopPropagation?.();
                }
                return;
            }
            ev.preventDefault?.();
            ev.stopPropagation?.();
            this._hudAction(hit);
        };
        cv.addEventListener('pointerdown', onDown);
        // 0.975: pellizcar con dos dedos acerca o aleja la cámara (el héroe se queda quieto mientras tanto)
        const zone = document.getElementById('gameContainer') || cv;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        let p0 = null;
        zone.addEventListener(
            'touchstart',
            (e) => {
                if (e.touches.length === 2 && this.state === GameState.PLAYING) {
                    p0 = { d: dist(e.touches), z: this._zoom ?? 1 };
                    this._pinch = true;
                }
            },
            { passive: true, capture: true }
        );
        zone.addEventListener(
            'touchmove',
            (e) => {
                if (!p0 || e.touches.length < 2) return;
                this._zoom = clampZoom(p0.z * (dist(e.touches) / Math.max(1, p0.d)));
            },
            { passive: true, capture: true }
        );
        const end = (e) => {
            if (!p0 || e.touches.length >= 2) return;
            p0 = null;
            this._pinch = false;
            this.setCam({ zoom: Math.round(this._zoom * 100) / 100 });
        };
        zone.addEventListener('touchend', end, { capture: true });
        zone.addEventListener('touchcancel', end, { capture: true });
    }

    /** 0.975: el punto (lógico) cae sobre el minimapa de la esquina. */
    _inMap(x, y) {
        const mr = this._mapRect;
        return !!mr && !this.mapBig && x >= mr[0] && x <= mr[0] + mr[2] && y >= mr[1] && y <= mr[1] + mr[3];
    }

    _hudAction(hit) {
        if (hit.press) {
            this.hud.press = hit.press;
            setTimeout(() => (this.hud.press = null), 140);
        }
        switch (hit.act) {
            case 'belt':
                if (this.rpg?.usePotion(hit.i)) this.rpgUI?.refreshHud(true);
                break;
            case 'pillar':
                this.hud.miniOpen = !this.hud.miniOpen;
                try {
                    localStorage.setItem('d2rs_minipanel', this.hud.miniOpen ? '1' : '0');
                } catch {
                    /* sin almacenamiento */
                }
                this.sfx.play('button', 0.5);
                break;
            case 'stats':
            case 'hand':
                this._chooseHand(hit.i);
                break;
            case 'skills':
            case 'inv':
                this.sfx.play('window', 0.5);
                this.openRpg(hit.act);
                break;
            case 'menu':
                this.sfx.play('button', 0.5);
                this.togglePause();
                break;
            case 'auto':
                this.toggleAutoStats();
                break;
            case 'path':
                this.sfx.play('window', 0.5);
                this.openPath(false);
                break;
        }
    }

    /** Activa/desactiva el auto-reparto con un efecto bien visible. */
    toggleAutoStats() {
        if (!this.rpg) return;
        const on = !this.rpg.auto.stats;
        const before = this.rpg.statPoints;
        this.rpg.setAuto('stats', on);
        const p = this.player;
        if (on) {
            this.hud.showBanner('AUTO-REPARTO ACTIVADO', '#ffd060');
            this.sfx.play('auto_on', 0.8, 0.2);
            this.createParticles(p.x, p.y - 30, '#ffcc33', 30);
            this.createParticles(p.x, p.y - 30, '#ff6a00', 20);
            this.spawnFx('fireexplode', p.x, p.y + 10, { scale: 1.1 });
            this.effects.levelUp?.(p.x, p.y);
            if (before > 0) this.createFloatingText(`+${before} puntos repartidos`, p.x, p.y - 90, '#ffd060');
        } else {
            this.hud.showBanner('AUTO-REPARTO DESACTIVADO', '#9a9080');
            this.sfx.play('auto_off', 0.7, 0.2);
            this.createParticles(p.x, p.y - 30, '#77706a', 26);
            this.createParticles(p.x, p.y - 50, '#3a3633', 18);
        }
        this.shake(0.12);
        this.rpgUI?.refreshHud(true);
    }

    /** Proyectiles, invocaciones y efectos de D2. */
    _updateD2(dt) {
        Enemy.elemTakenAll = this.rpg?.mods.elemTakenAll || 0;
        tickAura(this, dt);
        for (const arr of [this.d2Zones, this.d2Bolts, this.sentries]) {
            for (let i = arr.length - 1; i >= 0; i--) {
                arr[i].update(dt, this);
                if (arr[i].shouldRemove) arr.splice(i, 1);
            }
        }
        if (this.d2Zones.length > 120) this.d2Zones.splice(0, this.d2Zones.length - 120);
        if (this._rings) {
            for (let i = this._rings.length - 1; i >= 0; i--) {
                this._rings[i].t += dt;
                if (this._rings[i].t > 0.35) this._rings.splice(i, 1);
            }
        }
        for (let i = this.d2Missiles.length - 1; i >= 0; i--) {
            const m = this.d2Missiles[i];
            m.update(dt, this);
            if (m.shouldRemove) this.d2Missiles.splice(i, 1);
        }
        for (let i = this.minions.length - 1; i >= 0; i--) {
            const m = this.minions[i];
            m.update(dt, this);
            if (m.ttl !== undefined && (m.ttl -= dt) <= 0) m.dead = true;
            if (m.dead) {
                this.corpses.push(m.toCorpse());
                this.corpses[this.corpses.length - 1].raised = true;
                this.minions.splice(i, 1);
            }
        }
        for (let i = this.fxList.length - 1; i >= 0; i--) {
            const f = this.fxList[i];
            f.update(dt);
            if (f.shouldRemove) this.fxList.splice(i, 1);
        }
        if (this.fxList.length > 80) this.fxList.splice(0, this.fxList.length - 80);
        if (this._slashes) {
            for (let i = this._slashes.length - 1; i >= 0; i--) {
                this._slashes[i].t += dt;
                if (this._slashes[i].t > 0.18) this._slashes.splice(i, 1);
            }
        }
    }

    /** Onda de color (auras, campo estático). */
    ringFx(x, y, r, color) {
        (this._rings ||= []).push({ x, y, r, color, t: 0 });
    }

    /** Disparo de un mago esqueleto u otra invocación a distancia. */
    minionShoot(m, target) {
        const db = SKILL_DB.Teeth;
        const sub = { ...db, mis: m.ranged, count: [1, 0], el: m.rangedEl || 'mag', speed: 480, range: 300 };
        const a = Math.atan2(target.y - (m.y - 20), target.x - m.x);
        this.d2Missiles.push(new SkillMissile(this, 'Teeth', m.L || 1, sub, m.x, m.y - 20, a, m.damage, 300));
    }

    /**
     * Arma de cada habilidad activa equipada (la primera es el ataque básico
     * de la clase, si tiene). El nivel del arma = puntos en la habilidad.
     */
    syncSkillWeapons() {
        const p = this.player;
        const rpg = this.rpg;
        if (!p || !rpg) return;
        if (p.transformed !== (transformOf(rpg) || null)) this.applyTransform();
        // ataque básico según el camino (Jabalinas lanza jabalinas, no flechas)
        // 0.79: según el arma que lleva (lanza/jabalina → jabalinas; arco → flechas), no solo según el camino
        const wt = baseOf(rpg.equip.weapon)?.wtype;
        const wantBasic = rpg.classId === 'amazon' ? (rpg.path === 'javazon' || wt === 'javelin' || wt === 'spear' ? 'd2_javelin' : 'd2_arrow') : null;
        if (wantBasic) {
            const other = wantBasic === 'd2_javelin' ? 'd2_arrow' : 'd2_javelin';
            const i = p.weapons.findIndex((w) => w.def.id === other);
            if (i >= 0) {
                const wdef = Object.values(WEAPONS).find((w) => w.id === wantBasic);
                const nw = new Weapon(wdef);
                nw.level = p.weapons[i].level;
                p.weapons[i] = nw;
            }
        }
        // 1.0: Historia: dos manos como D2; el ataque normal con el arma solo si está en una de ellas
        const hands = this.world ? storyHands(rpg) : null;
        const basics = p.weapons.filter((w) => !w.def.skill);
        if (basics.length) this._basicWeapons = basics; // se guardan para volver a ponerlos en una mano
        const keep = hands && !hands.includes('attack') ? [] : basics.length ? basics : this._basicWeapons || [];
        // ataque básico: sube con el nivel del héroe
        for (const w of keep) if (w.def.type?.startsWith('d2')) w.level = Math.min(20, 1 + Math.floor((p.level - 1) / 2));
        const old = new Map(p.weapons.filter((w) => w.def.skill).map((w) => [w.def.skill, w]));
        const list = [...keep];
        // (0.76) también las activas de apoyo que ocupan casillas pasivas
        for (const key of hands ? hands.filter((k) => k && k !== 'attack') : [...rpg.active, ...castableSupport(rpg)]) {
            const db = SKILL_DB[key];
            if (!db) continue;
            let w = old.get(key);
            if (!w) {
                w = new Weapon({
                    id: 'sk:' + key,
                    name: key,
                    icon: '✦',
                    type: 'd2skill',
                    skill: key,
                    baseDamage: 0,
                    baseCooldown: db.cd || 1,
                    baseRange: db.range || 400,
                    projectileCount: 1,
                    cdDecay: 0.985,
                    starter: true
                });
                w.cooldown = 0.2;
            }
            w.level = effLevel(rpg, key) || 1; // + objetos (+habilidades)
            list.push(w);
        }
        p.weapons = list;
    }

    /** 1.0: Historia: elegir la habilidad de una mano (como el clic izquierdo/derecho de D2). */
    _chooseHand(i) {
        const rpg = this.rpg;
        if (!rpg || !this.world) return;
        const hands = storyHands(rpg);
        const cls = rpg.classId;
        const name = (k) => (k === 'attack' ? 'Ataque normal' : skillInfo(cls, k)?.name || k);
        const opts = ['attack', ...Object.keys(rpg.skills).filter((k) => isActiveSkill(k))];
        const choices = opts.map((k) => ({
            label: name(k),
            note: k === hands[i] ? 'En esta mano' : k === hands[1 - i] ? 'En la otra mano (se cambian)' : k === 'attack' ? 'Con el arma' : 'Nivel ' + (rpg.skills[k] || 0),
            fn: () => {
                const h = hands.slice();
                if (h[1 - i] === k) h[1 - i] = h[i]; // si ya estaba en la otra mano, se intercambian
                h[i] = k;
                rpg.hands = h;
                this.syncSkillWeapons();
                this.rpgUI?.refreshHud?.(true);
            }
        }));
        confirmD2({ title: i ? 'MANO DERECHA' : 'MANO IZQUIERDA', no: 'Cancelar', sfx: this.sfx, choices });
    }

    onSkillLearned(key, first) {
        if (first) {
            const info = this.rpg && this.tree && SKILL_DB[key];
            if (info) this.hud.showBanner('NUEVA HABILIDAD', '#ffd060', 1.4);
        }
        this.syncSkillWeapons();
    }

    /** Auto-aprender: mismo efecto llamativo que el auto-reparto. */
    toggleAutoSkills() {
        if (!this.rpg) return;
        const on = !this.rpg.auto.skills;
        this.rpg.setAuto('skills', on);
        this.syncSkillWeapons();
        const p = this.player;
        if (on) {
            this.hud.showBanner('AUTO-APRENDER ACTIVADO', '#ffd060');
            this.sfx.play('auto_on', 0.8, 0.2);
            this.createParticles(p.x, p.y - 30, '#ffcc33', 30);
            this.createParticles(p.x, p.y - 30, '#66b3ff', 20);
            this.spawnFx('fireexplode', p.x, p.y + 10, { scale: 1.1 });
            const n = this.rpg.lastAutoLearned?.length || 0;
            if (n) this.createFloatingText(`+${n} habilidades`, p.x, p.y - 90, '#ffd060');
        } else {
            this.hud.showBanner('AUTO-APRENDER DESACTIVADO', '#9a9080');
            this.sfx.play('auto_off', 0.7, 0.2);
            this.createParticles(p.x, p.y - 30, '#77706a', 26);
        }
        this.shake(0.12);
    }

    spawnFx(name, x, y, { scale = 1 } = {}) {
        this.fxList.push(new D2Fx(name, x, y, scale));
    }

    /** Estela del golpe físico (arco brillante breve). */
    slashFx(x, y, ang, range, full) {
        (this._slashes ||= []).push({ x, y, ang, range, full, t: 0 });
    }

    _renderSlashes(ctx) {
        if (!this._slashes) return;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const s of this._slashes) {
            const k = s.t / 0.18;
            ctx.strokeStyle = `rgba(255,230,170,${0.55 * (1 - k)})`;
            ctx.lineWidth = 6 * (1 - k) + 1;
            ctx.beginPath();
            if (s.full) ctx.arc(s.x, s.y + 30, s.range * (0.6 + 0.4 * k), 0, Math.PI * 2);
            else ctx.arc(s.x, s.y + 30, s.range * (0.6 + 0.4 * k), s.ang - 0.9, s.ang + 0.9);
            ctx.stroke();
        }
        ctx.restore();
    }

    /**
     * Golpe Devastador (pasiva común): parte de cada impacto salpica a los
     * enemigos cercanos, físico o mágico. Crece con el nivel del héroe.
     */
    _devastate(target, dmg) {
        if (!this.player || dmg <= 0) return;
        const { pct, radius } = devastateStats(this.player.level);
        const splash = dmg * pct;
        if (splash < 0.5) return;
        let n = 0;
        for (const o of this.spatial.queryRect(target.x, target.y, radius)) {
            if (o === target || o.hp <= 0) continue;
            if (Math.hypot(o.x - target.x, o.y - target.y) > radius) continue;
            o.takeDamage(splash, { noSplash: true });
            if (++n >= 8) break;
        }
        if (n > 0) {
            const now = this.gameTime;
            if (now - (this._lastDevFx || 0) > 0.12) {
                this._lastDevFx = now;
                this.spawnFx('spark', target.x, target.y - 18, { scale: 2.2 });
                this.sfx.play('devastate', 0.18, 0.25);
            }
        }
    }

    _renderActors(ctx) {
        const list = this._actorBuf || (this._actorBuf = []);
        list.length = 0;
        resetTintBudget(GFX.get().sprites === 'hd' ? 5 : 8);
        // solo lo que se ve (con margen para sprites altos)
        const cam = this.camera;
        const vx0 = cam.worldX - cam.x - 140;
        const vy0 = cam.worldY - cam.y - 80;
        const vx1 = vx0 + CONFIG.VIEW_W + 280;
        const vy1 = vy0 + CONFIG.VIEW_H + 260;
        const vis = (a) => a.x > vx0 && a.x < vx1 && a.y > vy0 && a.y < vy1;
        for (const e of this.enemies) if (vis(e)) list.push(e);
        for (const m of this.minions) if (vis(m)) list.push(m);
        if (this.player) list.push(this.player);
        if (this.act1) for (const t of this.act1.actors()) list.push(t);
        if (this.story) for (const t of this.story.actors()) list.push(t);
        if (this.world) for (const t of this.world.actors()) list.push(t);
        list.sort((a, b) => a.y - b.y);
        // 0.83: sombras y barras de vida en una pasada cada una (antes se alternaban con cada sprite:
        // cientos de cambios de textura y de estado por fotograma con hordas grandes)
        Enemy.batched = true;
        if (GFX.get().shadows) for (const a of list) if (a instanceof Enemy && a.anim?.sprite) drawShadow(ctx, a.x, a.y + 2, a.size * 1.1);
        for (const a of list) {
            if (a.piece) this.story.renderPiece(ctx, a);
            else if (a.mark) this.world.renderMark(ctx, a);
            else if (a.p && a.d !== undefined) this.act1.renderTree(ctx, a);
            else if (a === this.player || a.kind) a.render(ctx);
            else if (!a.renderSprite?.(ctx)) this._renderEnemyFallback(ctx, a);
        }
        Enemy.batched = false;
        this._renderHpBars(ctx, list);
        for (const m of this.d2Missiles) m.render(ctx);
        for (const f of this.fxList) f.render(ctx);
        for (const b of this.d2Bolts) b.render(ctx);
        if (this._rings) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const r of this._rings) {
                const k = r.t / 0.35;
                ctx.strokeStyle = r.color;
                ctx.globalAlpha = 0.5 * (1 - k);
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.ellipse(r.x, r.y, r.r * (0.85 + 0.15 * k), r.r * 0.5 * (0.85 + 0.15 * k), 0, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }
        this._renderSlashes(ctx);
        this.act1?.renderNames(ctx);
        this.story?.renderNames(ctx);
        this.world?.renderLabels(ctx);
        if (this.rpg?.maCharges) drawCharges(ctx, this); // 0.8.2: cargas de la Asesina
    }

    /** Barras de vida de los monstruos dibujados con sprite: primero todos los fondos, luego los rellenos. */
    _renderHpBars(ctx, list) {
        const bars = this._barBuf || (this._barBuf = []);
        bars.length = 0;
        for (const e of list) {
            if (!(e instanceof Enemy) || !e.anim?.sprite) continue;
            const pct = Math.max(0, e.hp / e.maxHp);
            if (!e.boss && pct >= 1) continue;
            bars.push(e);
        }
        if (!bars.length) return;
        const geo = (e) => {
            const w = e.boss ? 90 : 30;
            return [e.x - w / 2, e.y - e.size * 2.6 * (e.d2?.scale ?? 1) - 14, w, e.boss ? 5 : 3];
        };
        ctx.fillStyle = '#111';
        for (const e of bars) {
            const [x, y, w, h] = geo(e);
            ctx.fillRect(x, y, w, h);
        }
        for (const col of ['#b01010', '#c8a040', '#b03020']) {
            ctx.fillStyle = col;
            for (const e of bars) {
                const pct = Math.max(0, e.hp / e.maxHp);
                const c = e.boss ? '#b01010' : pct > 0.5 ? '#c8a040' : '#b03020';
                if (c !== col) continue;
                const [x, y, w, h] = geo(e);
                ctx.fillRect(x, y, w * pct, h);
            }
        }
    }

    _renderEnemyFallback(ctx, e) {
        if (e.boss || e.flashTimer > 0 || e.shielded) {
            e.render(ctx);
            return;
        }
        const sprite = getEnemySprite(e.type, e.size);
        if (sprite) ctx.drawImage(sprite, e.x - sprite.width / 2, e.y - sprite.height / 2);
        else e.render(ctx);
    }

    /**
     * Suelo procedural (tierra/hierba oscura estilo Acto I) mientras llegan las
     * baldosas reales del juego (roadmap 0.3).
     */
    _drawGround() {
        const bg = getBackgroundFor(this.stageId);
        if (!bg.ground || typeof document === 'undefined') return;
        const key = bg.ground.join(',');
        if (this._groundKey !== key) {
            this._groundKey = key;
            const S = 512;
            const c = document.createElement('canvas');
            c.width = c.height = S;
            const g = c.getContext('2d');
            g.fillStyle = bg.ground[0];
            g.fillRect(0, 0, S, S);
            let seed = 1337;
            const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
            // manchas grandes y suaves (se repiten sin costura)
            g.filter = 'blur(22px)';
            for (let i = 0; i < 90; i++) {
                const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 80;
                g.fillStyle = bg.ground[1 + Math.floor(rnd() * (bg.ground.length - 1))];
                g.globalAlpha = 0.18 + rnd() * 0.25;
                for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
                    g.beginPath();
                    g.ellipse(x + ox, y + oy, r, r * 0.55, 0, 0, Math.PI * 2);
                    g.fill();
                }
            }
            // grano fino
            g.filter = 'none';
            g.globalAlpha = 1;
            const img = g.getImageData(0, 0, S, S);
            for (let i = 0; i < img.data.length; i += 4) {
                const n = (rnd() - 0.5) * 18;
                img.data[i] += n;
                img.data[i + 1] += n;
                img.data[i + 2] += n;
            }
            g.putImageData(img, 0, 0);
            // piedras y matas
            for (let i = 0; i < 160; i++) {
                const x = rnd() * S, y = rnd() * S;
                g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.35)' : bg.ground[3];
                g.beginPath();
                g.ellipse(x, y, 1 + rnd() * 3, 0.6 + rnd() * 1.5, 0, 0, Math.PI * 2);
                g.fill();
            }
            this._groundPattern = this.ctx.createPattern(c, 'repeat');
        }
        const ctx = this.ctx;
        ctx.fillStyle = this._groundPattern;
        ctx.fillRect(this.camera.worldX - 4, this.camera.worldY - 4, CONFIG.VIEW_W + 8, CONFIG.VIEW_H + 8);
    }

    _renderEnemies(ctx) {
        for (const e of this.enemies) {
            if (e.boss || e.flashTimer > 0 || e.shielded) {
                e.render(ctx);
                continue;
            }
            const sprite = getEnemySprite(e.type, e.size);
            if (sprite) {
                ctx.drawImage(sprite, e.x - sprite.width / 2, e.y - sprite.height / 2);
                // Cheap HP bar (cached sprite can't reflect current HP).
                const pct = Math.max(0, e.hp / e.maxHp);
                if (pct < 1) {
                    const w = 30;
                    ctx.fillStyle = '#222';
                    ctx.fillRect(e.x - w / 2, e.y - e.size - 10, w, 3);
                    ctx.fillStyle = pct > 0.5 ? '#44ff44' : pct > 0.25 ? '#ffaa33' : '#ff4444';
                    ctx.fillRect(e.x - w / 2, e.y - e.size - 10, w * pct, 3);
                }
            } else {
                e.render(ctx);
            }
        }
    }

    /**
     * Draws a faint grid in arena/world space. Because we're inside the
     * world-space transform (-camera + shake) we can just iterate from
     * the first grid line >= camera.worldX to the last one <= worldX+vw,
     * which auto-clips to the visible region without any per-frame guess.
     */
    _drawGrid() {
        const ctx = this.ctx;
        const ga = getBackgroundFor(this.stageId).gridAlpha ?? 0.04;
        if (!ga) return;
        const alpha = ga.toFixed(3);
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = 1;
        const size = CONFIG.GRID_SIZE;
        const cx = this.camera.worldX;
        const cy = this.camera.worldY;
        const vw = CONFIG.VIEW_W;
        const vh = CONFIG.VIEW_H;
        const startX = Math.floor(cx / size) * size;
        const startY = Math.floor(cy / size) * size;
        for (let x = startX; x <= cx + vw; x += size) {
            ctx.beginPath();
            ctx.moveTo(x, cy);
            ctx.lineTo(x, cy + vh);
            ctx.stroke();
        }
        for (let y = startY; y <= cy + vh; y += size) {
            ctx.beginPath();
            ctx.moveTo(cx, y);
            ctx.lineTo(cx + vw, y);
            ctx.stroke();
        }
    }

    openAchievements() {
        this.ui.showAchievements(this.save.achievements || {}, () => {
            /* closed */
        });
    }

    // --- Settings ---------------------------------------------------------
    openSettings() {
        this.ui.showSettings(
            this.save.settings,
            (key, value) => {
                this.save.settings[key] = value;
                saveSave(this.save);
                if (key === 'masterVolume' || key === 'sfxVolume' || key === 'musicVolume')
                    this.audio.applyVolumes();
                if (key === 'musicEnabled') this.audio.toggleMusic(value);
                // iter-14: re-apply CSS custom properties when the touch
                // button scale changes so the player sees the buttons
                // resize live without reloading the page.
                if (key === 'touchButtonScale') this._applyTouchScale();
            },
            () => {
                /* closed */
            },
            () => {
                resetSave();
                this.save = loadSave();
                this.achievements = new AchievementTracker(this.save);
                this.run = this.achievements.run;
                this.audio.applyVolumes();
                this.ui.hideSettings();
            },
            {
                // iter-19: only render the vibration row when the host
                // actually has the API; the UI hides it otherwise so it
                // isn't a dead control.
                vibrationSupported: this.haptics?.isSupported() ?? false,
                onRemap: () => this.openRemap()
            }
        );
    }

    // --- Keymap remap -----------------------------------------------------
    /**
     * iter-19: open the Customize Controls dialog. Saves the new keymap to
     * localStorage and re-arms the input manager so the rebind takes effect
     * on the next keystroke.
     */
    openRemap() {
        this.ui.showRemap(
            this.keymap,
            (next) => {
                this.keymap = next;
                this.input.setKeymap(next);
                saveKeymap(next);
            },
            () => {
                /* closed; settings panel stays open behind */
            }
        );
    }
}

// Level-up batching. Called from gainExp via Player; we patch Player here to notify.
const origGainExp = Player.prototype.gainExp;
Player.prototype.gainExp = function (amount) {
    const ups = origGainExp.call(this, amount);
    if (ups.length && window.__vsGame) {
        window.__vsGame._pendingLevelUps = (window.__vsGame._pendingLevelUps || 0) + ups.length;
    }
    return ups;
};

// Bootstrap
export function boot() {
    const g = new Game();
    window.__vsGame = g;
    // Dev-only debug hooks. Gated on hostname so they never fire on the
    // GitHub Pages build; the smoke harness loads from localhost so it
    // does. Used by scripts/runtime-smoke.js to fast-forward to bosses,
    // force a level-up, and trigger game-over without having to actually
    // play 5 minutes per scene.
    const isDev =
        typeof location !== 'undefined' &&
        (location.hostname === 'localhost' ||
            location.hostname === '127.0.0.1' ||
            location.hostname === '');
    if (isDev) {
        window.__SURV_DEBUG__ = {
            /** Fast-forward simulated game time. Triggers everything that's
             * gated on `gameTime`: wave director, boss spawns, difficulty
             * scaling. Spawn accumulator follows along so a chunk of enemies
             * appears proportionate to the elapsed window. */
            advance(seconds = 30) {
                if (!g.player || g.state !== 'playing') return false;
                g.gameTime += seconds;
                // Keep the spawn director from emptying its bag in one frame.
                g._spawnAccumulator = 0;
                return true;
            },
            /** Push enough XP that the next update() flushes one level-up. */
            grantLevel(n = 1) {
                if (!g.player) return false;
                for (let i = 0; i < n; i++) g.player.gainExp(g.player.expToNext + 1);
                return true;
            },
            /** Knock the player to 1 HP so the next enemy hit ends the run. */
            killPlayer() {
                if (!g.player) return false;
                g.player.hp = 0;
                g.player.dead = true;
                return true;
            },
            /** Spawn the named boss right now (skipping its scheduled time). */
            spawnBoss(id) {
                const def = Object.values(BOSSES).find((b) => b.id === id);
                if (!def) return false;
                g._spawnBoss(def, 1, 1);
                g._bossesSpawned.add(def.id);
                return true;
            }
        };
    }
    return g;
}

// Re-export for any external script that needs the catalogue.
export { ACHIEVEMENTS, WAVES };
