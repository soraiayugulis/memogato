import { CHALLENGES } from './definitions.js';
import { CARD_CATALOG } from '../game/levels.js';
import { shuffledCopy } from '../game/deck.js';

const POSITIONS = Object.freeze(['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right']);
const defaultNow = () => performance.now();

export function createFlashSession({ config, random = Math.random, now = defaultNow, minInputIntervalMs = 100 } = {}) {
  const expected = CHALLENGES.flash;
  if (!config || config.id !== expected.id || config.ruleVersion !== expected.ruleVersion
    || config.targetCount !== expected.targetCount || config.sequenceLength !== expected.sequenceLength
    || !Array.isArray(config.stageLengths) || config.stageLengths.length !== expected.stageLengths.length
    || config.stageLengths.some((length, index) => length !== expected.stageLengths[index])) {
    throw new Error('memogato: invalid flash config');
  }
  if (!Number.isFinite(minInputIntervalMs) || minInputIntervalMs < 0) {
    throw new Error('memogato: invalid flash input interval');
  }

  const targets = shuffledCopy(CARD_CATALOG, random).slice(0, expected.targetCount)
    .map((imageId, index) => ({ key: `target-${index}`, imageId, position: POSITIONS[index] }));
  const keys = targets.map(target => target.key);
  const sequence = [];
  for (let index = 0; index < expected.sequenceLength; index += 1) {
    const repeated = index >= 2 && sequence[index - 1] === sequence[index - 2];
    const candidates = repeated ? keys.filter(key => key !== sequence[index - 1]) : keys;
    sequence.push(candidates[Math.floor(random() * candidates.length)]);
  }

  let phase = 'presenting';
  let stageIndex = 0;
  let presentedSteps = 0;
  let stepsCompletedInStage = 0;
  let stagesCompleted = 0;
  let highlightedKey = null;
  let lastInputAt = null;
  let startedAt = null;
  let endedAt = null;
  let moves = 0;
  let result = null;

  const duration = timestamp => result?.durationMs ?? (startedAt === null ? 0 : Math.max(0, (endedAt ?? timestamp) - startedAt));
  const ignored = reason => ({ type: 'ignored', reason });
  const terminal = () => ['completed', 'failed', 'cancelled'].includes(phase);
  const stageLength = () => expected.stageLengths[stageIndex];

  function presentStep(index, timestamp = now()) {
    if (phase !== 'presenting' || index !== presentedSteps || index >= stageLength() || highlightedKey !== null) {
      return ignored('locked');
    }
    startedAt ??= timestamp;
    highlightedKey = sequence[index];
    presentedSteps += 1;
    return { type: 'highlight', key: highlightedKey };
  }

  function clearHighlight() {
    if (phase !== 'presenting') return ignored('locked');
    highlightedKey = null;
    return { type: 'highlight-cleared' };
  }

  function completePresentation() {
    if (phase !== 'presenting' || presentedSteps !== stageLength() || highlightedKey !== null) return ignored('locked');
    phase = 'awaiting-input';
    return { type: 'awaiting-input' };
  }

  function finish(status, timestamp) {
    phase = status;
    result = {
      challengeId: expected.id,
      ruleVersion: expected.ruleVersion,
      status,
      stagesCompleted,
      stepsCompletedInStage: status === 'completed' ? 0 : stepsCompletedInStage,
      durationMs: duration(timestamp),
      moves
    };
    return { type: status === 'completed' ? 'victory' : 'failure', result: { ...result } };
  }

  function input(key, timestamp = now()) {
    if (phase !== 'awaiting-input') return ignored('locked');
    if (!keys.includes(key)) return ignored('unknown-target');
    if (lastInputAt !== null && timestamp - lastInputAt < minInputIntervalMs) return ignored('input-interval');
    lastInputAt = timestamp;
    moves += 1;
    if (key !== sequence[stepsCompletedInStage]) return finish('failed', timestamp);
    stepsCompletedInStage += 1;
    if (stepsCompletedInStage !== stageLength()) return { type: 'correct' };
    stagesCompleted += 1;
    if (stagesCompleted === expected.stageLengths.length) return finish('completed', timestamp);
    phase = 'stage-break';
    return { type: 'stage-completed' };
  }

  function beginStage() {
    if (phase !== 'stage-break') return ignored('locked');
    stageIndex += 1;
    presentedSteps = 0;
    stepsCompletedInStage = 0;
    lastInputAt = null;
    phase = 'presenting';
    return { type: 'stage-started' };
  }

  function cancel(timestamp = now()) {
    if (terminal()) return ignored('terminal');
    endedAt = timestamp;
    phase = 'cancelled';
    highlightedKey = null;
    return { type: 'cancelled' };
  }

  function snapshot(timestamp = now()) {
    return {
      phase,
      moves,
      durationMs: duration(timestamp),
      targets: targets.map(target => ({ ...target })),
      stageIndex,
      stageCount: expected.stageLengths.length,
      stageLength: stageLength(),
      stagesCompleted,
      stepsCompletedInStage,
      highlightedKey,
      result: result ? { ...result } : null
    };
  }

  return { presentStep, clearHighlight, completePresentation, input, beginStage, cancel, snapshot };
}
