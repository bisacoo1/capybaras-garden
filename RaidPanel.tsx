import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useGameStore } from './gameStore';
import { useRaidStore } from './raidStore';
import {
  DEFENSES,
  DEFENSE_KINDS,
  type DefenseKind,
  type PlaceableDefenseKind,
  type RaidTarget,
  raidCooldownRemainingMs,
  searchRaidTargets,
  TROOPS,
  TROOP_TYPES,
  troopTrainRemainingMs,
  type TroopDeployment,
  type TroopType,
} from './raidRules';

import { GARDEN_COLS, GARDEN_ROWS } from './gameRules';

// The attack map spans the whole 44x44 village. At panel width each tile is
// only ~10px, so the grid is one tap surface with absolutely-positioned
// sprites rather than 1,936 tiny pressable cells.
const GRID_COLS = GARDEN_COLS;
const GRID_ROWS = GARDEN_ROWS;

type Tab = 'defense' | 'barracks' | 'raid' | 'repair';

const DEFENSE_ART: Partial<Record<DefenseKind, number>> = {
  archerTower: require('./assets_new/defenses/tower/archer_tower.png'),
  crewGuard: require('./assets_new/defenses/guards/guard_alert.png'),
  guardDog: require('./assets_new/guard_dog/dog/awake_1.png'),
  fence: require('./assets_new/farm_lot/fences/fence_horizontal.png'),
};

const TROOP_ART: Record<TroopType, number> = {
  barbarian: require('./assets_new/troops/capybara_barbarian.png'),
  archer: require('./assets_new/troops/capybara_archer.png'),
  giant: require('./assets_new/troops/capybara_giant.png'),
  bomber: require('./assets_new/troops/capybara_bomber.png'),
  rifle: require('./assets_new/troops/capybara_rifle.png'),
};

const TABS: { id: Tab; label: string }[] = [
  { id: 'defense', label: 'Defenses' },
  { id: 'barracks', label: 'Barracks' },
  { id: 'raid', label: 'Raid' },
  { id: 'repair', label: 'Repair' },
];

