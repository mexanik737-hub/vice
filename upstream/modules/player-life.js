(() => {
  'use strict';

  const DAY = 24 * 60;
  const MINUTE_MS = 60 * 1000;
  const JOBS = [
    { id: 'cleaner', title: 'Дворник', salary: 50000, days: [1, 2, 3, 4, 5], start: 8, hours: 8, place: 'ResidentialArea', passages: ['ResidentialArea', 'Oak_Street', 'OakStreet_Neighborhood'], schedule: 'Пн–пт, 08:00–16:00' },
    { id: 'diner_worker', title: 'Работник закусочной', salary: 55000, chooseDays: true, starts: [10, 16], hours: 6, place: 'Diner', passages: ['Diner'], schedule: '5 смен в неделю, дневная или вечерняя' },
    { id: 'seller', title: 'Продавец', salary: 55000, days: [1, 2, 3, 4, 5], start: 10, hours: 8, place: 'Mall', passages: ['Mall'], schedule: 'Пн–пт, 10:00–18:00' },
    { id: 'junior_office', title: 'Младший офисный работник', salary: 90000, days: [1, 2, 3, 4, 5], start: 9, hours: 8, place: 'Business_District', passages: ['Business_District'], schedule: 'Пн–пт, 09:00–17:00' },
    { id: 'club_worker', title: 'Работник клуба', salary: 75000, days: [4, 5, 6, 0], start: 18, hours: 6, place: 'Nightclub_Entry', passages: ['Nightclub_Entry'], schedule: 'Чт–вс, 18:00–00:00' },
    { id: 'office_specialist', title: 'Офисный специалист', salary: 130000, days: [1, 2, 3, 4, 5], start: 9, hours: 8, place: 'Business_District', passages: ['Business_District'], schedule: 'Пн–пт, 09:00–17:00' },
    { id: 'club_admin', title: 'Администратор клуба', salary: 105000, days: [4, 5, 6, 0], start: 18, hours: 6, place: 'Nightclub_Entry', passages: ['Nightclub_Entry'], schedule: 'Чт–вс, 18:00–00:00' },
  ];
  const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const ROLE_RANGES = {
    student: { charisma: [35, 65], aggression: [15, 45], reputation: [-10, 10], combat: [20, 45], experience: [0, 8] },
    office: { charisma: [35, 75], aggression: [5, 35], reputation: [-5, 20], combat: [15, 40], experience: [1, 25] },
    shop: { charisma: [30, 65], aggression: [15, 45], reputation: [-5, 10], combat: [20, 45], experience: [0, 20] },
    service: { charisma: [30, 65], aggression: [15, 55], reputation: [-5, 10], combat: [20, 50], experience: [0, 20] },
    night: { charisma: [45, 80], aggression: [15, 55], reputation: [0, 20], combat: [25, 55], experience: [5, 40] },
    freelance: { charisma: [40, 80], aggression: [5, 40], reputation: [0, 20], combat: [15, 40], experience: [0, 25] },
    home: { charisma: [25, 65], aggression: [10, 50], reputation: [-10, 10], combat: [15, 45], experience: [0, 20] },
    prostitute: { charisma: [35, 75], aggression: [10, 50], reputation: [-10, 10], combat: [15, 45], experience: [20, 80] },
    criminal: { charisma: [30, 75], aggression: [45, 85], reputation: [-30, 0], combat: [40, 80], experience: [0, 40] },
  };
  const SIZE_WEIGHTS = [0.05, 0.12, 0.25, 0.30, 0.18, 0.10];

  function readDateTime(variables) {
    const dt = variables && variables.dateTime;
    if (!dt) return null;
    const get = (publicName, privateName, fallback) => Number.isFinite(dt[publicName]) ? dt[publicName] : Number.isFinite(dt[privateName]) ? dt[privateName] : fallback;
    return {
      year: get('year', '_year', 2026),
      month: get('month', '_month', 3),
      day: get('day', '_day', 1),
      hour: get('hours', '_hours', 9),
      minute: get('minutes', '_minutes', 0),
    };
  }

  function minuteAt(date) {
    return Math.floor(Date.UTC(date.year, date.month - 1, date.day, date.hour, date.minute) / MINUTE_MS);
  }

  function dateParts(minute) {
    const date = new Date(minute * MINUTE_MS);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour: date.getUTCHours(), minute: date.getUTCMinutes(), weekday: date.getUTCDay() };
  }

  function dateKey(minute) {
    const p = dateParts(minute);
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  }

  function monthKey(minute) {
    const p = dateParts(minute);
    return `${p.year}-${String(p.month).padStart(2, '0')}`;
  }

  function monthDays(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function shiftStartForDate(contract, dateMinute) {
    const p = dateParts(dateMinute);
    if (!contract.scheduleDays.includes(p.weekday)) return null;
    const hour = contract.startHour;
    return Math.floor(dateMinute / DAY) * DAY + hour * 60;
  }

  function createLife(variables) {
    const current = minuteAt(readDateTime(variables) || { year: 2026, month: 3, day: 1, hour: 9, minute: 0 });
    if (!variables.playerLife || typeof variables.playerLife !== 'object') {
      variables.playerLife = {
        version: 1,
        lastProcessedAt: current,
        lastStaminaAt: current,
        contracts: [],
        rent: { lastDueMonth: '2026-03', evictedAt: null },
        paidMonths: [],
        moneyJournal: [],
        notices: [],
        missedShifts: [],
        quest: { met: false, shifts: 0, rewarded: false },
        pendingShift: null,
        lastShiftMessage: '',
      };
    }
    const life = variables.playerLife;
    life.version = 1;
    for (const key of ['contracts', 'paidMonths', 'moneyJournal', 'notices', 'missedShifts']) if (!Array.isArray(life[key])) life[key] = [];
    if (!life.rent || typeof life.rent !== 'object') life.rent = { lastDueMonth: '2026-03', evictedAt: null };
    if (!life.quest || typeof life.quest !== 'object') life.quest = { met: false, shifts: 0, rewarded: false };
    if (!Number.isFinite(life.lastProcessedAt)) life.lastProcessedAt = current;
    if (!Number.isFinite(life.lastStaminaAt)) life.lastStaminaAt = current;
    return life;
  }

  function currentContract(life) {
    for (let i = life.contracts.length - 1; i >= 0; i--) if (life.contracts[i].endedAt == null) return life.contracts[i];
    return null;
  }

  function addNotice(life, text) {
    life.notices.push(String(text));
    if (life.notices.length > 8) life.notices.splice(0, life.notices.length - 8);
  }

  function totalCompleted(life, jobId) {
    return life.contracts.filter(contract => !jobId || contract.jobId === jobId)
      .reduce((sum, contract) => sum + (Array.isArray(contract.completedDates) ? contract.completedDates.length : 0), 0);
  }

  function hasNightWorkerContact(variables) {
    const player = variables.player;
    const characters = Array.isArray(variables.Characters) ? variables.Characters : [];
    return characters.some(npc => {
      const role = `${npc?.info?.characterWork || ''} ${npc?.info?.lifeRole || ''}`.toLowerCase();
      const nightRole = /bartender|stripper|nightclub|club|dj|night worker|night/.test(role);
      const gender = typeof npc?.gender === 'function' ? npc.gender() : npc?.info?.gender;
      return nightRole && (gender === 'Male' || gender === 'Female') &&
        player?.characterEvents?.isEventRegistered?.(npc.info.id, 'knows you') === true;
    });
  }

  function jobRequirement(job, variables) {
    const life = createLife(variables);
    const completed = totalCompleted(life);
    if (job.id === 'junior_office' && (completed < 5 || charisma(variables) < 30)) {
      return completed < 5 ? `Нужно отработать ещё ${5 - completed} смен.` : 'Нужна харизма от 30.';
    }
    if (job.id === 'club_worker' && (getQuestStateSafe('first_steps') !== 'completed' || !hasNightWorkerContact(variables))) {
      return getQuestStateSafe('first_steps') !== 'completed' ? 'Сначала завершите квест «Первые шаги».' : 'Познакомьтесь с работником ночной сферы.';
    }
    if (job.id === 'office_specialist' && (totalCompleted(life, 'junior_office') < 20 || charisma(variables) < 50 || reputation(variables) < 10)) {
      return 'Нужно 20 смен младшим офисным работником, харизма 50 и репутация +10.';
    }
    if (job.id === 'club_admin' && (totalCompleted(life, 'club_worker') < 12 || reputation(variables) < 10)) {
      return 'Нужно 12 смен в клубе и репутация +10.';
    }
    return '';
  }

  function getQuestStateSafe(id) {
    try { return typeof window.getQuestState === 'function' ? window.getQuestState(id) : undefined; }
    catch (_) { return undefined; }
  }

  function charisma(variables) {
    const player = variables.player;
    return Number(player?.attributes?.charisma?.value ?? player?.attributes?.speech?.value ?? 0);
  }

  function reputation(variables) {
    const player = variables.player;
    const value = player?.info?.reputation;
    return Number(value?.value ?? value?.reputation ?? player?.attributes?.reputation?.value ?? 0);
  }

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function weightedSize() {
    let roll = Math.random();
    for (let i = 0; i < SIZE_WEIGHTS.length; i++) {
      roll -= SIZE_WEIGHTS[i];
      if (roll < 0) return i + 1;
    }
    return 6;
  }

  function setValue(metric, value) {
    if (!metric || typeof metric !== 'object') return;
    try { metric.value = value; } catch (_) { }
  }

  function setEndurance(character, value) {
    const attribute = character?.attributes?.sexStamina;
    setValue(attribute, value);
    const potency = character?.status?.potency;
    if (!potency) return;
    try {
      if (Number.isFinite(potency._max)) potency._max = value;
      else potency.max = value;
      if (Number.isFinite(potency._value)) potency._value = value;
      else potency.value = value;
    } catch (_) { }
  }

  function recoverSexStamina(character, intervals) {
    const potency = character?.status?.potency;
    const current = Number(potency?.value ?? potency?._value);
    const maximum = Number(character?.attributes?.sexStamina?.value ?? potency?.max ?? potency?._max);
    if (!potency || !Number.isFinite(current) || !Number.isFinite(maximum)) return;
    const next = Math.max(0, Math.min(maximum, current + intervals));
    try { potency.value = next; }
    catch (_) { if (Number.isFinite(potency._value)) potency._value = next; }
  }

  function recoverAllSexStamina(variables, life, now) {
    if (now < life.lastStaminaAt) { life.lastStaminaAt = now; return; }
    const intervals = Math.floor((now - life.lastStaminaAt) / 30);
    if (intervals < 1) return;
    life.lastStaminaAt += intervals * 30;
    recoverSexStamina(variables.player, intervals);
    for (const character of Array.isArray(variables.Characters) ? variables.Characters : []) {
      if (character !== variables.player) recoverSexStamina(character, intervals);
    }
  }

  function feminineSurname(surname) {
    const value = String(surname || '');
    if (/ов$/i.test(value)) return value.slice(0, -2) + 'ова';
    if (/ев$/i.test(value)) return value.slice(0, -2) + 'ева';
    if (/ёв$/i.test(value)) return value.slice(0, -2) + 'ёва';
    if (/ин$/i.test(value)) return value.slice(0, -2) + 'ина';
    if (/ын$/i.test(value)) return value.slice(0, -2) + 'ына';
    if (/ский$/i.test(value)) return value.slice(0, -4) + 'ская';
    if (/цкий$/i.test(value)) return value.slice(0, -4) + 'цкая';
    if (/[ая]$/i.test(value) || /енко$/i.test(value) || /ко$/i.test(value)) return value;
    return value;
  }

  function randomUnique(values, count, exclude = []) {
    const pool = values.filter(value => !exclude.includes(value));
    const chosen = [];
    while (pool.length && chosen.length < count) chosen.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return chosen;
  }

  function pickedDays(candidates, count) {
    const pool = candidates.slice();
    for (let index = pool.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [pool[index], pool[other]] = [pool[other], pool[index]];
    }
    return pool.slice(0, count).sort((a, b) => a - b);
  }

  function configureSchedule(info, role) {
    if (info.lifeSchedule) return;
    let schedule;
    if (role === 'student') schedule = { days: [1, 2, 3, 4, 5], start: 9, hours: 6, place: 'CollegeHall', sleepStart: 23, sleepEnd: 7 };
    else if (role === 'office') schedule = { days: [1, 2, 3, 4, 5], start: 9, hours: 9, place: 'Business_District', sleepStart: 23, sleepEnd: 7 };
    else if (role === 'shop') schedule = { days: pickedDays([1, 2, 3, 4, 5, 6], 5), start: 10, hours: 8, place: 'Mall', sleepStart: 23, sleepEnd: 7 };
    else if (role === 'service') schedule = { days: pickedDays([1, 2, 3, 4, 5, 6], 5), start: Math.random() < 0.5 ? 8 : 16, hours: 6, place: 'Diner', sleepStart: 23, sleepEnd: 7 };
    else if (role === 'night') schedule = { days: [3, 4, 5, 6], start: 18, hours: 6, place: 'Nightclub_Entry', sleepStart: 1, sleepEnd: 9 };
    else if (role === 'freelance') schedule = { days: pickedDays([1, 2, 3, 4, 5, 6], 4), start: 10, hours: 6, place: 'Library', sleepStart: 23, sleepEnd: 7 };
    else if (role === 'prostitute') schedule = { days: [3, 4, 5, 6], start: 18, hours: 8, place: 'BrothelHall_Pimp', sleepStart: 3, sleepEnd: 11 };
    else if (role === 'criminal') schedule = { days: [2, 4, 6], start: 20, hours: 8, place: 'GangHub', sleepStart: 5, sleepEnd: 13 };
    else schedule = { days: [], start: null, hours: 0, place: null, sleepStart: 23, sleepEnd: 7 };
    info.lifeSchedule = schedule;
    info.lifeLeisureSelections = {};
  }

  function passageExists(name) {
    try { return !!window.SugarCube?.Story?.has?.(name); }
    catch (_) { return false; }
  }

  function safePlace(name, fallback = 'Downtown') {
    return passageExists(name) ? name : passageExists(fallback) ? fallback : name;
  }

  function selectLeisure(npc, key, role, evening) {
    const info = npc.info;
    const saved = info.lifeLeisureSelections || (info.lifeLeisureSelections = {});
    if (saved[key]) return saved[key];
    const home = 'ResidentialArea';
    const choices = {
      student_day: [[home, 40], ['Park', 20], ['Library', 20], ['Diner', 20]],
      student_evening: [[home, 60], ['Park', 15], ['Diner', 10], ['Nightclub_Entry', 15]],
      office: [[home, 55], ['Park', 15], ['Diner', 15], ['Mall', 15]],
      shop: [[home, 45], ['Park', 20], ['Diner', 20], ['Mall', 15]],
      service: [[home, 45], ['Park', 20], ['Diner', 20], ['Mall', 15]],
      night: [[home, 50], ['Park', 10], ['Diner', 10], ['Nightclub_Entry', 30]],
      freelance: [[home, 40], ['Diner', 25], ['Library', 15], ['Park', 20]],
      home: [[home, 60], ['Park', 20], ['Mall', 10], ['Diner', 10]],
      prostitute: [[home, 50], ['Park', 20], ['Diner', 10], ['Nightclub_Entry', 20]],
      criminal: [[home, 50], ['Downtown', 25], ['GangHub', 25]],
    };
    const group = role === 'student' ? (evening ? 'student_evening' : 'student_day') : role;
    const pool = choices[group] || choices.home;
    let roll = Math.random() * 100;
    let place = pool[pool.length - 1][0];
    for (const [candidate, weight] of pool) { roll -= weight; if (roll < 0) { place = candidate; break; } }
    saved[key] = safePlace(place, home);
    const keys = Object.keys(saved);
    if (keys.length > 80) for (const oldKey of keys.slice(0, keys.length - 80)) delete saved[oldKey];
    return saved[key];
  }

  function isWorkingAt(schedule, weekday, minuteOfDay) {
    if (!schedule || !schedule.days.includes(weekday)) return false;
    const start = schedule.start * 60;
    const finish = start + schedule.hours * 60;
    return minuteOfDay >= start && minuteOfDay < Math.min(DAY, finish);
  }

  function isFollowingWorkSleep(schedule, weekday, minuteOfDay) {
    if (!schedule || schedule.start == null) return false;
    const start = schedule.start * 60;
    const end = start + schedule.hours * 60;
    if (end <= DAY) return false;
    const previousWeekday = (weekday + 6) % 7;
    return schedule.days.includes(previousWeekday) && minuteOfDay >= 0 && minuteOfDay < schedule.sleepEnd * 60;
  }

  function npcScheduleLocation(npc, variables, minute) {
    const info = npc.info;
    const role = String(info.lifeRole || 'home');
    const schedule = info.lifeSchedule;
    const date = dateParts(minute);
    const minuteOfDay = date.hour * 60 + date.minute;
    const home = safePlace('ResidentialArea', 'Downtown');
    const previousWeekday = (date.weekday + 6) % 7;
    const afterOvernightShift = schedule?.start != null && schedule.start * 60 + schedule.hours * 60 > DAY &&
      schedule.days.includes(previousWeekday) && minuteOfDay < schedule.sleepEnd * 60;
    if (afterOvernightShift) return home;
    if (schedule && schedule.start != null && isWorkingAt(schedule, date.weekday, minuteOfDay)) return safePlace(schedule.place, home);
    if (isFollowingWorkSleep(schedule, date.weekday, minuteOfDay)) return home;
    if (schedule?.sleepStart != null) {
      const sleepEnd = schedule.sleepEnd * 60;
      const sleepStart = schedule.sleepStart * 60;
      if (schedule.sleepStart < schedule.sleepEnd ? minuteOfDay < sleepEnd && minuteOfDay >= sleepStart : minuteOfDay >= sleepStart || minuteOfDay < sleepEnd) return home;
    }
    const dayKey = dateKey(minute);
    const isEvening = minuteOfDay >= 20 * 60;
    let block;
    if (role === 'student' && date.weekday !== 0 && date.weekday !== 6 && minuteOfDay >= 15 * 60 && minuteOfDay < 20 * 60) block = 'student-day';
    else if (isEvening) block = 'evening';
    else block = 'day';
    const selectionKey = `${dayKey}:${block}`;
    return selectLeisure(npc, selectionKey, role, isEvening);
  }

  function updateNpcSchedules(variables, now) {
    const characters = Array.isArray(variables.Characters) ? variables.Characters : [];
    for (const npc of characters) {
      if (!npc?.info || npc.info.isQuestCharacter || npc.info.lifeProtectSchedule || !npc.info.lifeRole) continue;
      const id = String(npc.info.id);
      const worldRecord = variables.npcLife?.recordsByNpcId?.[id];
      if (worldRecord?.travelPlan || (worldRecord?.currentIntent && worldRecord.currentIntent.type !== 'idle')) continue;
      const place = npcScheduleLocation(npc, variables, now);
      if (place) npc.info.currentLocation = place;
    }
  }

  function configureCharacter(character) {
    const info = character?.info;
    if (!info || info.isLifeProfileReady) return;
    let role = String(info.lifeRole || '').toLowerCase();
    if (!ROLE_RANGES[role]) {
      const work = String(info.characterWork || '').toLowerCase();
      role = /student/.test(work) ? 'student' : /hooker|prostitut/.test(work) ? 'prostitute' : /pimp|gang|criminal/.test(work) ? 'criminal' : /bartender|stripper|club|night/.test(work) ? 'night' : /photographer/.test(work) ? 'freelance' : /surgeon/.test(work) ? 'service' : 'home';
      info.lifeRole = role;
    }
    const ranges = ROLE_RANGES[role] || ROLE_RANGES.home;
    const body = character.body;
    const status = character.status;
    const attributes = character.attributes;
    const gender = typeof character.gender === 'function' ? character.gender() : info.gender;
    const bodyTypes = [
      ['худощавое', 0.10, 15], ['стройное', 0.25, 25], ['среднее', 0.35, 42], ['спортивное', 0.20, 30], ['плотное', 0.10, 68],
    ];
    let bodyRoll = Math.random();
    let bodyType = bodyTypes[bodyTypes.length - 1];
    for (const option of bodyTypes) { bodyRoll -= option[1]; if (bodyRoll < 0) { bodyType = option; break; } }
    info.lifeBodyType = bodyType[0];
    setValue(body?.fat, bodyType[2]);
    if (gender === 'Male') {
      const band = Math.random() < 0.1 ? [5, 9] : Math.random() < 0.7777777778 ? [10, 19] : [20, 25];
      setValue(body?.penisSize, randomInt(band[0], band[1]));
      setValue(body?.breastSize, 0);
      setValue(body?.buttSize, 0);
    } else {
      setValue(body?.penisSize, 0);
      setValue(body?.breastSize, weightedSize());
      setValue(body?.buttSize, weightedSize());
    }
    setValue(status?.energy, 100);
    setValue(status?.health, 100);
    setValue(status?.horny, 0);
    setEndurance(character, 1);
    setValue(status?.aggression, randomInt(...ranges.aggression));
    setValue(attributes?.speech, randomInt(...ranges.charisma));
    for (const key of ['strength', 'vitality', 'endurance', 'dexterity', 'defense']) setValue(attributes?.[key], randomInt(...ranges.combat));
    info.lifeReputation = randomInt(...ranges.reputation);
    info.lifeSexExperience = randomInt(...ranges.experience);
    const skillLimit = Math.min(50, Math.floor(info.lifeSexExperience / 2));
    for (const skill of Object.values(character.sexExperience || {})) setValue(skill, randomInt(0, skillLimit));
    const traits = ['застенчивый', 'общительный', 'амбициозный', 'ответственный', 'импульсивный', 'ревнивый', 'доброжелательный', 'склонный к риску'];
    info.lifeTraits = randomUnique(traits, 2);
    const preferenceCategories = ['раздевание', 'предложение секса', 'поцелуи', 'касания', 'предварительная близость', 'оральное', 'вагинальное', 'анальное', 'окончание внутрь', 'окончание наружу'];
    const favorite = randomUnique(preferenceCategories, 1)[0];
    const disliked = randomUnique(preferenceCategories, 1, [favorite])[0];
    info.lifePreferences = { favorite, disliked, hardLimits: randomUnique(['оральное', 'вагинальное', 'анальное', 'окончание внутрь', 'окончание наружу'], randomInt(0, 2), [disliked]) };
    info.lifeOpenness = Math.max(0, Math.min(100, 50 + (info.lifeTraits.includes('застенчивый') ? -20 : 0) + (info.lifeTraits.includes('общительный') ? 20 : 0)));
    if (gender === 'Female' && info.secondName) info.secondName = feminineSurname(info.secondName);
    configureSchedule(info, role);
    info.isLifeProfileReady = true;
  }

  function configureRoster(variables) {
    const life = createLife(variables);
    const characters = Array.isArray(variables.Characters) ? variables.Characters : [];
    characters.forEach(configureCharacter);
    const counts = { Male: 0, Female: 0 };
    const roles = {};
    for (const npc of characters) {
      const gender = typeof npc.gender === 'function' ? npc.gender() : npc.info?.gender;
      if (Object.hasOwn(counts, gender)) counts[gender]++;
      const role = String(npc.info?.lifeRole || 'other');
      roles[role] = (roles[role] || 0) + 1;
    }
    life.rosterSummary = { total: characters.length, genders: counts, roles };
    life.rosterValid = characters.length === 60 && counts.Male === 6 && counts.Female === 54 && characters.every(npc => Number(npc.info?.age?.value ?? npc.info?.age ?? 0) >= 18);
    return life.rosterValid;
  }

  function configurePlayer(variables) {
    const player = variables?.player;
    if (!player) return false;
    setValue(player.status?.health, 100);
    setValue(player.status?.energy, 100);
    setValue(player.status?.horny, 0);
    setValue(player.status?.aggression, 50);
    setEndurance(player, 1);
    for (const key of ['strength', 'vitality', 'endurance', 'dexterity', 'defense']) setValue(player.attributes?.[key], 30);
    setValue(player.attributes?.speech, 50);
    player.info.lifeReputation = 0;
    return true;
  }

  function employmentCenterOpen(variables) {
    const date = readDateTime(variables);
    if (!date) return false;
    const weekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
    const minuteOfDay = date.hour * 60 + date.minute;
    return weekday !== 0 && minuteOfDay >= 9 * 60 && minuteOfDay < 18 * 60;
  }

  function jobList(variables) {
    const life = createLife(variables);
    const today = employmentCenterOpen(variables);
    const active = currentContract(life);
    return JOBS.map(job => {
      const requirement = jobRequirement(job, variables);
      const isCurrent = active?.jobId === job.id;
      const available = !isCurrent && today && !requirement;
      return { ...job, isCurrent, scheduleLabel: isCurrent ? active.scheduleLabel : job.schedule, available, requirement: requirement || (isCurrent ? 'Вы уже работаете на этой должности.' : !today ? 'Центр занятости закрыт.' : '') };
    });
  }

  function addJob(variables, jobId) {
    const life = createLife(variables);
    const active = currentContract(life);
    const job = JOBS.find(item => item.id === jobId);
    if (!job || !employmentCenterOpen(variables) || (active && active.jobId === jobId) || jobRequirement(job, variables)) return false;
    const now = minuteAt(readDateTime(variables));
    if (active) active.endedAt = now;
    let days = job.days ? job.days.slice() : [];
    let startHour = job.start;
    if (job.chooseDays) {
      days = pickedDays([1, 2, 3, 4, 5, 6], 5);
      startHour = job.starts[Math.floor(Math.random() * job.starts.length)];
    }
    const scheduleLabel = job.chooseDays
      ? `${days.map(day => WEEKDAYS[day]).join(', ')}, ${String(startHour).padStart(2, '0')}:00–${String((startHour + job.hours) % 24).padStart(2, '0')}:00`
      : job.schedule;
    life.contracts.push({
      jobId: job.id, title: job.title, salary: job.salary, scheduleDays: days, startHour,
      durationHours: job.hours, workplace: job.place, workplacePassages: job.passages.slice(),
      scheduleLabel, startedAt: now, endedAt: null, completedDates: [], missedDates: [],
    });
    addNotice(life, `Вы устроились на работу: ${job.title}. Следите за графиком смен.`);
    return true;
  }

  function resign(variables) {
    const life = createLife(variables);
    const active = currentContract(life);
    if (!active) return false;
    active.endedAt = minuteAt(readDateTime(variables));
    addNotice(life, `Вы уволились: ${active.title}. Отработанные смены останутся в расчёте зарплаты.`);
    return true;
  }

  function isActiveOn(contract, minute) {
    return minute >= contract.startedAt && (contract.endedAt == null || minute <= contract.endedAt);
  }

  function payMonth(variables, life, paidAt) {
    const key = monthKey(paidAt);
    if (life.paidMonths.includes(key)) return;
    const p = dateParts(paidAt);
    const totalDays = monthDays(p.year, p.month);
    const monthStart = Math.floor(paidAt / DAY) * DAY - ((p.day - 1) * DAY);
    let total = 0;
    for (const contract of life.contracts) {
      const job = JOBS.find(item => item.id === contract.jobId);
      if (!job) continue;
      let employedDays = 0;
      let assigned = 0;
      for (let day = 0; day < totalDays; day++) {
        const dayStart = monthStart + day * DAY;
        const dayEnd = dayStart + DAY;
        if (contract.startedAt < dayEnd && (contract.endedAt == null || contract.endedAt >= dayStart)) employedDays++;
        const shiftAt = shiftStartForDate(contract, dayStart);
        if (shiftAt != null && shiftAt >= contract.startedAt && (contract.endedAt == null || shiftAt <= contract.endedAt)) assigned++;
      }
      const completed = contract.completedDates.filter(date => {
        const m = /^([0-9]{4})-([0-9]{2})-/.exec(date);
        return m && Number(m[1]) === p.year && Number(m[2]) === p.month;
      }).length;
      if (employedDays > 0 && assigned > 0) total += Math.round(job.salary * (employedDays / totalDays) * Math.min(1, completed / assigned));
    }
    life.paidMonths.push(key);
    if (total > 0) {
      variables.player.money = Number(variables.player.money || 0) + total;
      life.moneyJournal.push({ at: paidAt, type: 'salary', amount: total, month: key });
      addNotice(life, `Зарплата за ${key}: ${total.toLocaleString('ru-RU')} ₽.`);
    } else {
      addNotice(life, `Расчёт зарплаты за ${key}: выплата не начислена, так как нет завершённых оплачиваемых смен.`);
    }
  }

  function hasHome(variables) {
    if (variables.playerRental?.status === 'active' || variables.playerRental?.status === 'overdue') return true;
    const primaryHome = variables.playerHomes?.primaryResidenceId;
    if (primaryHome && variables.playerHomes?.ownedById?.[primaryHome]) return true;
    const owned = variables.playerHousing?.ownedById || {};
    return Object.keys(owned).some(id => id !== 'residential_apartment' && owned[id]);
  }

  function chargeRent(variables, life, at) {
    const rental = variables.playerRental;
    if (!rental || rental.status === 'evicted' || rental.status === 'ended') return;
    const dueMonth = monthKey(at);
    if (rental.paidThrough >= dueMonth || life.rent.lastDueMonth === dueMonth) return;
    life.rent.lastDueMonth = dueMonth;
    const primaryHome = variables.playerHomes?.primaryResidenceId;
    if (primaryHome && variables.playerHomes?.ownedById?.[primaryHome]) {
      rental.status = 'ended';
      rental.graceEndsAt = null;
      if (variables.playerHousing?.ownedById) delete variables.playerHousing.ownedById.residential_apartment;
      if (variables.playerHousing) variables.playerHousing.primaryResidenceId = 'oak_family_home';
      addNotice(life, `Договор аренды прекращён: с ${dueMonth} вы живёте в собственном жилье.`);
      return;
    }
    const amount = Number(rental.rent || 50000);
    if (Number(variables.player.money || 0) >= amount) {
      variables.player.money -= amount;
      rental.paidThrough = dueMonth;
      rental.status = 'active';
      rental.graceEndsAt = null;
      life.moneyJournal.push({ at, type: 'rent', amount: -amount, month: dueMonth });
      addNotice(life, `Аренда за ${dueMonth} оплачена: −${amount.toLocaleString('ru-RU')} ₽.`);
    } else {
      rental.status = 'overdue';
      rental.graceEndsAt = at + 72 * 60;
      addNotice(life, `Не хватает денег на аренду. Оплатите ${amount.toLocaleString('ru-RU')} ₽ до 4-го числа, 09:00.`);
    }
  }

  function evict(variables, life, at) {
    const rental = variables.playerRental;
    if (!rental || rental.status !== 'overdue' || Number(rental.graceEndsAt) > at) return;
    const primaryHome = variables.playerHomes?.primaryResidenceId;
    if (primaryHome && variables.playerHomes?.ownedById?.[primaryHome]) {
      rental.status = 'ended';
      rental.graceEndsAt = null;
      if (variables.playerHousing?.ownedById) delete variables.playerHousing.ownedById.residential_apartment;
      if (variables.playerHousing) variables.playerHousing.primaryResidenceId = 'oak_family_home';
      addNotice(life, 'Договор аренды прекращён; вы остались в собственном жилье.');
      return;
    }
    rental.status = 'evicted';
    life.rent.evictedAt = at;
    const housing = variables.playerHousing;
    if (housing?.ownedById) delete housing.ownedById.residential_apartment;
    if (housing) housing.primaryResidenceId = null;
    variables.player.info.currentLocation = 'TemporaryHousing';
    addNotice(life, 'Срок оплаты истёк. Договор аренды прекращён; вы переехали во временное жильё.');
  }

  function scheduledShiftMisses(variables, life, contract, dayStart) {
    const shiftAt = shiftStartForDate(contract, dayStart);
    if (shiftAt == null || shiftAt < contract.startedAt || (contract.endedAt != null && shiftAt > contract.endedAt)) return null;
    const key = dateKey(shiftAt);
    if (contract.completedDates.includes(key) || contract.missedDates.includes(key)) return null;
    return { at: shiftAt + 31, contract, key };
  }

  function processElapsedTime(variables, life, now) {
    const from = life.lastProcessedAt;
    if (!Number.isFinite(from) || now < from) { life.lastProcessedAt = now; return; }
    if (now === from) return;
    const events = [];
    const firstDay = Math.floor(from / DAY) * DAY;
    const lastDay = Math.floor(now / DAY) * DAY;
    for (let dayStart = firstDay; dayStart <= lastDay; dayStart += DAY) {
      const date = dateParts(dayStart);
      if (date.day === 1) events.push({ at: dayStart + 9 * 60, type: 'rent' });
      if (date.day === monthDays(date.year, date.month)) events.push({ at: dayStart + 20 * 60, type: 'payday' });
      for (const contract of life.contracts) {
        const missed = scheduledShiftMisses(variables, life, contract, dayStart);
        if (missed) events.push({ ...missed, type: 'missed' });
      }
    }
    const graceEnd = Number(variables.playerRental?.graceEndsAt);
    if (Number.isFinite(graceEnd)) events.push({ at: graceEnd, type: 'eviction' });
    events.sort((a, b) => a.at - b.at || ({ rent: 0, payday: 1, missed: 2, eviction: 3 }[a.type] - ({ rent: 0, payday: 1, missed: 2, eviction: 3 }[b.type])));
    for (const event of events) {
      if (event.at <= from || event.at > now) continue;
      if (event.type === 'rent') chargeRent(variables, life, event.at);
      else if (event.type === 'payday') payMonth(variables, life, event.at);
      else if (event.type === 'eviction') evict(variables, life, event.at);
      else if (event.type === 'missed') {
        const contract = event.contract;
        if (contract.endedAt != null && contract.endedAt < event.at) continue;
        if (contract.completedDates.includes(event.key) || contract.missedDates.includes(event.key)) continue;
        contract.missedDates.push(event.key);
        life.missedShifts.push({ at: event.at, jobId: contract.jobId });
        const recent = life.missedShifts.filter(item => item.at >= event.at - 14 * DAY).length;
        addNotice(life, `Вы пропустили смену «${contract.title}». Пропуски за 14 дней: ${recent}/3.`);
        if (recent >= 3 && currentContract(life) === contract) {
          contract.endedAt = event.at;
          addNotice(life, `Три пропуска за 14 дней: работодатель уволил вас с должности «${contract.title}».`);
        }
      }
    }
    life.lastProcessedAt = now;
  }

  function questProgress(variables, life) {
    const player = variables.player;
    const characters = Array.isArray(variables.Characters) ? variables.Characters : [];
    if (!life.quest.met && player?.characterEvents?.isEventRegistered) {
      const playerGender = typeof player.gender === 'function' ? player.gender() : player.info?.gender;
      const targetGender = playerGender === 'Male' ? 'Female' : playerGender === 'Female' ? 'Male' : null;
      if (targetGender) {
        const npc = characters.find(character => {
          const gender = typeof character?.gender === 'function' ? character.gender() : character?.info?.gender;
          const age = Number(character?.info?.age?.value ?? character?.info?.age ?? character?.age ?? 0);
          return age >= 18 && gender === targetGender && player.characterEvents.isEventRegistered(character.info.id, 'knows you') === true;
        });
        if (npc) {
          life.quest.met = true;
          life.quest.metNpcId = npc.info.id;
          addNotice(life, `Вы познакомились с ${npc.info.firstName || 'новым человеком'}. Цель квеста выполнена.`);
        }
      }
    }
    life.quest.shifts = totalCompleted(life);
    if (typeof window.completeTaskByQuestID === 'function' && getQuestStateSafe('first_steps') === 'active') {
      if (life.quest.met) window.completeTaskByQuestID('first_steps', 'Познакомиться с персонажем другого пола');
      if (life.quest.shifts >= 1) window.completeTaskByQuestID('first_steps', 'Отработать первую полную смену');
      if (life.quest.shifts >= 2) window.completeTaskByQuestID('first_steps', 'Отработать вторую полную смену');
    }
    if (life.quest.met && life.quest.shifts >= 2 && !life.quest.rewarded) {
      life.quest.rewarded = true;
      player.money = Number(player.money || 0) + 5000;
      life.moneyJournal.push({ at: minuteAt(readDateTime(variables)), type: 'quest', amount: 5000, quest: 'first_steps' });
      addNotice(life, 'Квест «Первые шаги» завершён. Награда: 5 000 ₽.');
    }
  }

  function activeShift(variables) {
    const life = createLife(variables);
    const contract = currentContract(life);
    const date = readDateTime(variables);
    if (!contract || !date) return null;
    const now = minuteAt(date);
    const midnight = Math.floor(now / DAY) * DAY;
    const startAt = shiftStartForDate(contract, midnight);
    if (startAt == null) return null;
    const key = dateKey(startAt);
    if (contract.completedDates.includes(key) || contract.missedDates.includes(key)) return null;
    return {
      contract,
      date: key,
      startAt,
      opensAt: startAt,
      closesAt: startAt + 30,
      minutes: contract.durationHours * 60,
      energy: contract.durationHours * 3,
      label: `${String(contract.startHour).padStart(2, '0')}:00, ${contract.durationHours} ч.`,
      available: now >= startAt && now <= startAt + 30,
    };
  }

  function startShift(variables, passageName) {
    const life = createLife(variables);
    const shift = activeShift(variables);
    if (!shift || !shift.available || !shift.contract.workplacePassages.includes(passageName)) return false;
    if (Number(variables.player?.status?.energy?.value || 0) < shift.energy) return false;
    life.pendingShift = {
      jobId: shift.contract.jobId,
      date: shift.date,
      minutes: shift.minutes,
      energy: shift.energy,
      phase: 'ready',
    };
    return true;
  }

  function claimShift(variables) {
    const pending = createLife(variables).pendingShift;
    if (!pending || pending.phase !== 'ready') return false;
    pending.phase = 'claimed';
    return true;
  }

  function pendingShift(variables) {
    const value = createLife(variables).pendingShift;
    return value && value.phase === 'claimed' ? { minutes: value.minutes, energy: value.energy } : null;
  }

  function completeShift(variables) {
    const life = createLife(variables);
    const pending = life.pendingShift;
    if (!pending || pending.phase !== 'claimed') return false;
    const contract = life.contracts.find(item => item.jobId === pending.jobId && item.endedAt == null);
    if (!contract || contract.completedDates.includes(pending.date)) { life.pendingShift = null; return false; }
    contract.completedDates.push(pending.date);
    const job = JOBS.find(item => item.id === pending.jobId);
    variables.player.info.reputation = variables.player.info.reputation || { value: 0 };
    if (typeof variables.player.info.reputation === 'object') {
      const current = Number(variables.player.info.reputation.value || 0);
      variables.player.info.reputation.value = Math.min(100, current + 1);
    }
    life.lastShiftMessage = `${job?.title || 'Работа'} · ${pending.minutes / 60} часов. Завершённая смена засчитана.`;
    life.pendingShift = null;
    questProgress(variables, life);
    addNotice(life, life.lastShiftMessage);
    return true;
  }

  function payRent(variables, allowNewLease) {
    const life = createLife(variables);
    const rental = variables.playerRental;
    const now = minuteAt(readDateTime(variables));
    const month = monthKey(now);
    const amount = Number(rental?.rent || 50000);
    if (Number(variables.player.money || 0) < amount) { addNotice(life, `Для оплаты аренды нужно ${amount.toLocaleString('ru-RU')} ₽.`); return false; }
    if (!rental || (rental.status === 'evicted' && !allowNewLease) || (rental.status === 'overdue' && Number(rental.graceEndsAt) < now)) return false;
    variables.player.money -= amount;
    rental.status = 'active';
    rental.paidThrough = month;
    rental.graceEndsAt = null;
    if (variables.playerHomes) variables.playerHomes.primaryResidenceId = null;
    rental.nextPaymentAt = `${dateParts(now).year}-${String(dateParts(now).month + 1).padStart(2, '0')}-01T09:00`;
    if (rental.nextPaymentAt.startsWith(`${dateParts(now).year}-13`)) rental.nextPaymentAt = `${dateParts(now).year + 1}-01-01T09:00`;
    life.rent.lastDueMonth = month;
    life.moneyJournal.push({ at: now, type: 'rent', amount: -amount, month });
    if (variables.playerHousing?.ownedById) {
      variables.playerHousing.ownedById.residential_apartment = { id: 'residential_apartment', acquiredMinute: now, paidPrice: 0, condition: 100, lastUpkeepMinute: now };
      variables.playerHousing.primaryResidenceId = 'residential_apartment';
    }
    if (window.setup?.setPrimaryPlayerResidence) {
      try { window.setup.setPrimaryPlayerResidence('residential_apartment'); } catch (_) { }
    } else if (window.SugarCube?.setup?.setPrimaryPlayerResidence) {
      try { window.SugarCube.setup.setPrimaryPlayerResidence('residential_apartment'); } catch (_) { }
    }
    if (variables.player.info.currentLocation === 'TemporaryHousing') variables.player.info.currentLocation = 'Bedroom_Apartments';
    addNotice(life, `Аренда оплачена до конца ${month}: −${amount.toLocaleString('ru-RU')} ₽.`);
    return true;
  }

  function formatMinute(minute) {
    if (!Number.isFinite(Number(minute))) return '—';
    const p = dateParts(Number(minute));
    return `${String(p.day).padStart(2, '0')}.${String(p.month).padStart(2, '0')}.${p.year}, ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  }

  function snapshot(variables) {
    const life = createLife(variables);
    const contract = currentContract(life);
    const active = activeShift(variables);
    const definition = contract ? JOBS.find(item => item.id === contract.jobId) : null;
    const currentLocation = variables.player?.info?.currentLocation;
    const workplacePassage = contract?.workplacePassages?.[0] || contract?.workplace;
    const travelMinutes = contract && (currentLocation === contract.workplace || contract.workplacePassages.includes(currentLocation))
      ? 0 : contract?.jobId === 'cleaner' ? 15 : 30;
    return {
      notices: life.notices.slice(),
      currentJob: contract ? { ...contract, salary: contract.salary, title: contract.title, workplacePassage, travelMinutes, scheduleLabel: contract.scheduleLabel || definition?.schedule } : null,
      todayShift: active ? { ...active, label: `${active.label}${active.available ? ' · можно начать' : ''}` } : null,
      quest: { met: !!life.quest.met, shifts: life.quest.shifts || totalCompleted(life), rewarded: !!life.quest.rewarded },
      lastShiftMessage: life.lastShiftMessage,
      employmentCenterOpen: employmentCenterOpen(variables),
      rentStatus: variables.playerRental?.status || 'none',
    };
  }

  function install() {
    const sugar = window.SugarCube;
    const setup = window.setup || sugar?.setup;
    if (!setup || !sugar?.State) return false;
    if (setup.playerLife?.__viceburgVersion === 1) return true;

    const api = {
      __viceburgVersion: 1,
      jobs: (variables = sugar.State.variables) => jobList(variables),
      hire: (jobId, variables) => addJob(variables, jobId),
      configureRoster,
      configurePlayer,
      hasHome: (variables = sugar.State.variables) => hasHome(variables),
      travelMinutes: (jobId, variables = sugar.State.variables) => {
        const contract = currentContract(createLife(variables));
        const job = contract?.jobId === jobId ? contract : JOBS.find(item => item.id === jobId);
        if (!job) return 0;
        const workplace = job.workplace || job.place;
        const passages = job.workplacePassages || job.passages || [];
        return variables.player?.info?.currentLocation === workplace || passages.includes(variables.player?.info?.currentLocation)
          ? 0 : jobId === 'cleaner' ? 15 : 30;
      },
      resign,
      snapshot: (variables = sugar.State.variables) => snapshot(variables),
      employmentCenterOpen,
      startShift,
      claimShift: (variables = sugar.State.variables) => claimShift(variables),
      pendingShift: (variables = sugar.State.variables) => pendingShift(variables),
      completeShift,
      payRent: variables => payRent(variables, false),
      rentAgain: variables => payRent(variables, true),
      formatMinute,
      sync(variables = sugar.State.variables) {
        if (!variables?.player || !variables?.dateTime) return;
        const life = createLife(variables);
        const now = minuteAt(readDateTime(variables));
        processElapsedTime(variables, life, now);
        recoverAllSexStamina(variables, life, now);
        updateNpcSchedules(variables, now);
        questProgress(variables, life);
      },
    };
    setup.playerLife = api;

    const originalVisit = setup.requestPlayerNpcHomeVisit;
    if (typeof originalVisit === 'function' && !originalVisit.__viceburgRentGuard) {
      const guarded = function (...args) {
        if (!hasHome(sugar.State.variables)) return { ok: false, minutes: 0, reason: 'Сейчас у вас нет жилья, куда можно пригласить гостя.' };
        return originalVisit.apply(this, args);
      };
      guarded.__viceburgRentGuard = true;
      setup.requestPlayerNpcHomeVisit = guarded;
    }
    const originalPhoneChance = setup.calculatePhoneInviteChance;
    if (typeof originalPhoneChance === 'function' && !originalPhoneChance.__viceburgRentGuard) {
      const guarded = function (...args) {
        if (!hasHome(sugar.State.variables)) return 0;
        return originalPhoneChance.apply(this, args);
      };
      guarded.__viceburgRentGuard = true;
      setup.calculatePhoneInviteChance = guarded;
    }
    return true;
  }

  function addPhoneEntry() {
    const sugar = window.SugarCube;
    const passage = sugar?.State?.passage;
    if (passage !== 'Phone') return;
    const host = document.querySelector('.phone-appbar-apps');
    if (!host || host.querySelector('[data-life-entry]')) return;
    const slot = document.createElement('div');
    slot.className = 'phone-nav-btn btn';
    slot.dataset.lifeEntry = '1';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '💼 Работа и жильё';
    button.addEventListener('click', () => sugar.Engine.play('EmploymentCenter'));
    slot.appendChild(button);
    host.appendChild(slot);
  }

  const videoAttempts = new WeakMap();
  function setupSceneVideos() {
    for (const video of document.querySelectorAll('#passages video')) {
      if (video.controls) video.controls = false;
      if (!video.loop) video.loop = true;
      if (video.muted || video.defaultMuted || video.hasAttribute('muted')) {
        video.muted = false;
        video.defaultMuted = false;
        video.removeAttribute('muted');
      }
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      const source = video.currentSrc || video.getAttribute('src') || video.querySelector('source')?.getAttribute('src') || '';
      if (video.paused && source && videoAttempts.get(video) !== source) {
        videoAttempts.set(video, source);
        const playback = video.play();
        if (playback && typeof playback.catch === 'function') playback.catch(() => { });
      }
    }
  }

  function addWorkEntry() {
    const sugar = window.SugarCube;
    const passage = sugar?.State?.passage;
    const variables = sugar?.State?.variables;
    const api = (window.setup || sugar?.setup)?.playerLife;
    if (!api || !variables?.player) return;
    const active = activeShift(variables);
    if (!active?.available || !active.contract.workplacePassages.includes(passage)) return;
    const root = document.querySelector('#passages .passage:last-child') || document.querySelector('#passages');
    if (!root || root.querySelector('[data-life-shift]')) return;
    const panel = document.createElement('section');
    panel.className = 'life-shift-banner';
    panel.dataset.lifeShift = '1';
    const copy = document.createElement('div');
    copy.innerHTML = `<b>Пора на смену: ${active.contract.title}</b><span>${active.minutes / 60} ч. · расход энергии ${active.energy}</span>`;
    const button = document.createElement('button');
    button.type = 'button';
    const enoughEnergy = Number(variables.player.status?.energy?.value || 0) >= active.energy;
    button.disabled = !enoughEnergy;
    button.textContent = enoughEnergy ? 'Начать смену' : 'Недостаточно энергии';
    button.addEventListener('click', () => {
      if (api.startShift(variables, passage)) sugar.Engine.play('WorkShiftComplete');
    });
    panel.append(copy, button);
    root.prepend(panel);
  }

  function onPassage() {
    if (!install()) return;
    try { (window.setup || window.SugarCube.setup).playerLife.sync(window.SugarCube.State.variables); }
    catch (error) { console.error('Viceburg time systems could not sync:', error); }
    addPhoneEntry();
    addWorkEntry();
    setupSceneVideos();
  }

  if (install()) {
    document.addEventListener(':passagedisplay', onPassage);
    document.addEventListener(':passageend', onPassage);
    document.addEventListener(':storyready', onPassage, { once: true });
  } else {
    document.addEventListener(':storyready', () => {
      install();
      document.addEventListener(':passagedisplay', onPassage);
      document.addEventListener(':passageend', onPassage);
      onPassage();
    }, { once: true });
  }

  if (document.body) {
    const mediaObserver = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList' && Array.from(record.addedNodes).some(node => node.nodeType === 1 && (node.matches?.('video') || node.querySelector?.('video'))))) {
        requestAnimationFrame(setupSceneVideos);
      }
    });
    mediaObserver.observe(document.body, { subtree: true, childList: true });
  }
})();
