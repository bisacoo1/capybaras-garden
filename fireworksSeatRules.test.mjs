import './tests/register.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  SEAT_COUNT,
  SEATS_PER_ROW,
  SEAT_ROWS,
  isValidSeat,
  seatAnchor,
  seatRowLabel,
  seatSeatLabel,
  spectatorsDrawOrder,
} = await import('./fireworksSeatRules.ts');

test('there are twelve seats in three rows of four', () => {
  assert.equal(SEAT_COUNT, 12);
  assert.equal(SEATS_PER_ROW, 4);
  assert.deepEqual(SEAT_ROWS.map((row) => row.label), ['A', 'B', 'C']);
});

test('isValidSeat accepts 1 through 12 only', () => {
  assert.equal(isValidSeat(1), true);
  assert.equal(isValidSeat(12), true);
  assert.equal(isValidSeat(0), false);
  assert.equal(isValidSeat(13), false);
  assert.equal(isValidSeat(2.5), false);
  assert.equal(isValidSeat(Number.NaN), false);
});

test('seatAnchor maps seats onto the stage-facing rows', () => {
  assert.equal(seatAnchor(1)?.row.label, 'A');
  assert.equal(seatAnchor(4)?.row.label, 'A');
  assert.equal(seatAnchor(5)?.row.label, 'B');
  assert.equal(seatAnchor(8)?.row.label, 'B');
  assert.equal(seatAnchor(9)?.row.label, 'C');
  assert.equal(seatAnchor(12)?.row.label, 'C');
  assert.equal(seatAnchor(13), null);
});

test('anchors march left to right inside each row and rows get wider', () => {
  const rowA = [1, 2, 3, 4].map((seat) => seatAnchor(seat));
  const rowB = [5, 6, 7, 8].map((seat) => seatAnchor(seat));
  for (const row of [rowA, rowB]) {
    for (let index = 1; index < row.length; index += 1) {
      assert.ok(row[index].x > row[index - 1].x);
    }
  }
  assert.ok(rowA[0].x > rowB[0].x, 'front row sits in from the bench edge');
  assert.ok(rowA[3].x < rowB[3].x, 'front row ends before the wider bench');
});

test('row sprites grow from stage to viewer', () => {
  assert.ok(seatAnchor(1).scale < seatAnchor(5).scale);
  assert.ok(seatAnchor(5).scale < seatAnchor(9).scale);
});

test('every seat has a unique label', () => {
  const labels = Array.from({ length: SEAT_COUNT }, (_, index) => seatSeatLabel(index + 1));
  assert.equal(new Set(labels).size, SEAT_COUNT);
  assert.equal(seatSeatLabel(1), 'A1');
  assert.equal(seatSeatLabel(12), 'C4');
  assert.equal(seatRowLabel(12), 'C');
});

test('spectators draw front row to back row', () => {
  const order = spectatorsDrawOrder([{ seat: 11 }, { seat: 1 }, { seat: 7 }]);
  assert.deepEqual(order.map((entry) => entry.seat), [1, 7, 11]);
});
