// Concurrent transactional writes against the running Firestore emulator.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmulatorHarness, uniqueKey } from './setup.js';

test('two concurrent executeCommand calls both survive and dataVersion increments twice', async () => {
  const { repository } = await createEmulatorHarness();

  const [first, second] = await Promise.all([
    repository.executeCommand(
      { type: 'subject.add', id: 'concurrent-a', name: 'Biology', level: 'A1' },
      { idempotencyKey: uniqueKey() }
    ),
    repository.executeCommand(
      { type: 'subject.add', id: 'concurrent-b', name: 'Economics', level: 'A2' },
      { idempotencyKey: uniqueKey() }
    ),
  ]);

  assert.equal(first.changed, true);
  assert.equal(second.changed, true);
  // One transaction retried against the other's commit: versions are 4 and 5.
  assert.deepEqual([first.dataVersion, second.dataVersion].sort(), [4, 5]);

  const { state, dataVersion } = await repository.getState();
  assert.equal(dataVersion, 5);
  assert.equal(state.subjects.length, 4);
  assert.ok(state.subjects.some((subject) => subject.name === 'Biology'));
  assert.ok(state.subjects.some((subject) => subject.name === 'Economics'));
});

test('transactions retry under contention: five concurrent commands all apply', async () => {
  const { repository } = await createEmulatorHarness();

  const results = await Promise.all(
    Array.from({ length: 5 }, (_, index) =>
      repository.executeCommand(
        { type: 'chapter.add', subject: 1, id: `contended-${index}`, name: `Chapter ${index}` },
        { idempotencyKey: uniqueKey() }
      )
    )
  );

  assert.ok(results.every((result) => result.changed === true));
  // Every command re-applied to current state (retry), never overwrote a peer.
  assert.deepEqual(
    results.map((result) => result.dataVersion).sort(),
    [4, 5, 6, 7, 8]
  );

  const { state, dataVersion } = await repository.getState();
  assert.equal(dataVersion, 8);
  const physics = state.subjects.find((subject) => subject.id === 1);
  assert.equal(physics.chapters.length, 2 + 5);
});