export default function RaidPanel({
  visible,
  onClose,
  guardDogAwake,
  onPlaceDefense,
}: {
  visible: boolean;
  onClose: () => void;
  guardDogAwake: boolean;
  onPlaceDefense: (kind: PlaceableDefenseKind) => void;
}) {
  const { width, height } = useWindowDimensions();
  const panelWidth = Math.min(width - 24, 640);
  const [tab, setTab] = useState<Tab>('defense');
  const [now, setNow] = useState(() => Date.now());

  const coins = useGameStore((state) => state.coins);
  const level = useGameStore((state) => state.level);

  const troops = useRaidStore((state) => state.troops);
  const archerTowers = useRaidStore((state) => state.archerTowers);
  const crewGuards = useRaidStore((state) => state.crewGuards);
  const guardDogs = useRaidStore((state) => state.guardDogs);
  const fences = useRaidStore((state) => state.fences);
  const placedDefenses = useRaidStore((state) => state.placedDefenses);
  const training = useRaidStore((state) => state.training);
  const lastRaidAt = useRaidStore((state) => state.lastRaidAt);
  const targetCooldowns = useRaidStore((state) => state.targetCooldowns);
  const wreckedPlots = useRaidStore((state) => state.wreckedPlots);
  const wreckedFences = useRaidStore((state) => state.wreckedFences);
  const lastResult = useRaidStore((state) => state.lastResult);
  const buyDefense = useRaidStore((state) => state.buyDefense);
  const trainTroop = useRaidStore((state) => state.trainTroop);
  const completeTraining = useRaidStore((state) => state.completeTraining);
  const deployRaid = useRaidStore((state) => state.deployRaid);
  const repairRaidDamage = useRaidStore((state) => state.repairRaidDamage);

  // Tick once a second so training countdowns and cooldowns stay live.
  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [visible]);

  // Auto-complete troop training as soon as it is ready.
  useEffect(() => {
    if (visible) completeTraining(now);
  }, [now, visible, completeTraining]);

  const [targets, setTargets] = useState<RaidTarget[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<RaidTarget | null>(null);
  const [selectedTroop, setSelectedTroop] = useState<TroopType>('barbarian');
  const [deployments, setDeployments] = useState<TroopDeployment[]>([]);

  const handleSearch = useCallback(() => {
    setTargets(searchRaidTargets(Date.now()));
    setSelectedTarget(null);
    setDeployments([]);
  }, []);

  const handleSelectTarget = useCallback((target: RaidTarget) => {
    setSelectedTarget(target);
    setSelectedTroop('barbarian');
    setDeployments([]);
  }, []);

  const handleGridTap = useCallback((col: number, row: number) => {
    setDeployments((current) => {
      const existingIndex = current.findIndex(
        (group) => group.col === col && group.row === row,
      );
      if (existingIndex >= 0) {
        return current.filter((_, index) => index !== existingIndex);
      }
      const placedForType = current.filter((group) => group.troop === selectedTroop).length;
      const owned = useRaidStore.getState().troops[selectedTroop];
      if (placedForType >= owned) return current;
      return [...current, { troop: selectedTroop, count: 1, col, row }];
    });
  }, [selectedTroop]);

  const handleDeploy = useCallback(() => {
    if (!selectedTarget) return;
    const outcome = deployRaid(selectedTarget, deployments, Date.now());
    if (!outcome.result) {
      Alert.alert('Raid failed', outcome.reason);
    } else {
      setSelectedTarget(null);
      setDeployments([]);
    }
  }, [selectedTarget, deployments, deployRaid]);

  const ownCooldownRemaining = raidCooldownRemainingMs(lastRaidAt, now);
  const canRaidNow = ownCooldownRemaining === 0;

  const defenseOwned: Record<DefenseKind, number> = {
    archerTower: archerTowers,
    crewGuard: crewGuards,
    guardDog: guardDogs,
    fence: fences,
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, { width, height }]}>
        <Pressable style={styles.backdropPress} onPress={onClose} />
        <View style={[styles.panel, { width: panelWidth }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Raid & Defense</Text>
            <Text style={styles.subtitle}>
              {coins.toLocaleString()} coins · Lv. {level}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close raid panel" onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.tabRow}>
            {TABS.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setTab(item.id)}
                style={[styles.tab, tab === item.id && styles.tabActive]}
              >
                <Text style={[styles.tabText, tab === item.id && styles.tabTextActive]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>

          <ScrollView style={styles.content} contentContainerStyle={styles.contentContent}>
            {tab === 'defense' && (
              <View>
                <Text style={styles.sectionLabel}>Build your defenses</Text>
                {DEFENSE_KINDS.map((kind) => {
                  const stats = DEFENSES[kind];
                  const owned = defenseOwned[kind];
                  const placed = placedDefenses.filter((defense) => defense.kind === kind).length;
                  const placeable = kind === 'archerTower' || kind === 'crewGuard';
                  const max =
                    kind === 'archerTower' ? 2 : kind === 'crewGuard' ? 4 : kind === 'guardDog' ? 1 : 8;
                  const soldOut = owned >= max;
                  const poor = coins < stats.cost;
                  return (
                    <View key={kind} style={styles.card}>
                      <View style={styles.cardRow}>
                        {DEFENSE_ART[kind] ? (
                          <Image source={DEFENSE_ART[kind]} style={styles.cardArt} />
                        ) : (
                          <View style={[styles.cardArt, styles.cardArtPlain]} />
                        )}
                        <View style={styles.cardBody}>
                          <Text style={styles.cardTitle}>{stats.label}</Text>
                          <Text style={styles.cardDesc}>{stats.description}</Text>
                          <Text style={styles.cardMeta}>
                            Strength {stats.strength} · Owned {owned}/{max}
                            {placeable ? ` · Placed ${placed}` : ''}
                          </Text>
                        </View>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Buy ${stats.label}`}
                        disabled={soldOut || poor}
                        onPress={() => buyDefense(kind)}
                        style={[styles.actionButton, (soldOut || poor) && styles.actionButtonDisabled]}
                      >
                        <Image source={require('./assets_new/defenses/shop/btn_defense_shop.png')} style={styles.actionArt} resizeMode="contain" />
                        <Text style={styles.actionText}>
                          {soldOut ? 'MAXED' : `${stats.cost} coins`}
                        </Text>
                      </Pressable>
                      {placeable && owned > placed && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Place ${stats.label} on the garden`}
                          onPress={() => onPlaceDefense(kind)}
                          style={styles.placeButton}
                        >
                          <Text style={styles.placeButtonText}>
                            Place on garden ({owned - placed} left)
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
                <Text style={styles.hint}>
                  Asleep guard dog: {guardDogAwake ? 'awake — defending' : 'asleep — not defending'}
                </Text>
              </View>
            )}

            {tab === 'barracks' && (
              <View>
                <Image
                  source={require('./assets_new/barracks/barracks.png')}
                  style={styles.barracksArt}
                  resizeMode="contain"
                />
                <Text style={styles.sectionLabel}>Train your raiding troops</Text>
                {training && (
                  <View style={styles.trainingCard}>
                    <Text style={styles.trainingText}>
                      Training {TROOPS[training.troop].label}… {Math.ceil(troopTrainRemainingMs(training, now) / 1000)}s
                    </Text>
                  </View>
                )}
                {TROOP_TYPES.map((troop) => {
                  const stats = TROOPS[troop];
                  const busy = Boolean(training);
                  const poor = coins < stats.cost;
                  return (
                    <View key={troop} style={styles.card}>
                      <View style={styles.cardRow}>
                        <Image source={TROOP_ART[troop]} style={styles.cardArt} />
                        <View style={styles.cardBody}>
                          <Text style={styles.cardTitle}>{stats.label}</Text>
                          <Text style={styles.cardDesc}>{stats.description}</Text>
                          <Text style={styles.cardMeta}>
                            Attack {stats.attack} · {stats.ranged ? 'Ranged' : 'Melee'} · Owned {troops[troop]}
                          </Text>
                        </View>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Train ${stats.label}`}
                        disabled={busy || poor}
                        onPress={() => trainTroop(troop, Date.now())}
                        style={[styles.actionButton, (busy || poor) && styles.actionButtonDisabled]}
                      >
                        <Text style={styles.actionText}>
                          {busy ? 'BUSY' : `Train · ${stats.cost} coins`}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}

            {tab === 'raid' && (
              <View>
                <Text style={styles.sectionLabel}>Find a garden to raid</Text>
                {ownCooldownRemaining > 0 ? (
                  <Text style={styles.hint}>
                    Next raid in {Math.ceil(ownCooldownRemaining / 60000)} min
                  </Text>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Search for a garden to raid" onPress={handleSearch} style={styles.bigAction}>
                    <Image source={require('./assets_new/defenses/shop/btn_search_garden.png')} style={styles.bigActionArt} resizeMode="contain" />
                  </Pressable>
                )}

                {targets.length > 0 && !selectedTarget && (
                  <View style={{ marginTop: 8 }}>
                    {targets.map((target) => {
                      const targetCooldown = targetCooldowns[target.id];
                      const cooldownLeft = targetCooldown
                        ? Math.max(0, targetCooldown + 12 * 60 * 60 * 1000 - now)
                        : 0;
                      return (
                        <Pressable
                          key={target.id}
                          accessibilityRole="button"
                          onPress={() => handleSelectTarget(target)}
                          style={styles.targetCard}
                        >
                          <Text style={styles.cardTitle}>{target.nickname}</Text>
                          <Text style={styles.cardMeta}>
                            Lv. {target.level} · {target.defenses.archerTowers} towers · {target.defenses.crewGuards} guards · {target.defenses.fences} fences · {target.defenses.guardDogAwake ? 'dog awake' : 'dog asleep'}
                          </Text>
                          <Text style={styles.cardDesc}>
                            {Object.entries(target.harvests)
                              .filter(([, amount]) => amount > 0)
                              .map(([crop, amount]) => `${crop}: ${amount}`)
                              .join(' · ')}
                          </Text>
                          {cooldownLeft > 0 && (
                            <Text style={styles.hint}>Raided recently · {Math.ceil(cooldownLeft / 60000)} min left</Text>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {selectedTarget && (
                  <View style={styles.deployCard}>
                    <Text style={styles.cardTitle}>Attack {selectedTarget.nickname}</Text>
                    <Text style={styles.cardMeta}>
                      Tap grid cells to place troops · tap a placed troop to pick it up
                    </Text>

                    <View style={styles.troopPicker}>
                      {TROOP_TYPES.map((troop) => {
                        const placed = deployments.filter((group) => group.troop === troop).length;
                        const available = Math.max(0, troops[troop] - placed);
                        return (
                          <Pressable
                            key={troop}
                            accessibilityRole="button"
                            accessibilityLabel={`Select ${TROOPS[troop].label} to place`}
                            disabled={available <= 0}
                            onPress={() => setSelectedTroop(troop)}
                            style={[
                              styles.troopPick,
                              selectedTroop === troop && styles.troopPickActive,
                              available <= 0 && styles.actionButtonDisabled,
                            ]}
                          >
                            <Image source={TROOP_ART[troop]} style={styles.troopPickIcon} />
                            <Text style={styles.troopPickLabel}>{TROOPS[troop].label}</Text>
                            <Text style={styles.troopPickCount}>x{available}</Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {(() => {
                      const attackGridSize = Math.floor(Math.min(panelWidth - 48, 480));
                      const cellSize = attackGridSize / GRID_COLS;
                      const spriteSize = Math.max(14, cellSize * 1.8);
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Village attack map, 44 by 44 tiles. Tap a tile to deploy the selected troop there."
                          onPress={(event) => {
                            const { locationX, locationY } = event.nativeEvent;
                            const col = Math.floor((locationX / attackGridSize) * GRID_COLS);
                            const row = Math.floor((locationY / attackGridSize) * GRID_ROWS);
                            if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return;
                            if (selectedTarget.defensePositions.some((unit) => unit.col === col && unit.row === row)) return;
                            handleGridTap(col, row);
                          }}
                          style={[styles.attackGrid, { width: attackGridSize, height: attackGridSize }]}
                        >
                          {Array.from({ length: GRID_COLS - 1 }, (_, index) => (
                            <View
                              key={`v${index}`}
                              pointerEvents="none"
                              style={[styles.gridLineV, { left: (index + 1) * cellSize }]}
                            />
                          ))}
                          {Array.from({ length: GRID_ROWS - 1 }, (_, index) => (
                            <View
                              key={`h${index}`}
                              pointerEvents="none"
                              style={[styles.gridLineH, { top: (index + 1) * cellSize }]}
                            />
                          ))}
                          {selectedTarget.defensePositions.map((defense, index) => (
                            <Image
                              key={`defense-${index}-${defense.col}-${defense.row}`}
                              source={DEFENSE_ART[defense.kind] ?? require('./assets_new/guard_dog/dog/awake_1.png')}
                              resizeMode="contain"
                              style={{
                                position: 'absolute',
                                left: defense.col * cellSize - (spriteSize - cellSize) / 2,
                                top: defense.row * cellSize - (spriteSize - cellSize) / 2,
                                width: spriteSize,
                                height: spriteSize,
                              }}
                            />
                          ))}
                          {deployments.map((placement, index) => (
                            <Image
                              key={`troop-${index}-${placement.col}-${placement.row}`}
                              source={TROOP_ART[placement.troop]}
                              resizeMode="contain"
                              style={{
                                position: 'absolute',
                                left: placement.col * cellSize - (spriteSize - cellSize) / 2,
                                top: placement.row * cellSize - (spriteSize - cellSize) / 2,
                                width: spriteSize,
                                height: spriteSize,
                              }}
                            />
                          ))}
                        </Pressable>
                      );
                    })()}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Launch raid"
                      disabled={deployments.length === 0 || !canRaidNow}
                      onPress={handleDeploy}
                      style={[styles.bigAction, (deployments.length === 0 || !canRaidNow) && styles.actionButtonDisabled]}
                    >
                      <Image source={require('./assets_new/defenses/shop/btn_raid.png')} style={styles.bigActionArt} resizeMode="contain" />
                    </Pressable>
                    <Text style={styles.hint}>
                      Deployed: {deployments.length} troops
                    </Text>
                  </View>
                )}
              </View>
            )}

            {tab === 'repair' && (
              <View>
                <Text style={styles.sectionLabel}>Repair your garden after a raid</Text>
                <View style={styles.card}>
                  <View style={styles.cardRow}>
                    <Image source={require('./assets_new/defenses/wrecked/wrecked_plot.png')} style={styles.cardArt} />
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle}>Wrecked plots</Text>
                      <Text style={styles.cardDesc}>Trampled garden plots waiting to be restored.</Text>
                      <Text style={styles.cardMeta}>{wreckedPlots} damaged · 50 coins each</Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={wreckedPlots === 0 || coins < 50 * wreckedPlots}
                    onPress={() => repairRaidDamage('plot')}
                    style={[styles.actionButton, (wreckedPlots === 0 || coins < 50 * wreckedPlots) && styles.actionButtonDisabled]}
                  >
                    <Text style={styles.actionText}>Repair all plots · {50 * wreckedPlots} coins</Text>
                  </Pressable>
                </View>
                <View style={styles.card}>
                  <View style={styles.cardRow}>
                    <Image source={require('./assets_new/defenses/wrecked/wrecked_fence.png')} style={styles.cardArt} />
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle}>Broken fences</Text>
                      <Text style={styles.cardDesc}>Damaged fence segments waiting to be restored.</Text>
                      <Text style={styles.cardMeta}>{wreckedFences} broken · 20 coins each</Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={wreckedFences === 0 || coins < 20 * wreckedFences}
                    onPress={() => repairRaidDamage('fence')}
                    style={[styles.actionButton, (wreckedFences === 0 || coins < 20 * wreckedFences) && styles.actionButtonDisabled]}
                  >
                    <Text style={styles.actionText}>Repair all fences · {20 * wreckedFences} coins</Text>
                  </Pressable>
                </View>
                {wreckedPlots === 0 && wreckedFences === 0 && (
                  <Text style={styles.hint}>Your garden is intact — nothing to repair.</Text>
                )}
              </View>
            )}
          </ScrollView>

          {lastResult && (
            <ResultCard result={lastResult} onClose={() => useRaidStore.setState({ lastResult: null })} panelWidth={panelWidth} />
          )}
        </View>
      </View>
    </Modal>
  );
}

function ResultCard({
  result,
  onClose,
  panelWidth,
}: {
  result: NonNullable<ReturnType<typeof useRaidStore.getState>['lastResult']>;
  onClose: () => void;
  panelWidth: number;
}) {
  const won = result.outcome === 'win';
  const cardWidth = panelWidth - 8;
  const cardHeight = (cardWidth * 1152) / 1536;

  const lootLine = useMemo(() => {
    const parts = (Object.keys(result.cropsLooted) as (keyof typeof result.cropsLooted)[]).filter(
      (crop) => result.cropsLooted[crop] > 0,
    );
    return parts.map((crop) => `${crop}: ${result.cropsLooted[crop]}`).join('  ');
  }, [result]);

  return (
    <View style={styles.resultBackdrop}>
      <View style={[styles.resultCard, { width: cardWidth, height: cardHeight }]}>
        <Image
          source={won
            ? require('./assets_new/defenses/shop/attack_result_card_win.png')
            : require('./assets_new/defenses/shop/attack_result_card_defeat.png')}
          style={StyleSheet.absoluteFill}
          resizeMode="stretch"
        />
        <View style={styles.resultContent}>
          <Image
            source={won
              ? require('./assets_new/defenses/shop/badge_victory.png')
              : require('./assets_new/defenses/shop/badge_defeat.png')}
            style={styles.resultBadge}
            resizeMode="contain"
          />
          <View style={styles.resultStats}>
            <Text style={styles.resultOutcome}>{won ? 'VICTORY' : 'DEFEAT'}</Text>
            <Text style={styles.resultStatLine}>
              Damage dealt: {result.damagePercent}%
            </Text>
            <Text style={styles.resultStatLine}>
              Crops looted: {result.totalCropsLooted}
            </Text>
            {lootLine && <Text style={styles.resultStatSub}>{lootLine}</Text>}
            {won && result.coinsEarned > 0 && (
              <Text style={styles.resultStatLine}>Coins earned: {result.coinsEarned}</Text>
            )}
            <Text style={styles.resultStatLine}>
              {won
                ? `Wrecked: ${result.wreckedPlots} plots, ${result.wreckedFences} fences`
                : 'Defense held — garden intact'}
            </Text>
            <Text style={styles.resultStatSub}>
              {won
                ? `Troops lost: ${result.troopsLost.barbarian + result.troopsLost.archer + result.troopsLost.giant + result.troopsLost.bomber + result.troopsLost.rifle}`
                : 'Troops repelled'}
            </Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss raid result" onPress={onClose} style={styles.resultClose}>
          <Text style={styles.resultCloseText}>Continue</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backdropPress: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  panel: {
    backgroundColor: '#fff7e8',
    borderRadius: 16,
    padding: 16,
    maxHeight: '92%',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 12,
  },
  header: { position: 'relative', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#5a3e1b' },
  subtitle: { fontSize: 13, color: '#8a6d3b', marginTop: 2 },
  closeButton: { position: 'absolute', right: 0, top: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: '#e8d5a8', alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, color: '#5a3e1b' },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 12, backgroundColor: '#f0e2c0', borderRadius: 10, padding: 4 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabActive: { backgroundColor: '#fff7e8', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 4 },
  tabText: { fontSize: 13, fontWeight: '600', color: '#8a6d3b' },
  tabTextActive: { color: '#5a3e1b' },
  content: { flex: 1 },
  contentContent: { gap: 10, paddingBottom: 8 },
  sectionLabel: { fontSize: 15, fontWeight: '700', color: '#5a3e1b', marginBottom: 4 },
  card: { backgroundColor: '#ffffff', borderRadius: 12, padding: 12, gap: 10, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 },
  cardRow: { flexDirection: 'row', gap: 12 },
  cardArt: { width: 64, height: 64, borderRadius: 8, backgroundColor: '#f5ecd7' },
  cardArtPlain: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#3d2a10' },
  cardDesc: { fontSize: 12, color: '#6b5535', flex: 1 },
  cardMeta: { fontSize: 12, color: '#8a6d3b' },
  actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#e8d5a8', borderRadius: 10, paddingVertical: 6, minHeight: 44 },
  actionButtonDisabled: { opacity: 0.45 },
  actionArt: { width: 140, height: 46 },
  actionText: { fontSize: 13, fontWeight: '700', color: '#3d2a10' },
  hint: { fontSize: 12, color: '#8a6d3b', marginTop: 4 },
  barracksArt: { width: 120, height: 120, alignSelf: 'center', marginBottom: 8 },
  trainingCard: { backgroundColor: '#fdf0d5', borderRadius: 10, padding: 10, alignItems: 'center' },
  trainingText: { fontSize: 13, fontWeight: '600', color: '#8a5a1b' },
  targetCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 12, gap: 4, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 },
  deployCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 12, gap: 10 },
  troopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  troopIcon: { width: 40, height: 40, borderRadius: 6, backgroundColor: '#f5ecd7' },
  troopName: { flex: 1, fontSize: 13, fontWeight: '600', color: '#3d2a10' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#e8d5a8', alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 18, fontWeight: '700', color: '#3d2a10' },
  stepCount: { minWidth: 24, textAlign: 'center', fontSize: 15, fontWeight: '700', color: '#3d2a10' },
  bigAction: { alignItems: 'center', marginTop: 8 },
  bigActionArt: { width: 260, height: 85 },
  placeButton: { backgroundColor: '#d8e8c0', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  placeButtonText: { fontSize: 13, fontWeight: '700', color: '#3d5a10' },
  troopPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  troopPick: { flexDirection: 'column', alignItems: 'center', gap: 2, width: 76, padding: 6, borderRadius: 10, backgroundColor: '#f0e2c0' },
  troopPickActive: { backgroundColor: '#e8d5a8', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  troopPickIcon: { width: 44, height: 44, borderRadius: 6, backgroundColor: '#f5ecd7' },
  troopPickLabel: { fontSize: 11, fontWeight: '700', color: '#3d2a10' },
  troopPickCount: { fontSize: 10, color: '#8a6d3b' },
  attackGrid: { alignSelf: 'center', borderRadius: 10, overflow: 'hidden', backgroundColor: '#e7f0d2', position: 'relative' },
  gridLineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(90, 120, 60, 0.25)' },
  gridLineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(90, 120, 60, 0.25)' },
  resultBackdrop: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
  resultCard: { borderRadius: 16, overflow: 'hidden', padding: 16, gap: 8 },
  resultContent: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  resultBadge: { width: 96, height: 96, flexShrink: 0 },
  resultStats: { flex: 1, gap: 4, alignItems: 'flex-start', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12, padding: 12 },
  resultOutcome: { fontSize: 24, fontWeight: '800', color: '#fff', textShadowColor: '#000', textShadowRadius: 4 },
  resultStatLine: { fontSize: 14, fontWeight: '600', color: '#fff', textShadowColor: '#000', textShadowRadius: 3 },
  resultStatSub: { fontSize: 12, color: '#ffe9b8', textShadowColor: '#000', textShadowRadius: 3 },
  resultClose: { alignSelf: 'center', marginTop: 8, backgroundColor: '#e8d5a8', borderRadius: 10, paddingHorizontal: 28, paddingVertical: 8 },
  resultCloseText: { fontSize: 14, fontWeight: '700', color: '#3d2a10' },
});
