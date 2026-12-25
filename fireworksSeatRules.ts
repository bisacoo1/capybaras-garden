// Pure seat-chart rules for the Fireworks Night venue.
// The venue artwork (fw_venue.png) is authored at 1280x720 with three bleacher
// rows facing a stage at the top. Row A (front, closest to the stage) holds seats
// 1-4, row B the middle seats 5-8, and row C the back seats 9-12. Seats within a
// row are numbered left to right so two friends buying 1 and 2 sit side by side.
export const SEAT_COUNT = 12;
export const SEATS_PER_ROW = 4;

export type SeatRow = {
  label: 'A' | 'B' | 'C';
  benchTop: number;
  benchLeft: number;
  benchRight: number;
  // Far rows read smaller so the seat chart feels dimensional.
  spriteScale: number;
};

export const SEAT_ROWS: readonly SeatRow[] = [
  { label: 'A', benchTop: 552, benchLeft: 470, benchRight: 810, spriteScale: 0.62 },
  { label: 'B', benchTop: 608, benchLeft: 392, benchRight: 888, spriteScale: 0.8 },
  { label: 'C', benchTop: 668, benchLeft: 312, benchRight: 968, spriteScale: 1 },
] as const;

export const isValidSeat = (seat: number): boolean =>
  Number.isSafeInteger(seat) && seat >= 1 && seat <= SEAT_COUNT;

// Image coordinates in the 1280x720 artwork for a seat's anchor: the horizontal
// centre of the seat's bench slot, and the bench top the capybara sits on.
export const seatAnchor = (
  seat: number,
): { seat: number; row: SeatRow; column: number; x: number; y: number; scale: number } | null => {
  if (!isValidSeat(seat)) return null;
  const row = SEAT_ROWS[Math.floor((seat - 1) / SEATS_PER_ROW)];
  const column = (seat - 1) % SEATS_PER_ROW;
  const slotWidth = (row.benchRight - row.benchLeft) / SEATS_PER_ROW;
  return {
    seat,
    row,
    column,
    x: row.benchLeft + slotWidth * (column + 0.5),
    y: row.benchTop,
    scale: row.spriteScale,
  };
};

export const seatRowLabel = (seat: number): string | null => {
  if (!isValidSeat(seat)) return null;
  return SEAT_ROWS[Math.floor((seat - 1) / SEATS_PER_ROW)].label;
};

export const seatSeatLabel = (seat: number): string | null => {
  if (!isValidSeat(seat)) return null;
  const row = SEAT_ROWS[Math.floor((seat - 1) / SEATS_PER_ROW)];
  return `${row.label}${((seat - 1) % SEATS_PER_ROW) + 1}`;
};

// Spectators closer to the stage are drawn first so the front rows overlap "behind".
export const spectatorsDrawOrder = <T extends { seat: number }>(viewers: readonly T[]): T[] =>
  [...viewers].sort((left, right) => left.seat - right.seat);
