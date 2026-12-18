import type { Brother, Look } from '../game/catalog';
import { DEFAULT_LOOKS } from '../game/catalog';

export function CssBuddy({ who, look, small = false }: { who: Brother; look?: Look; small?: boolean }) {
  const style = look ?? DEFAULT_LOOKS[who];
  return (
    <span className={`css-buddy ${who} ${small ? 'small' : ''}`} style={{ ['--shirt' as string]: style.shirt, ['--pants' as string]: style.pants, ['--skin' as string]: style.skin, ['--accent' as string]: style.accent }} aria-hidden="true">
      <i className={`mini-hat hat-${style.hat}`} />
      <i className="mini-head" />
      <i className="mini-body" />
      <i className="mini-legs" />
    </span>
  );
}
