(() => {
  'use strict';

  const HOMES = Object.freeze([
    Object.freeze({ id: 'studio', name: 'Студия', district: 'Город', price: 2000000, entryLocation: 'ResidentialArea', bedroomLocation: 'Bedroom_Apartments', interiorLocations: Object.freeze(['Bedroom_Apartments', 'LivingRoom_Apartments']) }),
    Object.freeze({ id: 'one_bedroom', name: 'Однокомнатная квартира', district: 'Город', price: 3500000, entryLocation: 'ResidentialArea', bedroomLocation: 'Bedroom_Apartments', interiorLocations: Object.freeze(['Bedroom_Apartments', 'LivingRoom_Apartments']) }),
    Object.freeze({ id: 'two_bedroom', name: 'Двухкомнатная квартира', district: 'Город', price: 6000000, entryLocation: 'ResidentialArea', bedroomLocation: 'Bedroom_Apartments', interiorLocations: Object.freeze(['Bedroom_Apartments', 'LivingRoom_Apartments']) }),
    Object.freeze({ id: 'penthouse', name: 'Пентхаус', district: 'Город', price: 12000000, entryLocation: 'ResidentialArea', bedroomLocation: 'Bedroom_Apartments', interiorLocations: Object.freeze(['Bedroom_Apartments', 'LivingRoom_Apartments']) }),
    Object.freeze({ id: 'cottage', name: 'Коттедж', district: 'Пригород', price: 2500000, entryLocation: 'Villa', bedroomLocation: 'VillaBedroom', interiorLocations: Object.freeze(['Villa', 'VillaBedroom']) }),
    Object.freeze({ id: 'country_house', name: 'Загородный дом', district: 'Пригород', price: 4500000, entryLocation: 'Villa', bedroomLocation: 'VillaBedroom', interiorLocations: Object.freeze(['Villa', 'VillaBedroom']) }),
    Object.freeze({ id: 'estate', name: 'Большой загородный дом', district: 'Пригород', price: 8000000, entryLocation: 'Villa', bedroomLocation: 'VillaBedroom', interiorLocations: Object.freeze(['Villa', 'VillaBedroom']) }),
  ]);
  const HOME_BY_ID = new Map(HOMES.map(home => [home.id, home]));

  function state() {
    return window.SugarCube?.State?.variables || window.State?.variables || null;
  }

  function playerHomes(variables) {
    if (!variables.playerHomes || typeof variables.playerHomes !== 'object' || Array.isArray(variables.playerHomes)) {
      variables.playerHomes = { revision: 1, primaryResidenceId: null, ownedById: {} };
    }
    const homes = variables.playerHomes;
    if (!homes.ownedById || typeof homes.ownedById !== 'object' || Array.isArray(homes.ownedById)) homes.ownedById = {};
    if (!HOME_BY_ID.has(homes.primaryResidenceId) || !homes.ownedById[homes.primaryResidenceId]) homes.primaryResidenceId = null;
    return homes;
  }

  function minuteAt(variables) {
    const date = variables?.dateTime;
    if (!date) return 0;
    const value = (publicName, privateName, fallback) => Number.isFinite(date[publicName]) ? date[publicName] : Number.isFinite(date[privateName]) ? date[privateName] : fallback;
    return Math.floor(Date.UTC(value('year', '_year', 2026), value('month', '_month', 3) - 1, value('day', '_day', 1), value('hours', '_hours', 9), value('minutes', '_minutes', 0)) / 60000);
  }

  function owned(homeId, variables = state()) {
    return !!HOME_BY_ID.get(homeId) && !!playerHomes(variables).ownedById[homeId];
  }

  function getPrimary(variables = state()) {
    const homes = playerHomes(variables);
    return HOME_BY_ID.get(homes.primaryResidenceId) || null;
  }

  function getCatalog(variables = state()) {
    const homes = playerHomes(variables);
    return HOMES.map(home => ({ ...home, interiorLocations: [...home.interiorLocations], owned: !!homes.ownedById[home.id], primary: homes.primaryResidenceId === home.id }));
  }

  function buy(homeId, variables = state()) {
    const home = HOME_BY_ID.get(homeId);
    const player = variables?.player;
    if (!home || !player) return { ok: false, message: 'Это жильё сейчас недоступно.' };
    const homes = playerHomes(variables);
    if (homes.ownedById[homeId]) return { ok: false, message: 'Это жильё уже принадлежит вам.' };
    const money = Number(player.money || 0);
    if (money < home.price) return { ok: false, message: `Для покупки нужно ${home.price.toLocaleString('ru-RU')} ₽.` };

    const acquiredAt = minuteAt(variables);
    player.money = money - home.price;
    homes.ownedById[homeId] = { id: homeId, acquiredAt, paidPrice: home.price };
    if (variables.playerLife && Array.isArray(variables.playerLife.moneyJournal)) {
      variables.playerLife.moneyJournal.push({ at: acquiredAt, type: 'residence', amount: -home.price, residenceId: homeId });
    }
    return { ok: true, message: `Куплено: ${home.name}.`, home };
  }

  function select(homeId, variables = state()) {
    if (!owned(homeId, variables)) return { ok: false, message: 'Сначала купите это жильё.' };
    playerHomes(variables).primaryResidenceId = homeId;
    return { ok: true, message: 'Вы выбрали новое место проживания.', home: HOME_BY_ID.get(homeId) };
  }

  function install() {
    const sugar = window.SugarCube;
    const setup = window.setup || sugar?.setup;
    if (!setup || !sugar?.State) return false;
    if (setup.playerHousingCatalog?.__viceburgVersion === 1) return true;

    const originalBedroom = setup.getPlayerResidenceBedroom;
    const originalOwns = setup.ownsPlayerResidence;
    const originalSetPrimary = setup.setPrimaryPlayerResidence;
    const originalIsLocationHome = setup.isLocationInPlayerHome;
    const originalIsNpcHome = setup.isNpcAtPlayerHome;
    const originalPurchase = setup.purchasePlayerResidence;
    const originalCanSell = setup.canSellPlayerResidence;
    const originalSell = setup.sellPlayerResidence;

    const api = {
      __viceburgVersion: 1,
      catalog: HOMES,
      getCatalog,
      getPrimary,
      owned,
      buy,
      select,
      hasHome: (variables = state()) => typeof setup.playerLife?.hasHome === 'function' ? setup.playerLife.hasHome(variables) : !!getPrimary(variables),
      bedroom: (variables = state()) => getPrimary(variables)?.bedroomLocation || null,
      isLocationInHome: (location, variables = state()) => !!getPrimary(variables)?.interiorLocations.includes(location),
    };
    setup.playerHousingCatalog = api;

    setup.getPlayerResidenceBedroom = function (homeId, ...args) {
      const variables = args[0] || state();
      const residence = HOME_BY_ID.get(homeId) || (homeId == null ? getPrimary(variables) : null);
      if (residence && (homeId == null || owned(residence.id, variables))) return residence.bedroomLocation;
      return typeof originalBedroom === 'function' ? originalBedroom.call(this, homeId, ...args) : null;
    };
    if (typeof originalOwns === 'function') {
      setup.ownsPlayerResidence = function (homeId, ...args) {
        if (HOME_BY_ID.has(homeId)) return owned(homeId, args[0] || state());
        return originalOwns.call(this, homeId, ...args);
      };
    }
    if (typeof originalSetPrimary === 'function') {
      setup.setPrimaryPlayerResidence = function (homeId, ...args) {
        if (HOME_BY_ID.has(homeId)) return select(homeId, args[0] || state()).ok;
        const result = originalSetPrimary.call(this, homeId, ...args);
        if (result) playerHomes(args[0] || state()).primaryResidenceId = null;
        return result;
      };
    }
    if (typeof originalIsLocationHome === 'function') {
      setup.isLocationInPlayerHome = function (location, ...args) {
        const current = getPrimary(args[0] || state());
        if (current) return current.interiorLocations.includes(location);
        return originalIsLocationHome.call(this, location, ...args);
      };
    }
    if (typeof originalIsNpcHome === 'function') {
      setup.isNpcAtPlayerHome = function (npc, ...args) {
        const current = getPrimary(args[0] || state());
        if (current) return current.interiorLocations.includes(npc?.info?.currentLocation);
        return originalIsNpcHome.call(this, npc, ...args);
      };
    }
    if (typeof originalPurchase === 'function') {
      setup.purchasePlayerResidence = function (player, homeId, ...args) {
        if (HOME_BY_ID.has(homeId)) return buy(homeId, args[1] || state());
        if (homeId === 'residential_apartment') return { ok: false, reason: 'Квартиру можно снять через экран «Работа и жильё».' };
        return originalPurchase.call(this, player, homeId, ...args);
      };
    }
    if (typeof originalCanSell === 'function') {
      setup.canSellPlayerResidence = function (homeId, ...args) {
        const variables = args[0] || state();
        if (homeId === 'residential_apartment' && ['active', 'overdue'].includes(variables?.playerRental?.status)) {
          return { ok: false, reason: 'Съёмную квартиру нельзя продать.' };
        }
        return originalCanSell.call(this, homeId, ...args);
      };
    }
    if (typeof originalSell === 'function') {
      setup.sellPlayerResidence = function (player, homeId, ...args) {
        const variables = args.find(value => value?.playerRental) || state();
        if (HOME_BY_ID.has(homeId)) return { ok: false, reason: 'Продажа этого жилья пока недоступна.' };
        if (homeId === 'residential_apartment' && ['active', 'overdue'].includes(variables?.playerRental?.status)) {
          return { ok: false, reason: 'Съёмную квартиру нельзя продать.' };
        }
        return originalSell.call(this, player, homeId, ...args);
      };
    }
    return true;
  }

  install();
  document.addEventListener(':storyready', install, { once: true });
})();
