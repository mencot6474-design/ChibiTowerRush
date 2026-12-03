import { ART_MANIFEST, artUrl } from '../../game/ArtManifest';
import type {
  AbilityEffect,
  PassiveDef,
  PassiveTrigger,
  RelicDef,
  StatArchetype,
  StatusKind,
} from '../../game/GameTypes';

const STATUS_LABEL: Record<StatusKind, string> = {
  bleed: 'BLEED',
  curse: 'CURSE',
  chill: 'CHILL',
  dizzy: 'STUN',
  blind: 'BLIND',
  counter: 'COUNTER',
  regen: 'REGEN',
  protectPierced: 'PIERCE',
  injury: 'INJURY',
  strUp: 'STR UP',
  agiUp: 'AGI UP',
  intUp: 'INT UP',
  strVuln: 'WEAK STR',
  agiVuln: 'WEAK AGI',
  intVuln: 'WEAK INT',
  mhpVuln: 'WEAK DEF',
  strSigil: 'STR SIGIL',
  agiSigil: 'AGI SIGIL',
  intSigil: 'INT SIGIL',
  mhpSigil: 'GUARD SIGIL',
  strAction: 'STR BUFF',
  agiAction: 'AGI BUFF',
  intAction: 'INT BUFF',
  mhpAction: 'GUARD BUFF',
};

const STAT_COLOR: Record<StatArchetype | 'SKILL', string> = {
  STR: '#ff4d7d',
  AGI: '#22c55e',
  INT: '#00e5ff',
  MHP: '#f3e600',
  SKILL: '#c084fc',
};

interface AbilityEffectPillsProps {
  effects: readonly AbilityEffect[];
  compact?: boolean;
  tone?: 'dark' | 'light';
}

/**
 * Renders structured AbilityEffect entries as clear icon + short game-term badges.
 */
