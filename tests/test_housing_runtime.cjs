const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('upstream/modules/player-housing.js', 'utf8');
const variables = {
  dateTime: { year: 2026, month: 3, day: 1, hours: 9, minutes: 0 },
  player: { money: 20000000, info: { currentLocation: 'Bedroom_Apartments' } },
  playerRental: { status: 'active', paidThrough: '2026-03' },
  playerHousing: { primaryResidenceId: 'residential_apartment', ownedById: { residential_apartment: { id: 'residential_apartment' } } },
  playerLife: { moneyJournal: [] },
};
const setup = {
  getPlayerResidenceBedroom: () => 'Bedroom_Apartments',
  ownsPlayerResidence: id => id === 'residential_apartment',
  setPrimaryPlayerResidence: id => id === 'residential_apartment',
  isLocationInPlayerHome: location => location === 'Bedroom_Apartments' || location === 'LivingRoom_Apartments',
  isNpcAtPlayerHome: npc => npc.info.currentLocation === 'Bedroom_Apartments',
  purchasePlayerResidence: () => ({ ok: true, source: 'native' }),
  canSellPlayerResidence: () => ({ ok: true }),
  sellPlayerResidence: () => ({ ok: true }),
};
const window = { SugarCube: { State: { variables }, setup }, setup };
const document = { addEventListener() {} };
vm.runInNewContext(source, { window, document, Map, Object, Number, Array, String, Date }, { filename: 'player-housing.js' });

const api = setup.playerHousingCatalog;
assert.equal(api.catalog.length, 7);
assert.deepEqual(Array.from(api.catalog, home => [home.id, home.price]), [
  ['studio', 2000000], ['one_bedroom', 3500000], ['two_bedroom', 6000000], ['penthouse', 12000000],
  ['cottage', 2500000], ['country_house', 4500000], ['estate', 8000000],
]);
assert.equal(setup.getPlayerResidenceBedroom(), 'Bedroom_Apartments', 'the active rental keeps its original bedroom');

const bought = setup.purchasePlayerResidence(variables.player, 'cottage', 'cash', variables);
assert.equal(bought.ok, true);
assert.equal(variables.player.money, 17500000);
assert.equal(api.owned('cottage', variables), true);
assert.equal(api.getPrimary(variables), null, 'buying a property does not silently change the current home');
assert.equal(variables.playerLife.moneyJournal.at(-1).type, 'residence');
assert.equal(variables.playerLife.moneyJournal.at(-1).amount, -2500000);
assert.equal(api.select('cottage', variables).ok, true);
assert.equal(setup.setPrimaryPlayerResidence('cottage', variables), true);
assert.equal(setup.getPlayerResidenceBedroom(), 'VillaBedroom');
assert.equal(setup.isLocationInPlayerHome('Villa', variables), true);
assert.equal(setup.isLocationInPlayerHome('Bedroom_Apartments', variables), false);
assert.equal(setup.isNpcAtPlayerHome({ info: { currentLocation: 'VillaBedroom' } }), true);
assert.equal(setup.ownsPlayerResidence('cottage', variables), true);

assert.equal(setup.purchasePlayerResidence(variables.player, 'residential_apartment', 'cash', variables).ok, false, 'the obsolete 10,000-dollar purchase is blocked');
assert.equal(setup.canSellPlayerResidence('residential_apartment', variables).ok, false, 'a rented apartment cannot be sold');
assert.equal(setup.sellPlayerResidence(variables.player, 'residential_apartment', variables).ok, false);
assert.equal(setup.purchasePlayerResidence(variables.player, 'unknown', 'cash', variables).source, 'native', 'unrelated Vice residences keep their original API');

const insufficient = api.buy('penthouse', { ...variables, player: { money: 1000 }, playerHomes: { ownedById: {}, primaryResidenceId: null } });
assert.equal(insufficient.ok, false);

console.log('Housing catalog and residence integration tests passed.');
