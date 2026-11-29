(() => {
  'use strict';

  function install() {
    const sugar = window.SugarCube;
    const setup = window.setup || sugar?.setup;
    if (!setup || !sugar?.State) return false;
    if (setup.playerHomeInvitation?.__viceburgVersion === 1) return true;

    function hasHome(variables = sugar.State.variables) {
      if (typeof setup.playerLife?.hasHome === 'function') return setup.playerLife.hasHome(variables);
      if (variables?.playerRental?.status === 'active' || variables?.playerRental?.status === 'overdue') return true;
      return Object.entries(variables?.playerHousing?.ownedById || {}).some(([id, value]) => id !== 'residential_apartment' && !!value);
    }

    function canInvite(player, npc, variables = sugar.State.variables) {
      if (!player || !npc) return { ok: false, reason: 'character_unavailable' };
      if (!hasHome(variables)) return { ok: false, reason: 'no_home' };
      const destination = typeof setup.getPlayerResidenceBedroom === 'function'
        ? setup.getPlayerResidenceBedroom()
        : null;
      if (typeof destination !== 'string' || !destination) return { ok: false, reason: 'no_home' };
      return { ok: true, destination };
    }

    function attempt(player, npc, roll, variables = sugar.State.variables) {
      const eligibility = canInvite(player, npc, variables);
      if (!eligibility.ok) return { ...eligibility, success: false, chance: null };

      const chanceFunction = setup.enhancedSuccessChance;
      if (typeof chanceFunction !== 'function') return { ok: false, reason: 'chance_unavailable', success: false, chance: null };
      const chance = Number(chanceFunction(player, npc, 'inviteHome'));
      if (!Number.isFinite(chance)) return { ok: false, reason: 'chance_unavailable', success: false, chance: null };
      const value = Number(roll);
      if (!Number.isInteger(value) || value < 0 || value > 99) return { ok: false, reason: 'invalid_roll', success: false, chance };
      if (value >= chance) return { ok: true, success: false, chance, destination: eligibility.destination };

      const characters = variables?.Characters;
      const index = Array.isArray(characters) ? characters.indexOf(npc) : -1;
      if (typeof setup.lockNpcAtLocationForHours === 'function') {
        setup.lockNpcAtLocationForHours(npc, eligibility.destination, 2, 'phoneInviteHome');
      }
      if (index >= 0 && typeof window.RandomRelocateCharacter === 'function') {
        window.RandomRelocateCharacter(index, eligibility.destination);
      }
      player.info.currentLocation = eligibility.destination;
      npc.info.currentLocation = eligibility.destination;
      return { ok: true, success: true, chance, destination: eligibility.destination };
    }

    const api = { __viceburgVersion: 1, hasHome, canInvite, attempt };
    setup.playerHomeInvitation = api;

    const nativeAvailability = setup.canEnhancedInteract;
    if (typeof nativeAvailability === 'function' && !nativeAvailability.__viceburgHomeInviteGuard) {
      const availability = function (player, npc, interaction, ...args) {
        if (interaction === 'inviteHome') return canInvite(player, npc).ok;
        return nativeAvailability.call(this, player, npc, interaction, ...args);
      };
      availability.__viceburgHomeInviteGuard = true;
      setup.canEnhancedInteract = availability;
    }
    return true;
  }

  install();
  document.addEventListener(':storyready', install, { once: true });
})();

