(() => {
  'use strict';

  const CARS = Object.freeze([
    Object.freeze({ id: 'hatchback', name: 'Подержанный хэтчбек', price: 800000, image: 'Media/Vehicles/hatchback.jpg', minutes: Object.freeze({ district: 10, city: 15, suburb: 30 }) }),
    Object.freeze({ id: 'sedan', name: 'Седан', price: 2000000, image: 'Media/Vehicles/sedan.jpg', minutes: Object.freeze({ district: 8, city: 12, suburb: 25 }) }),
    Object.freeze({ id: 'suv', name: 'Внедорожник', price: 3500000, image: 'Media/Vehicles/suv.jpg', minutes: Object.freeze({ district: 10, city: 15, suburb: 20 }) }),
  ]);

  const DISTRICT_BY_LOCATION = Object.freeze({
    ResidentialArea: 'residential', Oak_Street: 'residential', OakStreet_Neighborhood: 'residential',
    Player_Bedroom_PHome: 'residential', Living_Room_PHome: 'residential', Bedroom_Apartments: 'residential', LivingRoom_Apartments: 'residential',
    Campus: 'education', College: 'education', University: 'education',
    Business_District: 'trade', Mall: 'trade', Diner: 'trade', Cafe: 'trade', Restaurant: 'trade', CarDealership: 'trade', EmploymentCenter: 'trade', RealEstate: 'trade', Bank: 'trade', Pharmacy: 'trade', ClothingStore: 'trade',
    Downtown: 'central', Port: 'central', Harbor: 'central', SR_SkidRow: 'central', SkidRow: 'central',
    EntertainmentDistrict: 'nightlife', RedLightDistrict: 'nightlife', Nightclub_Entry: 'nightlife', Nightclub: 'nightlife', Brothel: 'nightlife',
    Villa: 'suburb', Suburb: 'suburb', CountryHouse: 'suburb', Estate: 'suburb',
  });
  const MODEL_BY_ID = new Map(CARS.map(car => [car.id, car]));

  function currentState() {
    return window.SugarCube?.State?.variables || window.State?.variables || null;
  }

  function getTransport(variables) {
    if (!variables || typeof variables !== 'object') return null;
    if (!variables.playerLife || typeof variables.playerLife !== 'object') variables.playerLife = {};
    let transport = variables.playerLife.transport;
    if (!transport || typeof transport !== 'object' || Array.isArray(transport)) {
      transport = variables.playerLife.transport = { ownedCarIds: [], activeCarId: null, lastCarNotice: '' };
    }
    if (!Array.isArray(transport.ownedCarIds)) transport.ownedCarIds = [];
    if (typeof transport.lastCarNotice !== 'string') transport.lastCarNotice = '';

    const legacyOwned = Array.isArray(variables.playercars) ? variables.playercars : [];
    const legacyIds = new Set();
    for (const oldName of legacyOwned) {
      const name = String(oldName).toLowerCase();
      if (/compact|hatchback/.test(name)) legacyIds.add('hatchback');
      else if (/sedan|wagon/.test(name)) legacyIds.add('sedan');
      else if (/suv|pickup|supercar|sports|muscle|convertible|luxury|electric/.test(name)) legacyIds.add('suv');
    }
    for (const car of CARS) {
      if ((legacyOwned.includes(car.name) || legacyIds.has(car.id)) && !transport.ownedCarIds.includes(car.id)) {
        transport.ownedCarIds.push(car.id);
        if (!legacyOwned.includes(car.name)) transport.lastCarNotice = `Машина из старого сохранения перенесена в новый автопарк: «${car.name}».`;
      }
    }
    transport.ownedCarIds = [...new Set(transport.ownedCarIds.filter(id => MODEL_BY_ID.has(id)))];
    if (!transport.ownedCarIds.includes(transport.activeCarId)) transport.activeCarId = transport.ownedCarIds[0] || null;
    return transport;
  }

  function activeCar(variables) {
    const transport = getTransport(variables);
    return transport ? MODEL_BY_ID.get(transport.activeCarId) || null : null;
  }

  function getCars(variables) {
    const transport = getTransport(variables);
    return CARS.map(car => ({ ...car, minutes: { ...car.minutes }, owned: !!transport?.ownedCarIds.includes(car.id), active: transport?.activeCarId === car.id }));
  }

  function buyCar(id, variables) {
    const transport = getTransport(variables);
    const car = MODEL_BY_ID.get(id);
    const fail = message => ({ ok: false, minutes: 0, message, startsLanaQuest: false });
    if (!transport || !car || !variables.player) return fail('Не удалось оформить покупку.');
    if (transport.ownedCarIds.includes(car.id)) return fail('Эта машина уже есть в гараже.');
    const money = Number(variables.player.money);
    if (!Number.isFinite(money) || money < car.price) return fail(`Для покупки нужно ${car.price.toLocaleString('ru-RU')} ₽.`);

    variables.player.money = money - car.price;
    transport.ownedCarIds.push(car.id);
    variables.playercars = Array.isArray(variables.playercars) ? variables.playercars : [];
    if (!variables.playercars.includes(car.name)) variables.playercars.push(car.name);
    if (!transport.activeCarId) transport.activeCarId = car.id;
    transport.lastCarNotice = `Куплен автомобиль «${car.name}» за ${car.price.toLocaleString('ru-RU')} ₽.`;
    variables.playerLife.moneyJournal = Array.isArray(variables.playerLife.moneyJournal) ? variables.playerLife.moneyJournal : [];
    variables.playerLife.moneyJournal.push({ at: readMinute(variables), type: 'vehicle', amount: -car.price, vehicleId: car.id });
    return { ok: true, minutes: 15, message: transport.lastCarNotice, startsLanaQuest: car.id === 'suv' };
  }

  function selectCar(id, variables) {
    const transport = getTransport(variables);
    if (!transport || !MODEL_BY_ID.has(id) || !transport.ownedCarIds.includes(id)) return false;
    transport.activeCarId = id;
    transport.lastCarNotice = `Для поездок выбран автомобиль «${MODEL_BY_ID.get(id).name}».`;
    return true;
  }

  function hasCar(id, variables) {
    return !!getTransport(variables)?.ownedCarIds.includes(id);
  }

  function districtOf(location) {
    if (typeof location !== 'string') return null;
    if (DISTRICT_BY_LOCATION[location]) return DISTRICT_BY_LOCATION[location];
    if (/^(Player_|Living_|Bedroom_|Kitchen_|Bathroom_).*PHome/.test(location) || /Apartment/.test(location)) return 'residential';
    if (/^(Villa|Suburb|Country|Estate|Outskirts)/i.test(location)) return 'suburb';
    return null;
  }

  function routeBand(from, to) {
    if (from === to) return 'same';
    const fromDistrict = districtOf(from);
    const toDistrict = districtOf(to);
    if (fromDistrict && fromDistrict === toDistrict) return 'district';
    if (fromDistrict === 'suburb' || toDistrict === 'suburb') return 'suburb';
    return 'city';
  }

  function travelMinutes(from, to, mode, variables) {
    const band = routeBand(from, to);
    if (band === 'same') return 0;
    const car = mode === 'car' ? activeCar(variables || currentState()) : null;
    if (car) return band === 'district' ? car.minutes.district : band === 'suburb' ? car.minutes.suburb : car.minutes.city;
    return band === 'district' ? 15 : band === 'suburb' ? 60 : 30;
  }

  function readMinute(variables) {
    const dt = variables?.dateTime;
    if (!dt) return 0;
    const value = (publicName, privateName, fallback) => Number.isFinite(dt[publicName]) ? dt[publicName] : Number.isFinite(dt[privateName]) ? dt[privateName] : fallback;
    return Math.floor(Date.UTC(value('year', '_year', 2026), value('month', '_month', 3) - 1, value('day', '_day', 1), value('hours', '_hours', 9), value('minutes', '_minutes', 0)) / 60000);
  }

  function install() {
    const setup = window.setup || window.SugarCube?.setup;
    if (!setup) return false;
    if (setup.playerTravel?.__viceburgVersion === 1) return true;

    const originalPurchase = setup.purchaseCar;
    const originalRide = setup.getOwnedCarRide;
    const originalOfferRideChance = setup.offerRideChance;
    const api = {
      __viceburgVersion: 1,
      catalog: CARS,
      activeCar: (variables = currentState()) => activeCar(variables),
      getCars: (variables = currentState()) => getCars(variables),
      buyCar: (id, variables = currentState()) => buyCar(id, variables),
      selectCar: (id, variables = currentState()) => selectCar(id, variables),
      hasCar: (id, variables = currentState()) => hasCar(id, variables),
      travelMinutes: (from, to, mode, variables = currentState()) => travelMinutes(from, to, mode, variables),
      normalizeMode: (mode, variables = currentState()) => mode === 'car' && activeCar(variables) ? 'car' : 'walk',
    };
    setup.playerTravel = api;
    setup.carCatalog = CARS;
    setup.purchaseCar = function (id, variables = currentState()) {
      if (MODEL_BY_ID.has(id)) return buyCar(id, variables);
      return typeof originalPurchase === 'function' ? originalPurchase.call(this, id, variables) : { ok: false, message: 'Эта модель недоступна.', startsLanaQuest: false };
    };
    setup.getOwnedCarRide = function (ownedCars) {
      const vars = currentState();
      const car = activeCar(vars) || CARS.find(item => Array.isArray(ownedCars) && ownedCars.includes(item.name));
      if (car) return { name: car.name, baseChance: 0, friendship: 0 };
      return typeof originalRide === 'function' ? originalRide.call(this, ownedCars) : { name: 'Автомобиль', baseChance: 0, friendship: 0 };
    };
    if (typeof originalOfferRideChance === 'function') {
      setup.offerRideChance = function (npc, player) {
        if (!activeCar(currentState())) return originalOfferRideChance.call(this, npc, player);
        const relationship = player?.getRelationship?.(npc?.info?.id, false);
        const friendship = Number(relationship?.metrics?.friendship) || 0;
        return Math.max(0, Math.min(100, 10 + Math.round(friendship / 2)));
      };
    }
    return true;
  }

  install();
  document.addEventListener(':storyready', install, { once: true });
  document.addEventListener(':passagedisplay', install);
})();