export function AbilityEffectPills({
  effects,
  compact = false,
  tone = 'dark',
}: AbilityEffectPillsProps) {
  const pillBase =
    tone === 'light'
      ? 'border-[#070709]/45 bg-[#070709]/90 text-white'
      : 'border-white/25 bg-[#090c14]/92 text-slate-100';

  const visibleEffects = compact ? effects.slice(0, 3) : effects;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {visibleEffects.map((eff, idx) => {
        if (eff.kind === 'damage') {
          const pct = Math.round(eff.ratio * 100);
          const hitsTag = eff.hits && eff.hits > 1 ? ` ×${eff.hits}` : '';
          return (
            <span
              key={idx}
              title={`Damage ${pct}% ${eff.stat}`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border px-1.5 text-[7.5px] leading-none font-black ${pillBase}`}
              style={{ borderColor: `${STAT_COLOR[eff.stat]}99` }}
            >
              <img
                src={artUrl(ART_MANIFEST.stats[eff.stat])}
                alt={eff.stat}
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span style={{ color: STAT_COLOR[eff.stat] }}>
                DMG {pct}%{hitsTag}
              </span>
              {!compact && eff.pierceGuard && <span className="text-[#f3e600]">PIERCE</span>}
              {!compact && eff.comboScalePct && <span className="text-[#00e5ff]">+COMBO</span>}
              {!compact && eff.grudgeMaxPct && <span className="text-rose-300">BERSERK</span>}
              {!compact && eff.consumeStatus && <span className="text-amber-300">BURST</span>}
            </span>
          );
        }

        if (eff.kind === 'guard') {
          const val = eff.ratio > 0 ? `${Math.round(eff.ratio * 100)}%` : `+${eff.flat ?? 0}`;
          return (
            <span
              key={idx}
              title={`Shield ${val}`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border border-[#f3e600]/65 px-1.5 text-[7.5px] leading-none font-black text-[#f3e600] ${pillBase}`}
            >
              <img
                src={artUrl(ART_MANIFEST.stats.MHP)}
                alt="Shield"
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span>SHIELD {val}</span>
            </span>
          );
        }

        if (eff.kind === 'heal') {
          const val = eff.ratio > 0 ? `${Math.round(eff.ratio * 100)}%` : `+${eff.flat ?? 0}`;
          return (
            <span
              key={idx}
              title={`Heal ${val}`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border border-emerald-400/70 px-1.5 text-[7.5px] leading-none font-black text-emerald-300 ${pillBase}`}
            >
              <img
                src={artUrl(ART_MANIFEST.statuses.regen)}
                alt="Heal"
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span>HEAL +{val}</span>
            </span>
          );
        }

        if (eff.kind === 'applyStatus') {
          const iconPath = ART_MANIFEST.statuses[eff.status];
          const label = STATUS_LABEL[eff.status];
          const isDebuff = eff.target === 'enemy';
          return (
            <span
              key={idx}
              title={`${label} ×${eff.stacks}`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border px-1.5 text-[7.5px] leading-none font-black ${pillBase} ${
                isDebuff ? 'border-rose-400/65 text-rose-200' : 'border-cyan-400/65 text-cyan-200'
              }`}
            >
              <img
                src={artUrl(iconPath)}
                alt={label}
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span>
                {label} ×{eff.stacks}
              </span>
            </span>
          );
        }

        if (eff.kind === 'gainAp') {
          return (
            <span
              key={idx}
              title={`Gain +${eff.amount} AP`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border border-[#f3e600]/75 px-1.5 text-[7.5px] leading-none font-black text-[#f3e600] ${pillBase}`}
            >
              <img
                src={artUrl(ART_MANIFEST.hud.apOrb)}
                alt="AP"
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span>+{eff.amount} AP</span>
            </span>
          );
        }

        if (eff.kind === 'reduceCooldown') {
          return (
            <span
              key={idx}
              title={`Reduce Cooldown by ${eff.amount} turn`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border border-[#00e5ff]/65 px-1.5 text-[7.5px] leading-none font-black text-[#00e5ff] ${pillBase}`}
            >
              <span>COOLDOWN -{eff.amount}</span>
            </span>
          );
        }

        if (eff.kind === 'cleanse') {
          return (
            <span
              key={idx}
              title={`Remove ${eff.count} debuff`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border border-emerald-400/65 px-1.5 text-[7.5px] leading-none font-black text-emerald-300 ${pillBase}`}
            >
              <span>CLEANSE ×{eff.count}</span>
            </span>
          );
        }

        if (eff.kind === 'gainSigil') {
          return (
            <span
              key={idx}
              title={`Gain +${eff.amount} ${eff.stat} Sigil`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border px-1.5 text-[7.5px] leading-none font-black ${pillBase}`}
              style={{ borderColor: `${STAT_COLOR[eff.stat]}99`, color: STAT_COLOR[eff.stat] }}
            >
              <img
                src={artUrl(ART_MANIFEST.stats[eff.stat])}
                alt={eff.stat}
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span>+{eff.amount} SIGIL</span>
            </span>
          );
        }

        if (eff.kind === 'gainActionBuff') {
          const iconPath =
            eff.stat === 'ACTIVE' ? ART_MANIFEST.stats.SKILL : ART_MANIFEST.stats[eff.stat];
          const color = eff.stat === 'ACTIVE' ? '#c084fc' : STAT_COLOR[eff.stat];
          return (
            <span
              key={idx}
              title={`Gain +${eff.amount} Buff`}
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border px-1.5 text-[7.5px] leading-none font-black ${pillBase}`}
              style={{ borderColor: `${color}99`, color }}
            >
              <img src={artUrl(iconPath)} alt="" className="h-2.5 w-2.5 shrink-0 object-contain" />
              <span>+{eff.amount} BUFF</span>
            </span>
          );
        }

        if (eff.kind === 'doubleActionBuff') {
          return (
            <span
              key={idx}
              title="Double Active Buffs"
              className={`ctr-font-mono inline-flex h-[17px] items-center border border-fuchsia-400/70 px-1.5 text-[7.5px] leading-none font-black text-fuchsia-300 ${pillBase}`}
            >
              ×2 BUFF
            </span>
          );
        }

        if (eff.kind === 'buffScaleDamage') {
          return (
            <span
              key={idx}
              title="Damage scales with Buffs"
              className={`ctr-font-mono inline-flex h-[17px] items-center gap-1 border px-1.5 text-[7.5px] leading-none font-black ${pillBase}`}
              style={{ borderColor: `${STAT_COLOR[eff.stat]}99`, color: STAT_COLOR[eff.stat] }}
            >
              <img
                src={artUrl(ART_MANIFEST.stats[eff.stat])}
                alt={eff.stat}
                className="h-2.5 w-2.5 shrink-0 object-contain"
              />
              <span>DMG {Math.round(eff.baseRatio * 100)}%+</span>
            </span>
          );
        }

        if (eff.kind === 'timeTravel') {
          return (
            <span
              key={idx}
              title="Reset Turn & Cooldowns"
              className={`ctr-font-mono inline-flex h-[17px] items-center border border-[#00e5ff]/75 px-1.5 text-[7.5px] leading-none font-black text-[#00e5ff] ${pillBase}`}
            >
              TIME RESET
            </span>
          );
        }

        return (
          <span
            key={idx}
            title={`Costs ${eff.pct}% HP`}
            className={`ctr-font-mono inline-flex h-[17px] items-center border border-rose-500/70 px-1.5 text-[7.5px] leading-none font-black text-rose-300 ${pillBase}`}
          >
            -{eff.pct}% HP
          </span>
        );
      })}
      {compact && effects.length > 3 && (
        <span className={`ctr-font-mono inline-flex h-[17px] items-center border px-1.5 text-[7px] font-black ${pillBase}`}>
          +{effects.length - 3} MORE
        </span>
      )}
    </div>
  );
}

function getTriggerBadge(
  trigger: PassiveTrigger,
  value: number,
  archetype?: StatArchetype | 'ALL',
): { label: string; icon?: string; color: string } {
  switch (trigger) {
    case 'combatStartAp':
      return { label: `START +${value} AP`, icon: ART_MANIFEST.hud.apOrb, color: '#f3e600' };
    case 'combatStartGuard':
    case 'onSwitchGuard':
    case 'eoaGuard':
    case 'eotGuard':
      return {
        label: `${trigger.startsWith('onSwitch') ? 'SWAP ' : ''}SHIELD +${value}%`,
        icon: ART_MANIFEST.stats.MHP,
        color: '#f3e600',
      };
    case 'turnStartHaste':
    case 'onSwitchHaste':
    case 'onCrossComboHaste':
      return { label: `SPEED +${value}`, icon: ART_MANIFEST.statuses.agiUp, color: '#22c55e' };
    case 'turnStartRegen':
      return { label: `REGEN +${value}`, icon: ART_MANIFEST.statuses.regen, color: '#34d399' };
    case 'onAttackBleed':
    case 'eotBleed':
    case 'bleedMastery':
      return {
        label: trigger === 'bleedMastery' ? `BLEED DMG +${value}%` : `BLEED +${value}`,
        icon: ART_MANIFEST.statuses.bleed,
        color: '#ff4d7d',
      };
    case 'onAttackChill':
      return { label: `CHILL +${value}`, icon: ART_MANIFEST.statuses.chill, color: '#38bdf8' };
    case 'onAttackCurse':
    case 'eotCurse':
    case 'curseMastery':
      return {
        label: trigger === 'curseMastery' ? `CURSE DMG +${value}%` : `CURSE +${value}`,
        icon: ART_MANIFEST.statuses.curse,
        color: '#c084fc',
      };
    case 'strPercent':
    case 'strMaster':
      return { label: `STR +${value}%`, icon: ART_MANIFEST.stats.STR, color: '#ff4d7d' };
    case 'agiPercent':
    case 'agiMaster':
      return { label: `AGI +${value}%`, icon: ART_MANIFEST.stats.AGI, color: '#22c55e' };
    case 'intPercent':
    case 'intMaster':
      return { label: `INT +${value}%`, icon: ART_MANIFEST.stats.INT, color: '#00e5ff' };
    case 'mhpPercent':
    case 'mhpMaster':
      return { label: `MAX HP +${value}%`, icon: ART_MANIFEST.stats.MHP, color: '#f3e600' };
    case 'critStrike':
      return { label: `CRIT +${value}%`, icon: ART_MANIFEST.stats.STR, color: '#ff4d7d' };
    case 'pierceBonus':
      return { label: `PIERCE +${value}%`, icon: ART_MANIFEST.statuses.protectPierced, color: '#f3e600' };
    case 'counterThorns':
    case 'protectCounter':
      return { label: `COUNTER +${value}%`, icon: ART_MANIFEST.statuses.counter, color: '#f3e600' };
    case 'healBoost':
    case 'eoaHeal':
    case 'eotHeal':
    case 'offensiveHeal':
    case 'protectiveHeal':
      return { label: `HEAL +${value}%`, icon: ART_MANIFEST.statuses.regen, color: '#34d399' };
    case 'onSwitchAp':
    case 'onCrossComboAp':
    case 'onSwitchShatterAp':
      return { label: `SWAP +${value} AP`, icon: ART_MANIFEST.hud.apOrb, color: '#f3e600' };
    case 'comboPowerAmp':
    case 'onCrossComboBurst':
    case 'comboBlend':
    case 'comboSwitchReset':
    case 'statExtraCombo':
      return {
        label: value > 0 ? `COMBO DMG +${value}%` : 'COMBO BONUS',
        icon: ART_MANIFEST.hud.crossCombo,
        color: '#00e5ff',
      };
    case 'sigilPowerAmp':
    case 'bonusSigilGain':
    case 'turnStartSigil':
    case 'onSwitchPlantSigil':
    case 'omniShatter': {
      const stIcon =
        archetype && archetype !== 'ALL' ? ART_MANIFEST.stats[archetype] : ART_MANIFEST.stats.SKILL;
      return { label: value > 0 ? `SIGIL +${value}` : 'SIGIL BONUS', icon: stIcon, color: '#f3e600' };
    }
    case 'secondChance':
      return { label: 'REVIVE ONCE', icon: ART_MANIFEST.statuses.regen, color: '#34d399' };
    case 'onSwitchDamage':
    case 'eoaDamage':
    case 'eoaBarrage':
    case 'eotDamage':
    case 'eotApBarrage':
    case 'eotBuffBarrage':
      return { label: `BONUS DMG +${value}%`, icon: ART_MANIFEST.stats.STR, color: '#ff4d7d' };
    case 'onSwitchCombo':
      return { label: `SWAP +${value} COMBO`, icon: ART_MANIFEST.hud.crossCombo, color: '#00e5ff' };
    case 'onSwitchActionBuff':
    case 'buffGainBonus':
    case 'buffOverdrive':
      return { label: `BUFF +${value}`, icon: ART_MANIFEST.stats.SKILL, color: '#c084fc' };
    case 'vulnMastery':
      return { label: `WEAKEN +${value}%`, icon: ART_MANIFEST.statuses.strVuln, color: '#ff4d7d' };
    default:
      return {
        label: value > 0 ? `PASSIVE +${value}` : 'PASSIVE',
        icon: ART_MANIFEST.stats.SKILL,
        color: '#c084fc',
      };
  }
}

/**
 * Renders a PassiveDef (primary trigger + optional Overlord/Apex bonuses) as clear icon tags.
 */
export function PassiveTagPills({
  passive,
  maxItems = 3,
}: {
  passive: PassiveDef;
  maxItems?: number;
}) {
  const entries = [
    { trigger: passive.trigger, value: passive.value, archetype: passive.archetype },
    ...(passive.bonuses ?? []),
  ].slice(0, maxItems);

  return (
    <div className="flex flex-wrap items-center gap-1">
      {entries.map((entry, i) => {
        const badge = getTriggerBadge(entry.trigger, entry.value, entry.archetype);
        return (
          <span
            key={i}
            className="ctr-font-mono inline-flex h-[16px] items-center gap-1 border bg-[#090c14]/92 px-1.5 text-[7px] leading-none font-black"
            style={{ borderColor: `${badge.color}88`, color: badge.color }}
          >
            {badge.icon && (
              <img src={artUrl(badge.icon)} alt="" className="h-2.5 w-2.5 shrink-0 object-contain" />
            )}
            <span>{badge.label}</span>
          </span>
        );
      })}
    </div>
  );
}

function getRelicBadges(relic: RelicDef): Array<{ label: string; icon?: string; color: string }> {
  const ef = relic.effect;
  switch (ef.kind) {
    case 'bonusStartAp':
      return [{ label: `START +${ef.amount} AP`, icon: ART_MANIFEST.hud.apOrb, color: '#f3e600' }];
    case 'bonusStartGuard':
      return [
        {
          label: ef.guardPct ? `START SHIELD +${ef.guardPct}%` : `START SHIELD +${ef.amount}`,
          icon: ART_MANIFEST.stats.MHP,
          color: '#f3e600',
        },
      ];
    case 'bonusMhpPct':
      return [{ label: `MAX HP +${ef.pct}%`, icon: ART_MANIFEST.stats.MHP, color: '#34d399' }];
    case 'bonusMhpAndGuard':
      return [
        { label: `MAX HP +${ef.mhpPct}%`, icon: ART_MANIFEST.stats.MHP, color: '#34d399' },
        {
          label: ef.guardPct ? `SHIELD +${ef.guardPct}%` : `SHIELD +${ef.startGuard}`,
          icon: ART_MANIFEST.stats.MHP,
          color: '#f3e600',
        },
      ];
    case 'bonusAllStatsPct':
      return [{ label: `ALL STATS +${ef.pct}%`, icon: ART_MANIFEST.stats.SKILL, color: '#00e5ff' }];
    case 'bonusStrPct':
      return [{ label: `STR +${ef.pct}%`, icon: ART_MANIFEST.stats.STR, color: '#ff4d7d' }];
    case 'bonusAgiPct':
      return [{ label: `AGI +${ef.pct}%`, icon: ART_MANIFEST.stats.AGI, color: '#22c55e' }];
    case 'bonusIntPct':
      return [{ label: `INT +${ef.pct}%`, icon: ART_MANIFEST.stats.INT, color: '#00e5ff' }];
    case 'onSwitchGuard':
      return [
        {
          label: ef.guardPct ? `SWAP SHIELD +${ef.guardPct}%` : `SWAP SHIELD +${ef.amount}`,
          icon: ART_MANIFEST.stats.MHP,
          color: '#f3e600',
        },
      ];
    case 'onSwitchHaste':
      return [{ label: `SWAP SPEED +${ef.amount}`, icon: ART_MANIFEST.statuses.agiUp, color: '#22c55e' }];
    case 'goldBonusPct':
      return [{ label: `GOLD +${ef.pct}%`, icon: ART_MANIFEST.currencies.gold, color: '#f3e600' }];
    case 'onKillHealPct':
      return [{ label: `KILL HEAL +${ef.pct}%`, icon: ART_MANIFEST.statuses.regen, color: '#34d399' }];
    case 'bleedAmp':
      return [{ label: `BLEED +${ef.bonus}`, icon: ART_MANIFEST.statuses.bleed, color: '#ff4d7d' }];
    case 'curseAmp':
      return [{ label: `CURSE +${ef.bonus}`, icon: ART_MANIFEST.statuses.curse, color: '#c084fc' }];
    case 'turnStartGuard':
      return [
        {
          label: ef.guardPct ? `TURN SHIELD +${ef.guardPct}%` : `TURN SHIELD +${ef.amount}`,
          icon: ART_MANIFEST.stats.MHP,
          color: '#f3e600',
        },
      ];
    case 'turnStartSigil':
      return [{ label: `SIGIL +${ef.amount}`, icon: ART_MANIFEST.stats[ef.stats[0] ?? 'STR'], color: '#00e5ff' }];
    case 'sigilMastery':
      return [{ label: `SIGIL BURST +${ef.burstPct}%`, icon: ART_MANIFEST.stats.SKILL, color: '#f3e600' }];
    case 'offensiveHeal':
      return [{ label: `HEAL DMG ${ef.pct}%`, icon: ART_MANIFEST.statuses.regen, color: '#ff4d7d' }];
    case 'protectiveHeal':
      return [{ label: `HEAL SHIELD ${ef.pct}%`, icon: ART_MANIFEST.statuses.regen, color: '#34d399' }];
    case 'buffMastery':
      return [{ label: `BUFF +${ef.startActionBuffs} · BARRAGE`, icon: ART_MANIFEST.stats.SKILL, color: '#c084fc' }];
    case 'eotBuffEcho':
      return [{ label: `BUFF ECHO ${ef.dmgPct}%`, icon: ART_MANIFEST.stats.SKILL, color: '#00e5ff' }];
  }
}

/**
 * Renders a RelicDef's structured effect as clear icon + value pill badges.
 */
export function RelicEffectPill({ relic }: { relic: RelicDef }) {
  const badges = getRelicBadges(relic);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {badges.map((b, i) => (
        <span
          key={i}
          className="ctr-font-mono inline-flex h-[16px] items-center gap-1 border bg-[#090c14]/92 px-1.5 text-[7px] leading-none font-black"
          style={{ borderColor: `${b.color}88`, color: b.color }}
        >
          {b.icon && <img src={artUrl(b.icon)} alt="" className="h-2.5 w-2.5 shrink-0 object-contain" />}
          <span>{b.label}</span>
        </span>
      ))}
    </div>
  );
}
