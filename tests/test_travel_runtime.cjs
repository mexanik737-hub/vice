const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('upstream/modules/player-travel.js', 'utf8');
const variables = {
  dateTime: { year: 2026, month: 3, day: 1, hours: 9, minutes: 0 },
  player: { money: 4000000, info: { currentLocation: 'ResidentialArea' } },
  playerLife: { moneyJournal: [] },
  playercars: [],
};
const setup = {
  purchaseCar: () => ({ ok: false, message: 'native fallback' }),
  getOwnedCarRide: () => ({ name: 'Legacy car', baseChance: 25, friendship: 5 }),
  offerRideChance: () => 99,
};
const document = { addEventListener() {} };
const window = { SugarCube: { State: { variables }, setup }, setup };
vm.runInNewContext(source, { window, document, Map, Object, Array, Number, String, Date, Math }, { filename: 'player-travel.js' });

const api = setup.playerTravel;
assert.equal(api.catalog.length, 3);
assert.equal(api.getCars(variables).filter(car => car.owned).length, 0);

const hatchback = api.buyCar('hatchback', variables);
assert.equal(hatchback.ok, true);
assert.equal(hatchback.minutes, 15, 'a successful purchase reports its game-time cost');
assert.equal(variables.player.money, 3200000);
assert.equal(api.activeCar(variables).id, 'hatchback');
assert.deepEqual(Array.from(variables.playercars), ['Подержанный хэтчбек']);
assert.equal(variables.playerLife.moneyJournal.at(-1).at, Date.UTC(2026, 2, 1, 9, 0) / 60000);
assert.equal(variables.playerLife.moneyJournal.at(-1).type, 'vehicle');
assert.equal(variables.playerLife.moneyJournal.at(-1).amount, -800000);
assert.equal(variables.playerLife.moneyJournal.at(-1).vehicleId, 'hatchback');

assert.equal(api.buyCar('hatchback', variables).ok, false, 'the same car cannot be purchased twice');
assert.equal(variables.player.money, 3200000);
assert.equal(api.buyCar('sedan', variables).ok, true, 'a player may own more than one vehicle');
assert.equal(api.activeCar(variables).id, 'hatchback', 'buying a later car does not silently replace the active one');
assert.equal(api.selectCar('sedan', variables), true);
assert.equal(api.activeCar(variables).id, 'sedan');

assert.equal(api.travelMinutes('Campus', 'College', 'car', variables), 8);
assert.equal(api.travelMinutes('Campus', 'Business_District', 'car', variables), 12);
assert.equal(api.travelMinutes('Business_District', 'Villa', 'car', variables), 25);
assert.equal(api.travelMinutes('Campus', 'College', 'walk', variables), 15);
assert.equal(api.travelMinutes('Campus', 'Business_District', 'walk', variables), 30);
assert.equal(api.travelMinutes('Business_District', 'Villa', 'walk', variables), 60);
assert.equal(api.travelMinutes('Campus', 'Campus', 'car', variables), 0);
const carRide = setup.getOwnedCarRide(variables.playercars);
assert.equal(carRide.name, 'Седан');
assert.equal(carRide.baseChance, 0, 'car tier does not increase social or sexual chances');
assert.equal(carRide.friendship, 0, 'car tier does not improve relationships');
const npc = { info: { id: 2 } };
const player = { getRelationship: () => ({ metrics: { friendship: 20 } }) };
assert.equal(setup.offerRideChance(npc, player), 20, 'all car classes use the same relationship-based ride chance');
api.selectCar('hatchback', variables);
assert.equal(setup.offerRideChance(npc, player), 20, 'changing vehicle does not change the ride chance');

variables.player.money = 0;
assert.equal(api.buyCar('suv', variables).ok, false);
assert.equal(variables.player.money, 0);
assert.equal(setup.purchaseCar('unknown', variables).message, 'native fallback');

const legacyVariables = {
  player: { money: 100000 },
  playerLife: {},
  playercars: ['Sports Car'],
};
const legacyState = { SugarCube: { State: { variables: legacyVariables }, setup: {} }, setup: {} };
const legacySetup = legacyState.setup;
vm.runInNewContext(source, { window: legacyState, document, Map, Object, Array, Number, String, Date, Math }, { filename: 'player-travel-legacy.js' });
assert.equal(legacySetup.playerTravel.activeCar(legacyVariables).id, 'suv', 'old saved vehicles are mapped into the new travel tiers');
assert.match(legacyVariables.playerLife.transport.lastCarNotice, /старого сохранения/);

console.log('Vehicle ownership and travel rule tests passed.');
