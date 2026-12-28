import sealS from '../../assets/svg/seal-s.svg';
import sealA from '../../assets/svg/seal-a.svg';
import sealB from '../../assets/svg/seal-b.svg';
import sealC from '../../assets/svg/seal-c.svg';
import titleFrame from '../../assets/svg/title-ornament-frame.svg';
import ultScroll from '../../assets/svg/ultimate-scroll-frame.svg';
import lifeJade from '../../assets/svg/hud/hud-life-jade.svg';
import spiritLotus from '../../assets/svg/hud/hud-spirit-lotus.svg';
import bombOrb from '../../assets/svg/hud/hud-bomb-orb.svg';
import powerBead from '../../assets/svg/hud/hud-power-bead.svg';
import graze from '../../assets/svg/hud/hud-graze.svg';
import combo from '../../assets/svg/hud/hud-combo.svg';
import skillWukong from '../../assets/svg/hud/hud-skill-wukong.svg';
import skillBajie from '../../assets/svg/hud/hud-skill-bajie.svg';
import skillShaseng from '../../assets/svg/hud/hud-skill-shaseng.svg';
import skillBailongma from '../../assets/svg/hud/hud-skill-bailongma.svg';

const clean = svg => String(svg).replace(/^<\?xml[^>]*>\s*/, '');

export const SVG = {
  S: clean(sealS),
  A: clean(sealA),
  B: clean(sealB),
  C: clean(sealC),
  title: clean(titleFrame),
  scroll: clean(ultScroll),
  life: clean(lifeJade),
  lotus: clean(spiritLotus),
  bomb: clean(bombOrb),
  power: clean(powerBead),
  graze: clean(graze),
  combo: clean(combo),
  skill: {
    wukong: clean(skillWukong),
    bajie: clean(skillBajie),
    wujing: clean(skillShaseng),
    longma: clean(skillBailongma),
  },
};
