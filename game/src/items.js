// Item lanterns hand out one of four original power-ups. The further back
// you are, the stronger the lantern you are likely to draw.

export const ITEMS = {
  sambal: {
    id: 'sambal',
    label: 'SAMBAL BOOST',
    icon: '★',
    color: '#ff4757',
    blurb: 'Fiery speed for 3 seconds',
  },
  coconut: {
    id: 'coconut',
    label: 'COCONUT SHIELD',
    icon: '●',
    color: '#e8dcc3',
    blurb: 'Blocks one raincloud or bump',
  },
  raincloud: {
    id: 'raincloud',
    label: 'RAINCLOUD',
    icon: '☂',
    color: '#7fb7ff',
    blurb: 'Slows the kart ahead of you',
  },
  magnet: {
    id: 'magnet',
    label: 'COIN MAGNET',
    icon: '◎',
    color: '#ffd93d',
    blurb: 'Pulls in coins for 6 seconds',
  },
};

export function drawItem(position, fieldSize, rand = Math.random) {
  const back = (position - 1) / Math.max(1, fieldSize - 1); // 0 leading, 1 last
  const roll = rand();
  if (roll < 0.22 + back * 0.34) return ITEMS.sambal;
  if (roll < 0.52 + back * 0.2) return ITEMS.raincloud;
  if (roll < 0.78) return ITEMS.coconut;
  return ITEMS.magnet;
}

// Apply an item. Returns a short banner line for the HUD.
export function useItem(item, state) {
  const { player, racers, racePositionOf } = state;
  if (!item) return '';
  if (item.id === 'sambal') {
    state.boostTime = Math.max(state.boostTime, 3);
    return 'SAMBAL BOOST! Feel the heat!';
  }
  if (item.id === 'coconut') {
    state.shieldTime = Math.max(state.shieldTime, 9);
    return 'COCONUT SHIELD up!';
  }
  if (item.id === 'magnet') {
    state.magnetTime = Math.max(state.magnetTime, 6);
    return 'COIN MAGNET humming!';
  }
  if (item.id === 'raincloud') {
    const ahead = racers
      .filter((r) => !r.isPlayer && !r.finishedAt && r.progress > player.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    if (ahead) {
      ahead.slowed = Math.max(ahead.slowed, 3.2);
      return `RAINCLOUD over ${ahead.name}!`;
    }
    state.boostTime = Math.max(state.boostTime, 1.6);
    return 'No kart ahead — rain turns to boost!';
  }
  void racePositionOf;
  return '';
}
