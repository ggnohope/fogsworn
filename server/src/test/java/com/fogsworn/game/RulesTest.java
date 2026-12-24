package com.fogsworn.game;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class RulesTest {
    @Test
    void everyTableHasMoreGoodThanEvilAndCanSendACleanTeam() {
        for (int n = Rules.MIN_PLAYERS; n <= Rules.MAX_PLAYERS; n++) {
            int good = n - Rules.evilCount(n);
            assertTrue(good > Rules.evilCount(n), "players " + n);
            for (int q = 0; q < Rules.QUESTS; q++) assertTrue(Rules.teamSize(n, q) <= good, "players " + n + " quest " + q);
        }
    }

    @Test
    void onlyTheFourthQuestNeedsTwoFailsAndOnlyFromSevenPlayers() {
        for (int n = Rules.MIN_PLAYERS; n <= Rules.MAX_PLAYERS; n++)
            for (int q = 0; q < Rules.QUESTS; q++)
                assertEquals(n >= 7 && q == 3 ? 2 : 1, Rules.failsNeeded(n, q));
    }

    @Test
    void suggestedRolesFitEveryTable() {
        for (int n = Rules.MIN_PLAYERS; n <= Rules.MAX_PLAYERS; n++) {
            List<Role> roles = new Settings().roles(n);
            assertEquals(n, roles.size());
            assertEquals((long) Rules.evilCount(n), roles.stream().filter(Role::evil).count());
            assertEquals(1L, roles.stream().filter(r -> r == Role.MERLIN).count());
            assertEquals(1L, roles.stream().filter(r -> r == Role.ASSASSIN).count());
        }
    }

    @Test
    void tooManyEvilRolesAreRefused() {
        Settings s = new Settings();
        s.auto = false;
        s.extra.addAll(List.of(Role.MORGANA, Role.MORDRED));
        assertEquals("too_many_evil", assertThrows(GameException.class, () -> s.roles(5)).getMessage());
        assertEquals(7, s.roles(7).size());
        assertEquals("need_players", assertThrows(GameException.class, () -> s.roles(4)).getMessage());
    }
}
