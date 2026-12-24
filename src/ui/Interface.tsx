import { useEffect, useRef, useState } from 'react';
import {
  HATS,
  PETS,
  OUTFITS,
  SKINS,
  SWATCHES,
  TRAILS,
  brotherName,
  otherBrother,
  type Brother,
  type HatId,
  type PetId,
  type TrailId,
} from '../game/catalog';
import { setMuted, sfx, unlockAudio } from '../game/audio';
import { attachInput, clearHold, input } from '../game/input';
import { onTouchDown, onTouchMove, onTouchUp, stick } from '../game/touch';
import { DIFFICULTIES } from '../game/difficulty';
import { CONTROL_SPEEDS } from '../game/sensitivity';
import { PianoTiles } from './PianoTiles';
import { TowerDefense } from './TowerDefense';
import { ColorsAnd123 } from './ColorsAnd123';
import { AnimalsGame } from './AnimalsGame';
import { BlockyDiner } from './BlockyDiner';
import { BuildToSurvive } from './BuildToSurvive';
import { LearningCorner } from './LearningCorner';
import { SumStorm } from './SumStorm';
import {
  equipHat,
  equipTrail,
  equipPet,
  installDebug,
  pushToast,
  queueUpgrade,
  replay,
  setDifficulty,
  setControlSpeed,
  setActive,
  setLockerWho,
  setLook,
  setMode,
  setOverlay,
  switchBrother,
  toggleMute,
  useLockerWho,
  useMode,
  useOverlay,
  useResults,
  useRun,
  useRuntime,
  useSave,
  useToast,
} from '../game/store';
import { CssBuddy } from './CssBuddy';
import { IconBerry, IconBonk, IconCoin, IconHeart, IconHome, IconJump, IconMute, IconPause, IconPlay, IconStone, IconWood } from './icons';

const GAMES = [
  { mode: 'survival' as const, name: 'Camp', hint: 'Survival', color: '#1FBE7A' },
  { mode: 'lava' as const, name: 'Lava', hint: '45 seconds', color: '#FF4D1A' },
  { mode: 'obby' as const, name: 'Jump', hint: 'Obby', color: '#2F6BFF' },
  { mode: 'meteor' as const, name: 'Dodge', hint: 'Meteors', color: '#B06BFF' },
  { mode: 'piano' as const, name: 'Beat', hint: 'Piano Tiles', color: '#FFC93C' },
  { mode: 'defense' as const, name: 'Defend', hint: 'Tower Defense', color: '#3DDC97' },
  { mode: 'laser' as const, name: 'Laser', hint: 'Laser Jump', color: '#3DDC97' },
  { mode: 'color' as const, name: 'Color', hint: 'Color Dash', color: '#FF7A32' },
  { mode: 'toddler' as const, name: '123', hint: 'Colors & 123', color: '#FF6BC1' },
  { mode: 'animals' as const, name: 'Animals', hint: 'Toddler', color: '#2FA84F' },
  { mode: 'diner' as const, name: 'Diner', hint: 'Restaurant', color: '#FF6A2B' },
  { mode: 'build' as const, name: 'Build', hint: 'Survive', color: '#19C6D8' },
  { mode: 'math' as const, name: 'Math', hint: 'Sum Storm', color: '#2F6BFF' },
  { mode: 'hub' as const, name: 'Hub', hint: 'Plaza', color: '#FF2D8A' },
];

