const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync("index.html", "utf8");
function section(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first);
  return source.slice(first, last);
}

function createGame() {
  const sent = [];
  const context = vm.createContext({
    camera: { pos: [0.5, 0, 0], rot: [0, 0], grounded: true, velocityY: 0 },
    remotePlayers: new Map(), lastPlayerPush: new Map(), localPlayerId: "a",
    knockbackVelocity: [0, 0], PLAYER_HEIGHT: 1.7, EYE_HEIGHT: 1.6,
    playerPosture: "stand", postureHeight: () => 1.7, eyeHeight: () => 1.6,
    updatePosture: () => {},
    MAX_STEP_HEIGHT: 1, MOVE_SPEED: 5, GRAVITY: 18, JUMP_SPEED: 7, LADDER_CLIMB_SPEED: 4,
    worldSocket: { readyState: 1, send: data => sent.push(JSON.parse(data)) },
    WebSocket: { OPEN: 1 }, performance: { now: () => 100 },
    playerSupportHeight: () => 0, findOverlappingBlock: () => false,
    ladderClimbFactor: () => 0,
    playerInWater: () => false, getBlock: () => null, isCollidableBlock: () => false,
    blockBoxes: () => [], keys: {}, gamepadMoveX: 0, gamepadMoveY: 0,
    touchMoveX: 0, touchMoveY: 0, inventoryOpen: false, chestOpen: false,
    jumpRequested: false, takeDamage: () => true, sendPlayerPosition: () => {},
    inventory: [], selectedSlot: 0,
    TOOL_TIERS: { wood_sword: 1, stone_sword: 2, copper_sword: 3,
      iron_sword: 4, gold_sword: 5, diamond_sword: 6 },
    showToast: () => {}, arrows: [], pendingArrowCredits: 0, pendingDropPickup: null,
    hasLoadedServerState: true,
  });
  vm.runInContext(
    section("    const PLAYER_SEPARATION", "    // Three.js renderer") +
    section("    function attackTarget()", "    function newArrowId()") +
    section("    function updateArrows(dt)", "    function useHeldFood()") +
    "\nfunction receiveAction(message) {\n" +
    section('        if (message.type === "damage" &&', "        if (handleArrowMessage(message))") +
    "\n}",
    context
  );
  return { context, sent };
}

test("walking toward and past players requests a directional push without overlapping", () => {
  const { context: game, sent } = createGame();
  game.remotePlayers.set("b", { x: 0.6, y: 0, z: 0.45 });
  game.tryHorizontalMove(0, 0.1);
  assert.equal(game.camera.pos[2], 0);
  assert.equal(sent[0].type, "push");
  assert.ok(sent[0].displacement[0] > 0);
  assert.ok(sent[0].displacement[1] > 0);
  assert.ok(Math.hypot(...sent[0].displacement) <= 0.35);

  sent.length = 0;
  game.lastPlayerPush.clear();
  game.remotePlayers.set("b", { x: 0.5, y: 0, z: 0.45 });
  game.tryHorizontalMove(0, 0.1);
  assert.equal(sent[0].displacement[0], 0);
  assert.ok(sent[0].displacement[1] > 0);
});

test("a push moves the target forward and its movement is constrained by terrain", () => {
  const { context: mover, sent } = createGame();
  const { context: target } = createGame();
  mover.remotePlayers.set("b", { x: 0.5, y: 0, z: 0.45 });
  target.localPlayerId = "b";
  target.camera.pos = [0.5, 0, 0.45];
  target.remotePlayers.set("a", { x: 0.5, y: 0, z: 0 });
  mover.tryHorizontalMove(0, 0.1);
  target.receiveAction({ ...sent[0], source_id: "a" });
  assert.ok(target.camera.pos[2] > 0.45);
  mover.remotePlayers.get("b").z = target.camera.pos[2];
  mover.tryHorizontalMove(0, 0.05);
  assert.ok(mover.camera.pos[2] > 0);

  target.findOverlappingBlock = (x, y, z) => z > target.camera.pos[2];
  const before = target.camera.pos[2];
  target.receiveAction({ type: "push", source_id: "a", displacement: [0, 0.2] });
  assert.equal(target.camera.pos[2], before);
});

