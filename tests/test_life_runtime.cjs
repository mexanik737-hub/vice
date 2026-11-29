const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('upstream/modules/player-life.js', 'utf8');

function gameAt(date, money = 1000) {
  const state = {
    passage: 'Start',
    variables: {
      dateTime: { year: date[0], month: date[1], day: date[2], hours: date[3], minutes: date[4] },
      player: {
        money,
        info: { id: 1, age: 30, currentLocation: 'ResidentialArea', reputation: { value: 0 } },
        status: { energy: { value: 100 } },
        attributes: { charisma: { value: 50 } },
        characterEvents: { isEventRegistered: (id, name) => id === 2 && name === 'knows you' },
        gender: () => 'Male',
      },
      Characters: [{ info: { id: 2, age: 24, firstName: 'Анна', characterWork: 'Student' }, gender: () => 'Female' }],
      playerRental: { residenceId: 'residential_apartment', rent: 50000, paidThrough: '2026-03', nextPaymentAt: '2026-04-01T09:00', status: 'active' },
      playerHousing: { primaryResidenceId: 'residential_apartment', ownedById: { residential_apartment: { id: 'residential_apartment' } } },
    },
  };
  const document = { body: {}, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
  class MockObserver { observe() {} }
  const setup = { requestPlayerNpcHomeVisit: () => ({ ok: true, minutes: 0 }), calculatePhoneInviteChance: () => 60 };
  const window = {
    SugarCube: { State: state, setup, Engine: { play() {} } },
    setup,
    getQuestState: () => 'active',
    completeTaskByQuestID() {},
  };
  const context = { window, document, MutationObserver: MockObserver, requestAnimationFrame() {}, console, Math, Date, Number, String, Object, Array, Set };
  vm.runInNewContext(source, context, { filename: 'player-life.js' });
  return { api: setup.playerLife, state: state.variables, setup };
}

{
  const { api, state } = gameAt([2026, 3, 1, 9, 0]);
  assert.equal(api.jobs(state).some(job => job.available), false, 'employment center is closed on Sunday');
  state.dateTime = { year: 2026, month: 3, day: 2, hours: 10, minutes: 0 };
  assert.equal(api.jobs(state).find(job => job.id === 'cleaner').available, true);
  assert.equal(api.hire('cleaner', state), true);
  state.dateTime = { year: 2026, month: 3, day: 3, hours: 8, minutes: 30 };
  api.sync(state);
  assert.equal(api.startShift(state, 'Diner'), false, 'shift cannot start from another workplace');
  state.player.status.energy.value = 23;
  assert.equal(api.startShift(state, 'ResidentialArea'), false, 'shift is blocked when energy cannot cover its full duration');
  state.player.status.energy.value = 100;
  assert.equal(api.startShift(state, 'ResidentialArea'), true);
  assert.equal(api.claimShift(state), true);
  state.dateTime = { year: 2026, month: 3, day: 3, hours: 16, minutes: 30 };
  state.player.status.energy.value = 76;
  assert.equal(api.completeShift(state), true);
  assert.equal(state.playerLife.quest.shifts, 1);
  state.dateTime = { year: 2026, month: 3, day: 4, hours: 8, minutes: 30 };
  api.sync(state);
  assert.equal(api.startShift(state, 'ResidentialArea'), true);
  assert.equal(api.claimShift(state), true);
  state.dateTime = { year: 2026, month: 3, day: 4, hours: 16, minutes: 30 };
  state.player.status.energy.value = 52;
  assert.equal(api.completeShift(state), true);
  assert.equal(state.playerLife.quest.shifts, 2);
  assert.equal(state.playerLife.quest.rewarded, true);
  assert.equal(state.player.money, 6000);
}

{
  const { api, state } = gameAt([2026, 3, 1, 9, 0]);
  const groups = [
    ...Array.from({ length: 27 }, () => ['Female', 'student']), ['Male', 'student'], ['Male', 'student'], ['Male', 'student'],
    ...Array.from({ length: 5 }, () => ['Female', 'office']), ['Male', 'office'],
    ...Array.from({ length: 4 }, () => ['Female', 'shop']),
    ...Array.from({ length: 4 }, () => ['Female', 'service']),
    ...Array.from({ length: 4 }, () => ['Female', 'night']), ['Male', 'night'],
    ...Array.from({ length: 3 }, () => ['Female', 'freelance']),
    ...Array.from({ length: 2 }, () => ['Female', 'home']),
    ...Array.from({ length: 2 }, () => ['Female', 'prostitute']),
    ...Array.from({ length: 3 }, () => ['Female', 'criminal']), ['Male', 'criminal'],
  ];
  state.Characters = groups.map(([gender, lifeRole], index) => ({
    info: { id: index + 10, age: { value: 25 }, lifeRole, secondName: 'Смирнов' },
    gender: () => gender,
    body: { fat: { value: 0 }, penisSize: { value: 0 }, breastSize: { value: 0 }, buttSize: { value: 0 } },
    status: { energy: { value: 0 }, health: { value: 0 }, horny: { value: 0 }, aggression: { value: 0 }, potency: { value: 0, _value: 0, _max: 3 } },
    attributes: Object.fromEntries(['speech', 'strength', 'vitality', 'endurance', 'dexterity', 'defense', 'sexStamina'].map(key => [key, { value: 0 }])),
    sexExperience: { oralSkill: { value: 0 }, vaginalSkill: { value: 0 }, analSkill: { value: 0 } },
  }));
  assert.equal(api.configureRoster(state), true, 'roster generator enforces 60 adults and the 54/6 split');
  assert.equal(state.playerLife.rosterSummary.total, 60);
  assert.equal(state.playerLife.rosterSummary.genders.Male, 6);
  assert.equal(state.playerLife.rosterSummary.genders.Female, 54);
  assert.ok(state.Characters.filter(npc => npc.gender() === 'Female').every(npc => npc.body.breastSize.value >= 1 && npc.body.breastSize.value <= 6 && npc.body.buttSize.value >= 1 && npc.body.buttSize.value <= 6));
  assert.ok(state.Characters.filter(npc => npc.gender() === 'Male').every(npc => npc.body.penisSize.value >= 5 && npc.body.penisSize.value <= 25));
}

{
  const { api, state } = gameAt([2026, 3, 6, 20, 0]);
  state.Characters = ['ResidentialArea', 'ProtectedStoryLocation'].map((location, index) => ({
    info: { id: index + 10, age: 25, lifeRole: 'night', currentLocation: location, lifeProtectSchedule: index === 1 },
    gender: () => 'Female',
  }));
  api.configureRoster(state);
  api.sync(state);
  assert.equal(state.Characters[0].info.currentLocation, 'Nightclub_Entry', 'generated NPCs follow their role schedule');
  assert.equal(state.Characters[1].info.currentLocation, 'ProtectedStoryLocation', 'protected story NPCs keep their original location');
}

{
  const { api, state } = gameAt([2026, 3, 2, 9, 0]);
  state.player.characterEvents.isEventRegistered = () => false;
  assert.equal(api.hire('cleaner', state), true);
  const contract = state.playerLife.contracts[0];
  contract.completedDates = [];
  for (let day = 3; day <= 31; day++) {
    const weekday = new Date(Date.UTC(2026, 2, day)).getUTCDay();
    if (weekday >= 1 && weekday <= 5) contract.completedDates.push(`2026-03-${String(day).padStart(2, '0')}`);
  }
  state.dateTime = { year: 2026, month: 3, day: 31, hours: 20, minutes: 0 };
  api.sync(state);
  assert.equal(state.player.money, 49387, 'month-end payroll reflects the employed calendar days');
  assert.equal(state.playerLife.moneyJournal.at(-1).type, 'salary');
  assert.equal(state.playerLife.moneyJournal.at(-1).amount, 48387);
}

{
  const { api, state } = gameAt([2026, 3, 30, 10, 0], 90000);
  state.playerHomes = { revision: 1, primaryResidenceId: 'studio', ownedById: { studio: { id: 'studio', paidPrice: 2000000 } } };
  api.sync(state);
  state.dateTime = { year: 2026, month: 4, day: 1, hours: 9, minutes: 0 };
  api.sync(state);
  assert.equal(state.playerRental.status, 'ended', 'choosing an owned home prevents the next monthly rent charge');
  assert.equal(state.player.money, 90000, 'the next rent date does not deduct money after choosing owned housing');
  assert.equal(state.playerHousing.ownedById.residential_apartment, undefined, 'the rented apartment is removed after the paid month ends');
  assert.equal(api.hasHome(state), true, 'the selected owned home remains a valid residence');
  assert.equal(api.rentAgain(state), true, 'the player can choose to rent again later');
  assert.equal(state.playerHomes.primaryResidenceId, null, 'renting again switches away from the owned home');
  assert.equal(state.playerRental.status, 'active');
}

{
  const { api, state } = gameAt([2026, 4, 2, 10, 0], 0);
  state.playerRental.status = 'overdue';
  state.playerRental.graceEndsAt = Date.UTC(2026, 3, 4, 9, 0) / 60000;
  state.playerHomes = { revision: 1, primaryResidenceId: 'cottage', ownedById: { cottage: { id: 'cottage', paidPrice: 2500000 } } };
  state.player.info.currentLocation = 'VillaBedroom';
  api.sync(state);
  state.dateTime = { year: 2026, month: 4, day: 5, hours: 10, minutes: 0 };
  api.sync(state);
  assert.equal(state.playerRental.status, 'ended', 'unpaid rent cannot evict the player from a selected owned home');
  assert.equal(state.player.info.currentLocation, 'VillaBedroom');
  assert.equal(api.hasHome(state), true);
}

{
  const { api, state } = gameAt([2026, 3, 1, 9, 0]);
  state.player.status.potency = { value: 0, max: 3 };
  state.player.attributes.sexStamina = { value: 3 };
  state.Characters = [{
    info: { id: 20, age: 25 }, gender: () => 'Female',
    status: { potency: { value: 0, max: 4 } }, attributes: { sexStamina: { value: 4 } },
  }];
  api.sync(state);
  state.dateTime = { year: 2026, month: 3, day: 1, hours: 9, minutes: 29 };
  api.sync(state);
  assert.equal(state.player.status.potency.value, 0, 'stamina does not recover before 30 game minutes');
  state.dateTime.minutes = 30;
  api.sync(state);
  assert.equal(state.player.status.potency.value, 1);
  assert.equal(state.Characters[0].status.potency.value, 1, 'NPC stamina also recovers every 30 game minutes');
  state.dateTime = { year: 2026, month: 3, day: 1, hours: 12, minutes: 0 };
  api.sync(state);
  assert.equal(state.player.status.potency.value, 3, 'player stamina is capped at its current level');
  assert.equal(state.Characters[0].status.potency.value, 4, 'NPC stamina is capped at its current level');
}

{
  const { api, state, setup } = gameAt([2026, 3, 1, 9, 0]);
  api.sync(state);
  state.dateTime = { year: 2026, month: 4, day: 1, hours: 9, minutes: 0 };
  api.sync(state);
  assert.equal(state.playerRental.status, 'overdue');
  assert.equal(state.playerRental.graceEndsAt, Date.UTC(2026, 3, 4, 9, 0) / 60000);
  state.dateTime = { year: 2026, month: 4, day: 4, hours: 9, minutes: 0 };
  api.sync(state);
  assert.equal(state.playerRental.status, 'evicted');
  assert.equal(state.player.info.currentLocation, 'TemporaryHousing');
  assert.equal(setup.requestPlayerNpcHomeVisit({}).ok, false);
  assert.equal(setup.calculatePhoneInviteChance({}, {}), 0);
}

console.log('Employment shifts and rent clock tests passed.');
