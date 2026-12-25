import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useGameStore } from './gameStore';
import { FIREWORKS_TICKET_PRICE } from './gameRules';
import { SEATS_PER_ROW, SEAT_ROWS, seatSeatLabel } from './fireworksSeatRules';
import {
  buyFireworksTickets,
  convertLocalPasses,
  describeFireworksError,
  fetchFriends,
  fetchSeatMap,
  useSupabaseSession,
  type FireworksFriend,
  type FireworksSeatInfo,
} from './eventTickets';
import { playSoundEffect } from './soundEffects';

export type SeatPickerMode = 'buy' | 'convert';

type SeatPickerModalProps = {
  mode: SeatPickerMode;
  // Convert mode: exactly this many seats must be chosen (matches the player's
  // unconverted pass count on the device save).
  passCount?: number;
  onClose: () => void;
  onCompleted?: () => void;
};

export default function SeatPickerModal({
  mode,
  passCount = 0,
  onClose,
  onCompleted,
}: SeatPickerModalProps) {
  const { configured, authReady, user } = useSupabaseSession();
  const coins = useGameStore((state) => state.coins);
  const applyEventTicketSpend = useGameStore((state) => state.applyEventTicketSpend);
  const applyEventTicketConversion = useGameStore((state) => state.applyEventTicketConversion);

  const [seatMap, setSeatMap] = useState<FireworksSeatInfo[] | null>(null);
  const [seatMapError, setSeatMapError] = useState('');
  const [mySeat, setMySeat] = useState<number | null>(null);
  const [giftEnabled, setGiftEnabled] = useState(false);
  const [giftSeat, setGiftSeat] = useState<number | null>(null);
  const [convertSelection, setConvertSelection] = useState<number[]>([]);
  const [friends, setFriends] = useState<FireworksFriend[] | null>(null);
  const [friendsError, setFriendsError] = useState('');
  const [recipientId, setRecipientId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState('');

  const requiredSeats = mode === 'convert' ? Math.max(1, passCount) : 0;
  const giftIncluded = mode === 'buy' && giftEnabled;
  const seatCount = (mySeat !== null ? 1 : 0) + (giftIncluded && giftSeat !== null ? 1 : 0);
  const totalCost = seatCount * FIREWORKS_TICKET_PRICE;
  const convertComplete = mode === 'convert' && convertSelection.length === requiredSeats;

  const userId = user?.id ?? null;
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!userId) return;
      try {
        const map = await fetchSeatMap();
        if (!cancelled) {
          setSeatMap(map);
          setSeatMapError('');
        }
      } catch (loadError) {
        if (!cancelled) {
          setSeatMap(null);
          setSeatMapError(describeFireworksError(loadError));
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [userId, retryKey]);

  useEffect(() => {
    if (!giftEnabled || friends !== null) return undefined;
    let cancelled = false;
    fetchFriends()
      .then((list) => {
        if (!cancelled) setFriends(list);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setFriendsError(describeFireworksError(loadError));
      });
    return () => {
      cancelled = true;
    };
  }, [giftEnabled, friends]);

  const seatState = (seat: number): FireworksSeatInfo =>
    seatMap?.find((entry) => entry.seat === seat) ?? {
      seat,
      nickname: null,
      isMine: false,
      isReserved: false,
      isReservedForMe: false,
    };

  const toggleConvertSeat = (seat: number) => {
    playSoundEffect('button_tap');
    setError('');
    setConvertSelection((current) => {
      if (current.includes(seat)) return current.filter((entry) => entry !== seat);
      if (current.length >= requiredSeats) return [...current.slice(1), seat];
      return [...current, seat];
    });
  };

  const toggleMySeat = (seat: number) => {
    playSoundEffect('button_tap');
    setError('');
    setMySeat((current) => (current === seat ? null : seat));
  };

  const toggleGiftSeat = (seat: number) => {
    playSoundEffect('button_tap');
    setError('');
    setGiftSeat((current) => (current === seat ? null : seat));
  };

  const confirm = async () => {
    if (!userId || busy) return;
    setError('');
    setBusy(true);
    try {
      if (mode === 'convert') {
        if (!convertComplete) {
          throw new Error(`Choose exactly ${requiredSeats} seat(s) to claim your passes.`);
        }
        await convertLocalPasses(userId, convertSelection);
        applyEventTicketConversion();
        playSoundEffect('buy');
        setSummary(`Claimed seats ${convertSelection.join(', ')}.`);
        onCompleted?.();
        return;
      }
      if (seatCount === 0) {
        throw new Error('Choose a seat for yourself, a seat for a friend, or both.');
      }
      if (giftIncluded && giftSeat !== null && !recipientId) {
        throw new Error('Choose which friend receives the gift ticket.');
      }
      if (coins < totalCost) {
        throw new Error('Not enough coins.');
      }
      const purchase = await buyFireworksTickets(userId, {
        seatForMe: mySeat,
        giftSeat: giftIncluded ? giftSeat : null,
        giftRecipientId: giftIncluded ? recipientId : null,
      });
      applyEventTicketSpend(purchase.spent);
      playSoundEffect('buy');
      const parts: string[] = [];
      if (purchase.ownSeat !== null) parts.push(`Seat ${purchase.ownSeat} is yours!`);
      if (purchase.giftSeat !== null) parts.push(`Seat ${purchase.giftSeat} is on its way to your friend.`);
      setSummary(parts.join(' '));
      onCompleted?.();
    } catch (confirmError) {
      setError(describeFireworksError(confirmError));
    } finally {
      setBusy(false);
    }
  };

  const canConfirm =
    mode === 'convert'
      ? convertComplete && !busy
      : seatCount > 0 &&
        coins >= totalCost &&
        !(giftIncluded && giftSeat !== null && recipientId === null) &&
        !busy;

  const renderSeatGrid = (
    selected: number | null,
    onToggle: (seat: number) => void,
    otherSelected: number | null,
  ) => (
    <View style={styles.grid}>
      {SEAT_ROWS.map((row) => (
        <View key={row.label} style={styles.gridRow}>
          <Text style={styles.rowLabel}>{row.label}</Text>
          {Array.from({ length: SEATS_PER_ROW }, (_, column) => {
            const seat = SEAT_ROWS.findIndex((entry) => entry.label === row.label) * SEATS_PER_ROW + column + 1;
            const state = seatState(seat);
            const chosen = selected === seat;
            const blockedElsewhere = otherSelected === seat;
            const unpickable = state.nickname !== null || state.isMine || state.isReserved;
            const disabled = unpickable || blockedElsewhere;
            const takenLabel = state.isMine
              ? 'Yours'
              : state.isReserved
                ? state.isReservedForMe
                  ? 'Gift for you'
                  : 'Reserved'
                : (state.nickname ?? '').slice(0, 10);
            return (
              <Pressable
                key={seat}
                accessibilityRole="button"
                accessibilityLabel={
                  unpickable
                    ? `Seat ${seat} is taken${takenLabel ? ` by ${takenLabel}` : ''}`
                    : `Seat ${seat}${chosen ? ', selected' : ''}`
                }
                accessibilityState={{ disabled, selected: chosen }}
                disabled={disabled}
                onPress={() => onToggle(seat)}
                style={[
                  styles.seat,
                  unpickable && styles.seatTaken,
                  state.isMine && styles.seatMine,
                  chosen && styles.seatChosen,
                  disabled && !state.isMine && styles.seatDisabled,
                ]}
              >
                <Text style={[styles.seatNumber, chosen && styles.seatNumberChosen]}>
                  {seatSeatLabel(seat)}
                </Text>
                <Text style={styles.seatHint} numberOfLines={1}>
                  {unpickable ? takenLabel : 'Free'}
                </Text>
                {unpickable && !state.isMine ? <Text style={styles.seatLock}>🔒</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  if (!configured) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.scrim}>
          <View style={[styles.panel, styles.messagePanel]}>
            <Text style={styles.title}>Seats need an account</Text>
            <Text style={styles.message}>
              Connect Supabase and sign in to pick seats, gift tickets to friends, and watch with
              your garden buddies.
            </Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <View style={styles.panel}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {mode === 'convert' ? 'Claim your seats' : 'Choose your seats'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close seat picker" onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          {summary !== '' ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryText}>{summary}</Text>
              <Pressable accessibilityRole="button" onPress={onClose} style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Done</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              {!authReady || seatMap === null ? (
                <View style={styles.loadingBox}>
                  {seatMapError ? (
                    <>
                      <Text style={styles.errorText}>{seatMapError}</Text>
                      <Pressable accessibilityRole="button" onPress={() => setRetryKey((current) => current + 1)} style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Try again</Text>
                      </Pressable>
                    </>
                  ) : (
                    <ActivityIndicator color="#8b5135" />
                  )}
                </View>
              ) : (
                <>
                  {mode === 'buy' ? (
                    <>
                      <Text style={styles.sectionLabel}>Your seat</Text>
                      {renderSeatGrid(mySeat, toggleMySeat, giftIncluded ? giftSeat : null)}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: giftEnabled }}
                        onPress={() => {
                          playSoundEffect('button_tap');
                          setGiftEnabled((current) => !current);
                          setGiftSeat(null);
                          setRecipientId(null);
                          setError('');
                        }}
                        style={[styles.giftToggle, giftEnabled && styles.giftToggleOn]}
                      >
                        <Text style={styles.giftToggleText}>
                          {giftEnabled ? '✓ Gifting a seat to a friend' : '＋ Buy a ticket for a friend (150 coins)'}
                        </Text>
                      </Pressable>
                      {giftEnabled ? (
                        <>
                          <Text style={styles.sectionLabel}>Friend&apos;s seat</Text>
                          {renderSeatGrid(giftSeat, toggleGiftSeat, mySeat)}
                          <Text style={styles.sectionLabel}>Gift goes to</Text>
                          {friends === null ? (
                            friendsError ? (
                              <Text style={styles.errorText}>{friendsError}</Text>
                            ) : (
                              <ActivityIndicator color="#8b5135" />
                            )
                          ) : friends.length === 0 ? (
                            <Text style={styles.hintText}>
                              No accepted friends yet. Add friends from the Social panel to gift them a seat.
                            </Text>
                          ) : (
                            <View style={styles.friendList}>
                              {friends.map((friend) => (
                                <Pressable
                                  key={friend.user_id}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: recipientId === friend.user_id }}
                                  onPress={() => {
                                    playSoundEffect('button_tap');
                                    setRecipientId(friend.user_id);
                                    setError('');
                                  }}
                                  style={[styles.friendRow, recipientId === friend.user_id && styles.friendRowSelected]}
                                >
                                  <Text style={styles.friendName}>{friend.nickname}</Text>
                                  <Text style={styles.friendPick}>
                                    {recipientId === friend.user_id ? '✓' : ''}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>
                          )}
                        </>
                      ) : null}
                      <Text style={styles.totalLine}>
                        Total: {totalCost} coins · Your balance: {coins.toLocaleString()}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.convertHint}>
                        Your device held {passCount} Fireworks pass{passCount === 1 ? '' : 'es'} bought before seats
                        existed. Choose exactly {requiredSeats} free seat{requiredSeats === 1 ? '' : 's'} to claim
                        {requiredSeats === 1 ? ' it' : ' them'}.
                      </Text>
                      <View style={styles.grid}>
                        {SEAT_ROWS.map((row) => (
                          <View key={row.label} style={styles.gridRow}>
                            <Text style={styles.rowLabel}>{row.label}</Text>
                            {Array.from({ length: SEATS_PER_ROW }, (_, column) => {
                              const seat = SEAT_ROWS.findIndex((entry) => entry.label === row.label) * SEATS_PER_ROW + column + 1;
                              const state = seatState(seat);
                              const chosen = convertSelection.includes(seat);
                              const unpickable = state.nickname !== null || state.isMine || state.isReserved;
                              return (
                                <Pressable
                                  key={seat}
                                  accessibilityRole="button"
                                  accessibilityLabel={
                                    unpickable ? `Seat ${seat} is taken` : `Seat ${seat}${chosen ? ', selected' : ''}`
                                  }
                                  accessibilityState={{ disabled: unpickable, selected: chosen }}
                                  disabled={unpickable}
                                  onPress={() => toggleConvertSeat(seat)}
                                  style={[
                                    styles.seat,
                                    unpickable && styles.seatTaken,
                                    state.isMine && styles.seatMine,
                                    chosen && styles.seatChosen,
                                  ]}
                                >
                                  <Text style={[styles.seatNumber, chosen && styles.seatNumberChosen]}>
                                    {seatSeatLabel(seat)}
                                  </Text>
                                  <Text style={styles.seatHint} numberOfLines={1}>
                                    {unpickable ? (state.isMine ? 'Yours' : 'Taken') : chosen ? 'Picked' : 'Free'}
                                  </Text>
                                  {unpickable && !state.isMine ? <Text style={styles.seatLock}>🔒</Text> : null}
                                </Pressable>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                      <Text style={styles.totalLine}>
                        Selected {convertSelection.length} of {requiredSeats}
                      </Text>
                    </>
                  )}
                  {!!error && <Text style={styles.errorText}>{error}</Text>}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !canConfirm }}
                    disabled={!canConfirm}
                    onPress={() => void confirm()}
                    style={[styles.primaryButton, !canConfirm && styles.primaryButtonDisabled]}
                  >
                    <Text style={styles.primaryButtonText}>
                      {busy
                        ? 'Talking to the frog…'
                        : mode === 'convert'
                          ? 'Claim seats'
                          : seatCount === 0
                            ? 'Pick a seat'
                            : `Buy · ${totalCost} coins`}
                    </Text>
                  </Pressable>
                  {mode === 'buy' ? (
                    <Text style={styles.hintText}>
                      A gifted ticket appears in your friend&apos;s Fireworks Night screen. They accept it to claim the seat.
                    </Text>
                  ) : null}
                </>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(42, 43, 35, 0.55)',
  },
  panel: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%',
    borderWidth: 4,
    borderColor: '#8b5135',
    borderRadius: 20,
    backgroundColor: '#fff0d6',
    overflow: 'hidden',
  },
  messagePanel: {
    padding: 20,
    gap: 12,
  },
  message: {
    color: '#63452f',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    fontWeight: '600',
  },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 2,
    borderBottomColor: '#e5c4a0',
  },
  title: {
    color: '#573722',
    fontSize: 20,
    fontWeight: '900',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#8b5135',
    fontSize: 18,
    fontWeight: '800',
  },
  content: {
    padding: 14,
    gap: 10,
  },
  loadingBox: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  sectionLabel: {
    marginTop: 4,
    color: '#8b5135',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  grid: {
    gap: 8,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowLabel: {
    width: 16,
    color: '#8b5135',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  seat: {
    width: 74,
    height: 60,
    borderWidth: 3,
    borderColor: '#527c37',
    borderRadius: 12,
    backgroundColor: '#8ecf66',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  seatTaken: {
    backgroundColor: '#c9c2b2',
    borderColor: '#8f887a',
  },
  seatMine: {
    backgroundColor: '#7ec8ff',
    borderColor: '#2f6b8f',
  },
  seatChosen: {
    backgroundColor: '#ffd24a',
    borderColor: '#8a6d1a',
  },
  seatDisabled: {
    opacity: 0.85,
  },
  seatNumber: {
    color: '#304720',
    fontSize: 17,
    fontWeight: '900',
  },
  seatNumberChosen: {
    color: '#4a3a00',
  },
  seatHint: {
    maxWidth: 66,
    color: '#304720',
    fontSize: 9,
    fontWeight: '700',
  },
  seatLock: {
    position: 'absolute',
    right: 3,
    top: 3,
    fontSize: 10,
  },
  giftToggle: {
    minHeight: 44,
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 12,
    backgroundColor: '#f4e6c8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  giftToggleOn: {
    borderColor: '#527c37',
    backgroundColor: '#e3f3cf',
  },
  giftToggleText: {
    color: '#573722',
    fontSize: 14,
    fontWeight: '800',
  },
  friendList: {
    gap: 6,
  },
  friendRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 12,
    backgroundColor: '#fdf6e3',
    paddingHorizontal: 12,
  },
  friendRowSelected: {
    borderColor: '#527c37',
    backgroundColor: '#e3f3cf',
  },
  friendName: {
    color: '#573722',
    fontSize: 15,
    fontWeight: '800',
  },
  friendPick: {
    color: '#527c37',
    fontSize: 16,
    fontWeight: '900',
  },
  totalLine: {
    color: '#8b5135',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  convertHint: {
    color: '#63452f',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorText: {
    color: '#9e4439',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  hintText: {
    color: '#8b5135',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    fontWeight: '600',
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: '#527c37',
    backgroundColor: '#8ecf66',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryButtonDisabled: {
    backgroundColor: '#c9c2b2',
    borderColor: '#8f887a',
  },
  primaryButtonText: {
    color: '#304720',
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryButton: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#c29a69',
    backgroundColor: '#f4e6c8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: '#573722',
    fontSize: 14,
    fontWeight: '800',
  },
  summaryBox: {
    padding: 18,
    gap: 14,
    alignItems: 'center',
  },
  summaryText: {
    color: '#304720',
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
});
