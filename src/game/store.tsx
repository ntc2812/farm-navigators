import * as React from 'react';
import { ROLES, SCENARIOS, type RoleId } from '@/data/scenarios';
import type { ScenarioPack } from '@/data/types';
import type { LayerId } from '@/lib/ramps';
import { initFarm, stepWeek, type Decisions, type FarmState, type WeekOutcome } from '@/engine/simulate';

export type Screen = 'home' | 'scenario' | 'play' | 'result';
export type Resolution = '30' | '250';

export interface GameState {
  roleId: RoleId;
  scenarioId: string;
  farm: FarmState | null;
  decisions: Decisions;
  layer: LayerId;
  res: Resolution;
  selectedPlot: number;
  dataPoints: number | null;
  /** Tuần đã mở HLS (đã trừ điểm). */
  hlsWeek: number | null;
  history: WeekOutcome[];
  lastOutcome: WeekOutcome | null;
}

type Action =
  | { type: 'role'; id: RoleId }
  | { type: 'scenario'; id: string }
  | { type: 'start' }
  | { type: 'decide'; patch: Partial<Decisions> }
  | { type: 'layer'; layer: LayerId }
  | { type: 'res'; res: Resolution }
  | { type: 'select'; plot: number }
  | { type: 'endWeek' }
  | { type: 'closeOutcome' };

const DEFAULT_DECISIONS: Decisions = { irrigation: 20, nitrogen: 30, herd: 'A' };

const initial: GameState = {
  roleId: 'small',
  scenarioId: 'mekong',
  farm: null,
  decisions: DEFAULT_DECISIONS,
  layer: 'ndvi',
  res: '250',
  selectedPlot: 10,
  dataPoints: 6,
  hlsWeek: null,
  history: [],
  lastOutcome: null,
};

export function roleOf(s: GameState) {
  return ROLES.find((r) => r.id === s.roleId)!;
}
export function packOf(s: GameState): ScenarioPack {
  return SCENARIOS.find((x) => x.id === s.scenarioId)?.pack ?? SCENARIOS[0].pack!;
}

function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'role':
      return { ...s, roleId: a.id };
    case 'scenario':
      return SCENARIOS.find((x) => x.id === a.id)?.pack ? { ...s, scenarioId: a.id } : s;
    case 'start': {
      const role = roleOf(s);
      return {
        ...initial,
        roleId: s.roleId,
        scenarioId: s.scenarioId,
        farm: initFarm(packOf(s), role.startMoney),
        dataPoints: role.dataPoints,
        res: role.dataPoints === null ? '30' : '250',
      };
    }
    case 'decide':
      return { ...s, decisions: { ...s.decisions, ...a.patch } };
    case 'layer':
      return { ...s, layer: a.layer };
    case 'res': {
      if (a.res === '250' || !s.farm) return { ...s, res: a.res };
      if (s.dataPoints === null || s.hlsWeek === s.farm.week) return { ...s, res: '30' };
      if (s.dataPoints <= 0) return s;
      return { ...s, res: '30', dataPoints: s.dataPoints - 1, hlsWeek: s.farm.week };
    }
    case 'select':
      return { ...s, selectedPlot: a.plot };
    case 'endWeek': {
      if (!s.farm) return s;
      const pack = packOf(s);
      if (s.farm.week > pack.weeks.length) return s;
      const { farm, outcome } = stepWeek(pack, s.farm, s.decisions, roleOf(s).areaHa);
      const paidHls = s.dataPoints === null || s.hlsWeek === farm.week;
      return {
        ...s,
        farm,
        history: [...s.history, outcome],
        lastOutcome: outcome,
        res: paidHls ? s.res : '250',
      };
    }
    case 'closeOutcome':
      return { ...s, lastOutcome: null };
  }
}

const Ctx = React.createContext<{ state: GameState; dispatch: React.Dispatch<Action> } | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = React.useReducer(reducer, initial);
  const value = React.useMemo(() => ({ state, dispatch }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame() {
  const v = React.useContext(Ctx);
  if (!v) throw new Error('useGame must be used inside GameProvider');
  return v;
}

/** Điều hướng theo hash để có deep link và nút Back của trình duyệt. */
export function useScreen(): [Screen, (s: Screen) => void] {
  const read = () => {
    const h = window.location.hash.replace('#/', '') as Screen;
    return (['home', 'scenario', 'play', 'result'] as Screen[]).includes(h) ? h : 'home';
  };
  const [screen, setScreen] = React.useState<Screen>(read);
  React.useEffect(() => {
    const on = () => setScreen(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = React.useCallback((s: Screen) => {
    window.location.hash = `/${s}`;
  }, []);
  return [screen, go];
}
