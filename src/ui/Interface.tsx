import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  HATS,
  OUTFITS,
  SKINS,
  SWATCHES,
  TRAILS,
  brotherName,
  otherBrother,
  type Brother,
  type HatId,
  type TrailId,
} from '../game/catalog';
import { setMuted, sfx, unlockAudio } from '../game/audio';
import { attachInput, clearHold, input } from '../game/input';
import {
  equipHat,
  equipTrail,
  getOverlay,
  installDebug,
  pushToast,
  queueUpgrade,
  replay,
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
  { mode: 'hub' as const, name: 'Hub', hint: 'Plaza', color: '#FF2D8A' },
];

export function Interface() {
  const mode = useMode();
  const overlay = useOverlay();
  const save = useSave();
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
      if (target?.closest('.sheet, .start-card')) return;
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
      <div className="look-layer" data-testid="lookpad" onPointerDown={onLookDown} onPointerMove={onLookMove} onPointerUp={onLookUp} onContextMenu={(e) => e.preventDefault()} />
      <div className={`vignette ${runtime.isNight ? 'on' : ''}`} />
      <div className={`flash-ring ${runtime.flash}`} />
      <div data-testid="mode" data-mode={mode} data-overlay={overlay} className="mode-probe" />

      {mode === 'start' && overlay === 'none' && (
        <div className="start">
          <section className="start-card sheet">
            <p className="kicker">Kane <i>&</i> Kash's</p>
            <h1>Blocky World</h1>
            <p className="tag">Survival & arcade · Kid-safe · No ads</p>
            <div className="bro-pick">
              <button className={save.active === 'kane' ? 'pick on' : 'pick'} onClick={() => tap(() => setActive('kane'))} data-testid="pick-kane">
                <CssBuddy who="kane" look={save.looks.kane} />
                <b>Kane</b>
                <small>Big brother</small>
              </button>
              <button className={save.active === 'kash' ? 'pick on' : 'pick'} onClick={() => tap(() => setActive('kash'))} data-testid="pick-kash">
                <CssBuddy who="kash" look={save.looks.kash} />
                <b>Kash</b>
                <small>Little brother</small>
              </button>
            </div>
            <button className="btn xl blue" onClick={() => tap(() => setMode('hub'))} data-testid="play-hub">
              <IconPlay /> Play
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
            </div>
            <p className="hint-keys">WASD move · Space jump · E bonk · Drag to look</p>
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

      {mode !== 'start' && <TouchControls label={actionLabel(mode)} />}

      {overlay === 'quick' && (
        <div className="modal-back">
          <section className="sheet quick sheet">
            <header>
              <h2>Quick Play</h2>
              <button className="icon-btn" onClick={() => tap(() => setOverlay('none'))} aria-label="Close">✕</button>
            </header>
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
  return 'Dash';
}

function TouchControls({ label }: { label: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(false);

  const setFromEvent = (e: PointerEvent<HTMLDivElement>) => {
    const el = base.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const max = r.width * 0.34;
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(max, len);
    dx = (dx / len) * clamped;
    dy = (dy / len) * clamped;
    setKnob({ x: dx, y: dy });
    input.joyX = dx / max;
    input.joyY = dy / max;
    input.joyActive = true;
  };

  return (
    <div className="touch-controls">
      <div
        className="joystick"
        ref={base}
        data-testid="joystick"
        onPointerDown={(e) => {
          e.stopPropagation();
          active.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          setFromEvent(e);
          unlockAudio();
        }}
        onPointerMove={(e) => {
          if (active.current) setFromEvent(e);
        }}
        onPointerUp={(e) => {
          active.current = false;
          input.joyActive = false;
          input.joyX = 0;
          input.joyY = 0;
          setKnob({ x: 0, y: 0 });
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        }}
      >
        <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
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
      const price = HATS.find((h) => h.id === id)?.price ?? 0;
      pushToast(`Need ${price} coins`);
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
          <button className="btn blue" onClick={() => { unlockAudio(); sfx.click(); setActive(who); pushToast(`Playing ${brotherName(who)}`); }}>Play {brotherName(who)}</button>
        </div>
        <Swatches label="Skin" value={look.skin} colors={SKINS} onPick={(hex) => setLook(who, { skin: hex })} />
        <Swatches label="Shirt" value={look.shirt} colors={SWATCHES} onPick={(hex) => setLook(who, { shirt: hex })} />
        <Swatches label="Pants" value={look.pants} colors={SWATCHES} onPick={(hex) => setLook(who, { pants: hex })} />
        <Swatches label="Accent" value={look.accent} colors={SWATCHES} onPick={(hex) => setLook(who, { accent: hex })} />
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
                <small>{h.price === 0 ? 'Free' : owned ? 'Yours' : `${h.price} coins`}</small>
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
                <small>{h.price === 0 ? 'Free' : owned ? 'Yours' : `${h.price} coins`}</small>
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

const lookState = { id: -1, x: 0, y: 0, moved: false, t: 0 };

function onLookDown(e: PointerEvent<HTMLDivElement>) {
  if (getOverlay() !== 'none') return;
  lookState.id = e.pointerId;
  lookState.x = e.clientX;
  lookState.y = e.clientY;
  lookState.moved = false;
  lookState.t = performance.now();
  e.currentTarget.setPointerCapture(e.pointerId);
}

function onLookMove(e: PointerEvent<HTMLDivElement>) {
  if (e.pointerId !== lookState.id) return;
  const dx = e.clientX - lookState.x;
  const dy = e.clientY - lookState.y;
  if (!lookState.moved && dx * dx + dy * dy > 36) lookState.moved = true;
  if (lookState.moved) {
    input.lookDX += dx * 0.005;
    void dy;
    input.userLookingUntil = performance.now() + 1700;
    lookState.x = e.clientX;
    lookState.y = e.clientY;
  }
}

function onLookUp(e: PointerEvent<HTMLDivElement>) {
  if (e.pointerId !== lookState.id) return;
  const dt = performance.now() - lookState.t;
  if (!lookState.moved && dt < 280 && e.pointerType !== 'touch' && getOverlay() === 'none') input.actionPulse = true;
  lookState.id = -1;
}
