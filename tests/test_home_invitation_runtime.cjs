const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('upstream/modules/player-home-invitation.js', 'utf8');
const npc = { info: { id: 7, currentLocation: 'Campus' } };
const player = { info: { currentLocation: 'Campus' } };
const variables = {
  player,
  playerRental: { status: 'active' },
  Characters: [npc],
};
let chanceCalls = 0;
let locks = [];
let relocations = [];
const setup = {
  playerLife: { hasHome: vars => vars.playerRental.status === 'active' },
  getPlayerResidenceBedroom: () => 'Bedroom_Apartments',
  enhancedSuccessChance: () => { chanceCalls++; return 60; },
  canEnhancedInteract: () => false,
  lockNpcAtLocationForHours: (...args) => locks.push(args),
};
const window = {
  SugarCube: { State: { variables }, setup },
  setup,
  RandomRelocateCharacter: (index, place) => {
    relocations.push([index, place]);
    variables.Characters[index].info.currentLocation = place;
  },
};
const document = { addEventListener() {} };
vm.runInNewContext(source, { window, document, Object, Number, Array, String }, { filename: 'player-home-invitation.js' });

const api = setup.playerHomeInvitation;
assert.equal(setup.canEnhancedInteract(player, npc, 'inviteHome'), true, 'home invitations bypass original busy, schedule, relationship and cooldown gates');
assert.equal(setup.canEnhancedInteract(player, npc, 'askToDate'), false, 'other interaction availability keeps its original rules');

const failed = api.attempt(player, npc, 60, variables);
assert.equal(failed.ok, true);
assert.equal(failed.success, false, 'the roll equal to the chance is a refusal');
assert.equal(player.info.currentLocation, 'Campus');
assert.equal(npc.info.currentLocation, 'Campus');
assert.equal(chanceCalls, 1);
assert.equal(locks.length, 0);

const accepted = api.attempt(player, npc, 59, variables);
assert.equal(accepted.success, true);
assert.equal(accepted.destination, 'Bedroom_Apartments');
assert.equal(player.info.currentLocation, 'Bedroom_Apartments');
assert.equal(npc.info.currentLocation, 'Bedroom_Apartments');
assert.deepEqual(relocations, [[0, 'Bedroom_Apartments']]);
assert.equal(locks[0][0], npc);
assert.equal(locks[0][1], 'Bedroom_Apartments');
assert.equal(locks[0][2], 2);
assert.equal(locks[0][3], 'phoneInviteHome');

const noHomeVariables = { player, playerRental: { status: 'evicted' }, playerHousing: { ownedById: { residential_apartment: true } }, Characters: [npc] };
setup.playerLife.hasHome = () => false;
const noHome = api.attempt(player, npc, 0, noHomeVariables);
assert.equal(noHome.ok, false);
assert.equal(noHome.reason, 'no_home');
assert.equal(chanceCalls, 2, 'no-home refusal does not roll or query a chance');

console.log('Unified home invitation tests passed.');