test("players can pass in a one-block corridor and are separated on spawn", () => {
  const { context: game } = createGame();
  game.findOverlappingBlock = x => x < 0.28 || x > 0.72;
  game.camera.pos = [0.28, 0, 0];
  game.remotePlayers.set("b", { x: 0.72, y: 0, z: 0.2 });
  game.tryHorizontalMove(0, 0.2);
  assert.equal(game.camera.pos[2], 0.2);
  game.camera.pos = [0.5, 0, 0.2];
  game.remotePlayers.set("b", { x: 0.5, y: 0, z: 0.2 });
  game.separatePlayers();
  assert.ok(Math.hypot(game.camera.pos[0] - 0.5, game.camera.pos[2] - 0.2) >= 0.399999);
  assert.ok(game.camera.pos[0] >= 0.28 && game.camera.pos[0] <= 0.72);
});

test("overlapping players can make room in a one-block enclosure", () => {
  const { context: first } = createGame();
  const { context: second } = createGame();
  const wall = (x, y, z) => x < 0.28 || x > 0.72 || z < 0.28 || z > 0.72;
  first.findOverlappingBlock = second.findOverlappingBlock = wall;
  first.camera.pos = [0.5, 0, 0.5];
  second.camera.pos = [0.5, 0, 0.5];
  second.localPlayerId = "b";
  first.remotePlayers.set("b", { x: 0.5, y: 0, z: 0.5 });
  second.remotePlayers.set("a", { x: 0.5, y: 0, z: 0.5 });
  first.separatePlayers();
  second.separatePlayers();
  assert.ok(Math.hypot(first.camera.pos[0] - second.camera.pos[0],
    first.camera.pos[2] - second.camera.pos[2]) >= 0.399999);
});

test("knockback moves players but respects walls even with inventory open", () => {
  const { context: game } = createGame();
  game.inventoryOpen = true;
  game.findOverlappingBlock = (x, y, z) => z > 0.25;
  game.knockbackVelocity[1] = 6;
  for (let i = 0; i < 10; i++) game.updatePhysics(0.05);
  assert.ok(game.camera.pos[2] > 0);
  assert.ok(game.camera.pos[2] <= 0.25);
});

test("only accepted damage applies a valid knockback impulse", () => {
  const { context: game } = createGame();
  game.takeDamage = () => false;
  game.receiveAction({ type: "damage", amount: 5, knockback: [0, 4] });
  assert.equal(game.knockbackVelocity[1], 0);
  game.takeDamage = () => true;
  game.receiveAction({ type: "damage", amount: 5, knockback: [0, 4] });
  assert.equal(game.knockbackVelocity[1], 4);
  game.receiveAction({ type: "damage", amount: 5, knockback: [0, 9] });
  assert.equal(game.knockbackVelocity[1], 4);
});

test("sword knockback increases with tier and arrows push in their travel direction", () => {
  const { context: game, sent } = createGame();
  game.remotePlayers.set("b", { x: 0.5, y: 0, z: 2 });
  const strengths = [];
  for (const tier of ["wood", "stone", "copper", "iron", "gold", "diamond"]) {
    game.inventory[0] = { type: `${tier}_sword` };
    game.attackTarget();
    strengths.push(Math.hypot(...sent.pop().knockback));
  }
  assert.ok(strengths.every((strength, i) => i === 0 || strength > strengths[i - 1]));
  game.arrows.push({ position: [0.5, 1, 1.6], velocity: [0, 0, 22],
    age: 0, owned: true, networked: false, stuck: false });
  game.updateArrows(0.02);
  const hit = sent.find(message => message.type === "combat");
  assert.equal(hit.damage, 5);
  assert.equal(hit.knockback[0], 0);
  assert.ok(hit.knockback[1] > 0);
});