export function Interface() {
  const mode = useMode();
  const overlay = useOverlay();
  const save = useSave();
  const run = useRun();
  const runtime = useRuntime();
  const toast = useToast();
  const [toastOn, setToastOn] = useState(toast.text);

  useEffect(() => {
    installDebug();
    setMuted(save.muted);
    const off = attachInput();
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    const applyTouch = () => {
      const touch = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;
      document.documentElement.classList.toggle('touch-ui', touch);
    };
    applyTouch();
    window.addEventListener('resize', applyTouch);
    const move = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.sheet, .start-card, .storm-scroll')) return;
      e.preventDefault();
    };
    document.addEventListener('touchmove', move, { passive: false });
    return () => {
      off();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('resize', applyTouch);
      document.removeEventListener('touchmove', move);
    };
    // mount only — mute is synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setMuted(save.muted);
  }, [save.muted]);

  useEffect(() => {
    if (!toast.id) return;
    setToastOn(toast.text);
    const id = window.setTimeout(() => setToastOn(''), 1600);
    return () => window.clearTimeout(id);
  }, [toast.id, toast.text]);

  useEffect(() => {
    if (overlay !== 'none') clearHold();
  }, [overlay]);

  const tap = (fn: () => void) => {
    unlockAudio();
    sfx.click();
    fn();
  };

  return (
    <>
      <div
        className="look-layer"
        data-testid="lookpad"
        onPointerDown={(e) => { if (mode !== 'piano' && mode !== 'defense' && mode !== 'toddler' && mode !== 'animals' && mode !== 'diner' && mode !== 'build' && mode !== 'learn' && mode !== 'trips' && mode !== 'pups' && mode !== 'math') onTouchDown(e.nativeEvent); }}
        onPointerMove={(e) => onTouchMove(e.nativeEvent)}
        onPointerUp={(e) => onTouchUp(e.nativeEvent)}
        onPointerCancel={(e) => onTouchUp(e.nativeEvent)}
        onContextMenu={(e) => e.preventDefault()}
      />
      {mode !== 'start' && mode !== 'piano' && mode !== 'defense' && mode !== 'toddler' && mode !== 'animals' && mode !== 'diner' && mode !== 'build' && mode !== 'learn' && mode !== 'trips' && mode !== 'pups' && mode !== 'math' && <DynamicStick />}
      <div className={`vignette ${runtime.isNight ? 'on' : ''}`} />
      <div className={`flash-ring ${runtime.flash}`} />
      <div data-testid="mode" data-mode={mode} data-overlay={overlay} className="mode-probe" />

      {mode === 'start' && overlay === 'none' && (
        <div className="start">
          <section className="start-card sheet">
            <p className="kicker">Kane <i>&</i> Kash's</p>
            <h1>Blocky World</h1>
            <p className="tag">Survival & arcade · Kid-safe · No ads</p>
            <div className="toddler-top toddler-top-row">
              <button className="btn xl toddler-btn" onClick={() => tap(() => setMode('toddler'))} data-testid="play-toddler-top">
                <span className="toddler-btn-icons" aria-hidden="true">🌈 🎨 ⭐</span>
                <span>Colors &amp; 123</span>
              </button>
              <button className="btn xl animals-btn" onClick={() => tap(() => setMode('animals'))} data-testid="play-animals-top">
                <span className="toddler-btn-icons" aria-hidden="true">🐾</span>
                <span>Animals!</span>
              </button>
            </div>
            <button className="btn xl learn-btn" onClick={() => tap(() => setMode('learn'))} data-testid="play-learn">
              <span className="toddler-btn-icons" aria-hidden="true">🧸 🔤 🔺</span>
              <span>Kash's Learning Corner</span>
            </button>
            <button className="btn xl storm-btn" onClick={() => tap(() => setMode('math'))} data-testid="play-math">
              <span className="toddler-btn-icons" aria-hidden="true">⚡ ➕ ➖</span>
              <span>Kane's Sum Storm</span>
            </button>
            <div className="bro-pick">
              <button className={save.active === 'kane' ? 'pick on' : 'pick'} onClick={() => tap(() => setActive('kane'))} data-testid="pick-kane">
                <CssBuddy who="kane" look={save.looks.kane} />
                {save.looks.kane.pet !== 'none' && <span className="pet-badge small" aria-hidden="true">{PETS.find((p) => p.id === save.looks.kane.pet)?.emoji}</span>}
                <b>Kane</b>
                <small>Big brother</small>
              </button>
              <button className={save.active === 'kash' ? 'pick on' : 'pick'} onClick={() => tap(() => setActive('kash'))} data-testid="pick-kash">
                <CssBuddy who="kash" look={save.looks.kash} />
                {save.looks.kash.pet !== 'none' && <span className="pet-badge small" aria-hidden="true">{PETS.find((p) => p.id === save.looks.kash.pet)?.emoji}</span>}
                <b>Kash</b>
                <small>Little brother</small>
              </button>
            </div>
            <button className="btn xl blue" onClick={() => tap(() => setMode('hub'))} data-testid="play-hub">
              <IconPlay /> Play
            </button>
            <button className="btn xl toddler-btn" onClick={() => tap(() => setMode('toddler'))} data-testid="play-toddler">
              <span className="toddler-btn-icons" aria-hidden="true">🌈 🎨 ⭐</span>
              <span>Colors &amp; 123</span>
              <small>For little ones</small>
            </button>
            <button className="btn xl animals-btn" onClick={() => tap(() => setMode('animals'))} data-testid="play-animals">
              <span className="toddler-btn-icons" aria-hidden="true">🐾 🦁 🐸</span>
              <span>Animals!</span>
              <small>For little ones</small>
            </button>
            <button className="btn xl pink" onClick={() => tap(() => setOverlay('quick'))} data-testid="open-quick">
              Quick Play
            </button>
            <button className="btn xl ink" onClick={() => tap(() => setOverlay('locker'))} data-testid="open-locker">
              Locker
            </button>
            <div className="bests">
              <span><IconCoin size={18} /> {save.coins}</span>
              <span>Nights {save.bestNights}</span>
              <span>Lava {save.bestLava}</span>
              <span>Dodge {save.bestMeteor}</span>
              <span>Laser {save.bestLaser}</span>
              <span>Color {save.bestColor}</span>
              <span>Beat {Math.max(save.bestPiano.bounce, save.bestPiano.neon, save.bestPiano.turbo)}</span>
              <span>Defend {save.bestDefense}</span>
              <span>⭐ 123: {save.toddlerStars}</span>
              <span>🐾 Animals: {save.animalStars}</span>
              <span>🍔 Diner Day {save.bestDiner}</span>
              <span>🔨 Build W{save.bestBuild}</span>
              <span>🧸 Learn: {save.learnStars}</span>
              <span>⚡ Sum Storm {save.mathBest}</span>
            </div>
            <p className="hint-keys">Left thumb move · Right side look · WASD + drag camera · Space jump · E bonk</p>
          </section>
        </div>
      )}

      {mode !== 'start' && (
        <div className="hud" data-testid="hud">
          <div className="top-row">
            <div className="chip">
              {runtime.showHearts && (
                <span className="hearts" aria-label={`${runtime.hearts} hearts`}>
                  {Array.from({ length: runtime.maxHearts }, (_, i) => (
                    <i key={i} className={i < runtime.hearts ? 'on' : ''}>
                      <IconHeart size={22} />
                    </i>
                  ))}
                </span>
              )}
              <span className="coins"><IconCoin size={20} /> {save.coins}</span>
            </div>
            <button className="btn pink games" onClick={() => tap(() => setOverlay('quick'))} data-testid="games">
              Games
            </button>
            <div className="icon-row">
              <button className="icon-btn" aria-label={save.muted ? 'Unmute' : 'Mute'} onClick={() => tap(toggleMute)}>
                <IconMute on={save.muted} />
              </button>
              <button className="icon-btn" aria-label="Pause" onClick={() => tap(() => setOverlay(overlay === 'pause' ? 'none' : 'pause'))}>
                <IconPause />
              </button>
              <button className="icon-btn" aria-label="Home" data-testid="home" onClick={() => tap(() => setMode(mode === 'hub' ? 'start' : 'hub'))}>
                <IconHome />
              </button>
            </div>
          </div>
          <div className="objective">
            <b>{runtime.objective || (mode === 'hub' ? 'Pick a glowing portal' : 'Play')}</b>
            {runtime.timerLabel && <span className="timer">{runtime.timerLabel}</span>}
            {runtime.showScore && <span>Score {runtime.score}</span>}
            {runtime.showCombo && <span>x{runtime.combo}</span>}
            {mode === 'survival' && (
              <span>{runtime.isNight ? `Night ${runtime.nights + 1}` : runtime.nights === 0 ? 'Morning' : `Day ${runtime.nights}`}</span>
            )}
          </div>
          {runtime.showResources && (
            <div className="resources">
              <span><IconWood size={20} /> {runtime.wood}</span>
              <span><IconStone size={20} /> {runtime.stone}</span>
              <span><IconBerry size={20} /> {runtime.berries}</span>
              <span className="fuel"><i style={{ width: `${Math.max(0, Math.min(100, runtime.fuel))}%` }} /><b>Fire</b></span>
              <span>Sword {runtime.sword}</span>
              <span>Fort {runtime.fort}</span>
            </div>
          )}
          {runtime.pills && <div className="pills">{runtime.pills}</div>}
          {mode === 'survival' && runtime.nearCamp && (
            <div className="camp-bar">
              <button className="btn blue" onClick={() => { unlockAudio(); queueUpgrade('sword'); }}>Sword + {runtime.swordCost || ''}</button>
              <button className="btn pink" onClick={() => { unlockAudio(); queueUpgrade('fort'); }}>Fort + {runtime.fortCost || ''}</button>
            </div>
          )}
          <button className="bro-float" onClick={() => tap(switchBrother)} data-testid="switch-brother">
            <CssBuddy who={otherBrother(save.active)} look={save.looks[otherBrother(save.active)]} small />
            <span>{brotherName(otherBrother(save.active))}</span>
          </button>
        </div>
      )}

      {mode !== 'start' && mode !== 'piano' && mode !== 'defense' && mode !== 'toddler' && mode !== 'animals' && mode !== 'diner' && mode !== 'build' && mode !== 'learn' && mode !== 'trips' && mode !== 'pups' && mode !== 'math' && <TouchControls label={actionLabel(mode)} />}
      {mode === 'piano' && <PianoTiles key="piano" />}
      {mode === 'defense' && <TowerDefense key="defense" />}
      {mode === 'toddler' && <ColorsAnd123 key="toddler" />}
      {mode === 'animals' && <AnimalsGame key="animals" />}
      {mode === 'diner' && <BlockyDiner key="diner" />}
      {mode === 'build' && <BuildToSurvive key="build" />}
      {mode === 'math' && <SumStorm key={`math-${run}`} />}
      {mode === 'learn' && <LearningCorner key="learn" />}
      {mode === 'trips' && <LearningCorner key="trips" start="trips" />}
      {mode === 'pups' && <LearningCorner key="pups" start="pups" />}

      {overlay === 'quick' && (
        <div className="modal-back">
          <section className="sheet quick sheet">
            <header>
              <h2>Games</h2>
              <button className="icon-btn" onClick={() => tap(() => setOverlay('none'))} aria-label="Close">✕</button>
            </header>
            <button className="btn xl learn-btn" onClick={() => tap(() => setMode('learn'))} data-testid="quick-learn">
              <span className="toddler-btn-icons" aria-hidden="true">🧸 🔤 🔺</span>
              <span>Kash's Learning Corner</span>
            </button>
            <button className="btn xl learn-btn" onClick={() => tap(() => setMode('trips'))} data-testid="quick-trips">
              <span className="toddler-btn-icons" aria-hidden="true">🚒 🚜 🏗️</span>
              <span>Kash's Field Trips</span>
            </button>
            <button className="btn xl learn-btn" onClick={() => tap(() => setMode('pups'))} data-testid="quick-pups">
              <span className="toddler-btn-icons" aria-hidden="true">🐶 🎈 🏪</span>
              <span>Puppy Pals Pretend Play</span>
            </button>
            <div className="difficulty" data-testid="difficulty">
              <span>Difficulty</span>
              <div className="diff-row">
                {DIFFICULTIES.map((d) => (
                  <button key={d.id} className={save.difficulty === d.id ? 'diff on' : 'diff'} data-testid={'diff-' + d.id} onClick={() => tap(() => setDifficulty(d.id))}>
                    <b>{d.name}</b>
                    <small>{d.reward}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="difficulty" data-testid="control-speed">
              <span>Control Speed</span>
              <div className="diff-row">
                {CONTROL_SPEEDS.map((c) => (
                  <button key={c.id} className={save.controlSpeed === c.id ? 'diff on' : 'diff'} data-testid={'speed-' + c.id} onClick={() => tap(() => setControlSpeed(c.id))}>
                    <b>{c.name}</b>
                    <small>{c.hint}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="quick-grid">
              {GAMES.map((g) => (
                <button key={g.mode} className="game-tile" style={{ ['--tile' as string]: g.color }} data-testid={`quick-${g.mode}`} onClick={() => tap(() => setMode(g.mode))}>
                  <b>{g.name}</b>
                  <small>{g.hint}</small>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {overlay === 'locker' && <Locker />}

      {overlay === 'pause' && (
        <div className="modal-back">
          <section className="sheet card">
            <h2>Paused</h2>
            <button className="btn xl blue" onClick={() => tap(() => setOverlay('none'))}>Resume</button>
            <button className="btn xl pink" onClick={() => tap(() => setOverlay('quick'))}>Games</button>
            <button className="btn xl ink" onClick={() => tap(() => setOverlay('locker'))}>Locker</button>
            <button className="btn xl" onClick={() => tap(() => setMode('hub'))}>Hub</button>
          </section>
        </div>
      )}

      {overlay === 'results' && <Results />}

      {toastOn && <div className="toast" key={toast.id}>{toastOn}</div>}
    </>
  );
}

function actionLabel(mode: string) {
  if (mode === 'survival') return 'Bonk';
  if (mode === 'obby') return 'Flip';
  if (mode === 'hub') return 'Go';
  if (mode === 'color') return 'Hop';
  return 'Dash';
}

function TouchControls({ label }: { label: string }) {
  return (
    <div className="touch-controls">
      <button
        className="touch-act"
        data-testid="action-btn"
        onPointerDown={(e) => {
          e.stopPropagation();
          input.actionHeld = true;
          input.actionPulse = true;
          unlockAudio();
        }}
        onPointerUp={() => {
          input.actionHeld = false;
        }}
        onPointerCancel={() => {
          input.actionHeld = false;
        }}
      >
        <IconBonk />
        {label}
      </button>
      <button
        className="touch-jump"
        data-testid="jump-btn"
        onPointerDown={(e) => {
          e.stopPropagation();
          input.jumpHeld = true;
          input.jumpPulse = true;
          unlockAudio();
        }}
        onPointerUp={() => {
          input.jumpHeld = false;
        }}
        onPointerCancel={() => {
          input.jumpHeld = false;
        }}
      >
        <IconJump />
        Jump
      </button>
    </div>
  );
}

function DynamicStick() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const mode = useMode();
  const overlay = useOverlay();
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const b = base.current;
      const k = knob.current;
      if (!b || !k) return;
      const show = stick.active && overlay === 'none' && mode !== 'start';
      b.style.opacity = show ? '1' : '0';
      if (!show) return;
      b.style.transform = 'translate(' + stick.baseX + 'px, ' + stick.baseY + 'px) translate(-50%, -50%)';
      k.style.transform = 'translate(' + stick.knobX + 'px, ' + stick.knobY + 'px) translate(-50%, -50%)';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, overlay]);
  return (
    <div ref={base} className="dyn-stick" data-testid="dyn-stick">
      <div ref={knob} className="dyn-knob" />
    </div>
  );
}

function Locker() {
  const save = useSave();
  const who = useLockerWho();
  const look = save.looks[who];
  const pick = (next: Brother) => {
    unlockAudio();
    sfx.click();
    setLockerWho(next);
  };
  const buyHat = (id: HatId) => {
    unlockAudio();
    const result = equipHat(who, id);
    if (result === 'need') {
      sfx.nope();
      const hat = HATS.find((h) => h.id === id);
      pushToast(hat?.stars ? `Get ${hat.stars} stars in the Learning Corner` : `Need ${hat?.price ?? 0} coins`);
    } else if (result === 'bought') {
      sfx.fanfare();
      pushToast('New hat!');
    } else sfx.click();
  };
  const buyTrail = (id: TrailId) => {
    unlockAudio();
    const result = equipTrail(who, id);
    if (result === 'need') {
      sfx.nope();
      const price = TRAILS.find((h) => h.id === id)?.price ?? 0;
      pushToast(`Need ${price} coins`);
    } else if (result === 'bought') {
      sfx.fanfare();
      pushToast('New trail!');
    } else sfx.click();
  };
  const buyPet = (id: PetId) => {
    unlockAudio();
    const result = equipPet(who, id);
    if (result === 'need') {
      sfx.nope();
      const price = PETS.find((p) => p.id === id)?.price ?? 0;
      pushToast(`Need ${price} coins`);
    } else if (result === 'bought') {
      sfx.fanfare();
      pushToast('New pet!');
    } else sfx.click();
  };
  return (
    <div className="modal-back side">
      <section className="sheet locker">
        <header>
          <h2>Locker</h2>
          <span className="coins"><IconCoin size={18} /> {save.coins}</span>
          <button className="icon-btn" aria-label="Close" onClick={() => { unlockAudio(); sfx.click(); setOverlay('none'); }}>✕</button>
        </header>
        <div className="who-tabs">
          <button className={who === 'kane' ? 'on' : ''} onClick={() => pick('kane')}>Kane</button>
          <button className={who === 'kash' ? 'on' : ''} onClick={() => pick('kash')}>Kash</button>
        </div>
        <div className="preview-row">
          <CssBuddy who={who} look={look} />
          {look.pet !== 'none' && (
            <span className="pet-badge" data-testid="locker-pet-badge" title={PETS.find((p) => p.id === look.pet)?.name}>
              {PETS.find((p) => p.id === look.pet)?.emoji}
            </span>
          )}
          <button className="btn blue" onClick={() => { unlockAudio(); sfx.click(); setActive(who); pushToast(`Playing ${brotherName(who)}`); }}>Play {brotherName(who)}</button>
        </div>
        <Swatches label="Skin" value={look.skin} colors={SKINS} onPick={(hex) => setLook(who, { skin: hex })} />
        <Swatches label="Shirt" value={look.shirt} colors={SWATCHES} onPick={(hex) => setLook(who, { shirt: hex })} />
        <Swatches label="Pants" value={look.pants} colors={SWATCHES} onPick={(hex) => setLook(who, { pants: hex })} />
        <Swatches label="Accent" value={look.accent} colors={SWATCHES} onPick={(hex) => setLook(who, { accent: hex })} />
        <p className="row-label">Pets 🐾</p>
        <div className="choice-grid pet-grid" data-testid="pet-grid">
          {PETS.map((p) => {
            const owned = p.price === 0 || save.pets.includes(p.id);
            return (
              <button key={p.id} className={look.pet === p.id ? 'choice pet-choice on' : 'choice pet-choice'} data-testid={`pet-${p.id}`} data-owned={owned ? 'yes' : 'no'} onClick={() => buyPet(p.id)}>
                <span className="pet-emoji" aria-hidden="true">{p.emoji}</span>
                {p.name}
                <small>{look.pet === p.id ? 'Following!' : p.price === 0 ? 'Free' : owned ? 'Yours' : `${p.price} coins`}</small>
              </button>
            );
          })}
        </div>
        <p className="row-label">Outfit</p>
        <div className="choice-grid">
          {OUTFITS.map((o) => (
            <button key={o.id} className={look.outfit === o.id ? 'choice on' : 'choice'} onClick={() => { unlockAudio(); sfx.click(); setLook(who, { outfit: o.id }); }}>{o.name}</button>
          ))}
        </div>
        <p className="row-label">Hats</p>
        <div className="choice-grid">
          {HATS.map((h) => {
            const owned = h.price === 0 || save.hats.includes(h.id);
            return (
              <button key={h.id} className={look.hat === h.id ? 'choice on' : 'choice'} onClick={() => buyHat(h.id)}>
                {h.name}
                <small>{h.price === 0 ? 'Free' : owned ? 'Yours' : h.math ? `⚡ ${h.math}` : h.stars ? `⭐ ${h.stars} learning stars` : `${h.price} coins`}</small>
              </button>
            );
          })}
        </div>
        <p className="row-label">Trails</p>
        <div className="choice-grid">
          {TRAILS.map((h) => {
            const owned = h.price === 0 || save.trails.includes(h.id);
            return (
              <button key={h.id} className={look.trail === h.id ? 'choice on' : 'choice'} onClick={() => buyTrail(h.id)}>
                {h.name}
                <small>{h.price === 0 ? 'Free' : owned ? 'Yours' : h.math ? `⚡ ${h.math}` : `${h.price} coins`}</small>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Swatches({ label, value, colors, onPick }: { label: string; value: string; colors: { name: string; hex: string }[]; onPick: (hex: string) => void }) {
  return (
    <div className="swatches">
      <p>{label}</p>
      <div>
        {colors.map((c) => (
          <button key={c.hex + label} className={value.toLowerCase() === c.hex.toLowerCase() ? 'swatch on' : 'swatch'} style={{ background: c.hex }} aria-label={c.name} onClick={() => { unlockAudio(); sfx.click(); onPick(c.hex); }} />
        ))}
      </div>
    </div>
  );
}

function Results() {
  const results = useResults();
  if (!results) return null;
  return (
    <div className="modal-back">
      <section className="sheet card" data-testid="results">
        <h2>{results.title}</h2>
        <p className="big-score">{results.score}</p>
        <p>Best {results.best}</p>
        <p>{results.detail}</p>
        <button className="btn xl blue" onClick={() => { unlockAudio(); sfx.click(); replay(); }} data-testid="replay">Again</button>
        <button className="btn xl pink" onClick={() => { unlockAudio(); sfx.click(); setOverlay('quick'); }}>Games</button>
        <button className="btn xl" onClick={() => { unlockAudio(); sfx.click(); setMode('hub'); }}>Hub</button>
      </section>
    </div>
  );
}

