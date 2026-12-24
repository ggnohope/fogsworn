package com.fogsworn.game;

import org.junit.jupiter.api.Test;

import java.util.*;

import static com.fogsworn.game.GameTest.*;
import static com.fogsworn.game.Role.*;
import static org.junit.jupiter.api.Assertions.*;

/** One test per rule of the printed game, with the numbers typed out again instead of read from {@link Rules}. */
class RulebookTest {
    /** Players: good, evil, then the team for each quest. */
    private static final int[][] TABLE = {
            {5, 3, 2, 2, 3, 2, 3, 3},
            {6, 4, 2, 2, 3, 4, 3, 4},
            {7, 4, 3, 2, 3, 3, 4, 4},
            {8, 5, 3, 3, 4, 4, 5, 5},
            {9, 6, 3, 3, 4, 4, 5, 5},
            {10, 6, 4, 3, 4, 4, 5, 5},
    };

    /** Good players first, then evil, so seat numbers say who is who. */
    private static Game table(int players) {
        List<Role> deck = new ArrayList<>(new Settings().roles(players));
        deck.sort(Comparator.comparing(Role::evil));
        return started(deck.toArray(new Role[0]));
    }

    private static int good(int players) { return TABLE[players - 5][1]; }

    /** A team for the current quest with this many evil players on it, all of whom play Fail. */
    private static void send(Game g, int fails) {
        int size = g.teamSize(), good = good(g.players);
        int[] team = new int[size];
        Integer[] failers = new Integer[fails];
        for (int i = 0; i < size; i++) team[i] = i < fails ? failers[i] = good + i : i - fails;
        quest(g, team, failers);
    }

    private static void reject(Game g) {
        int[] team = new int[g.teamSize()];
        for (int i = 0; i < team.length; i++) team[i] = i;
        propose(g, team);
        voteAll(g, false);
    }

    @Test
    void sidesAndTeamSizesMatchThePrintedTable() {
        for (int[] row : TABLE) {
            List<Role> deck = new Settings().roles(row[0]);
            assertEquals(row[1], deck.stream().filter(r -> !r.evil()).count());
            assertEquals(row[2], deck.stream().filter(Role::evil).count());
            assertEquals(1, Collections.frequency(deck, MERLIN));
            assertEquals(1, Collections.frequency(deck, ASSASSIN));
            for (int q = 0; q < 5; q++) assertEquals(row[3 + q], Rules.teamSize(row[0], q));
        }
    }

    @Test
    void aTeamNeedsMoreThanHalfTheTableAndATieIsARejection() {
        for (int n = 5; n <= 10; n++)
            for (int yes = 0; yes <= n; yes++) {
                Game g = table(n);
                int[] team = new int[g.teamSize()];
                for (int i = 0; i < team.length; i++) team[i] = i;
                propose(g, team);
                for (int i = 0; i < n; i++) g.act(i, Map.of("a", "vote", "ok", i < yes));
                assertEquals(Phase.VOTE_RESULT, g.phase, "everyone votes, the leader too");
                assertEquals(yes > n - yes, g.proposals.getLast().approved, yes + " of " + n);
            }
    }

    @Test
    void theLeadPassesToTheNextSeatAfterARejectionAndAfterAQuest() {
        Game g = table(7);
        reject(g);
        assertEquals(1, g.leader);
        assertEquals(0, g.quest);
        send(g, 0);
        assertEquals(2, g.leader);
        assertEquals(1, g.quest);
        for (int i = 0; i < 4; i++) reject(g);
        assertEquals(6, g.leader);
        send(g, 1);
        assertEquals(0, g.leader, "round the table and back to the first seat");
    }

    @Test
    void fiveRejectionsCountWithinOneQuestOnly() {
        Game g = table(8);
        for (int q = 0; q < 2; q++) {
            for (int i = 0; i < 4; i++) reject(g);
            assertEquals(4, g.rejects);
            send(g, q);
            assertEquals(0, g.rejects);
        }
        for (int i = 0; i < 5; i++) reject(g);
        assertEquals(Side.EVIL, g.winner);
        assertEquals(Game.Reason.REJECTS, g.reason);
    }

    @Test
    void oneFailSinksAQuestExceptTheFourthFromSevenPlayers() {
        for (int n = 5; n <= 10; n++) {
            for (int fails = 1; fails <= 2; fails++) {
                Game g = table(n);
                send(g, 0);
                send(g, 1);
                assertFalse(g.quests.get(1).success(), "one fail card is enough on quest 2");
                send(g, 0);
                assertEquals(3, g.quest);
                send(g, fails);
                boolean holds = n >= 7 && fails == 1;
                assertEquals(holds, g.quests.get(3).success(), n + " players, " + fails + " fail cards on quest 4");
                assertEquals(fails, g.quests.get(3).fails(), "the number of fail cards is public");
            }
        }
    }

    @Test
    void threeFailuresEndTheGameWithoutAStrikeAndThreeSuccessesOpenOne() {
        for (int n = 5; n <= 10; n++) {
            Game evil = table(n);
            for (int i = 0; i < 3; i++) send(evil, 1);
            assertEquals(Phase.OVER, evil.phase);
            assertEquals(Side.EVIL, evil.winner);
            assertEquals(3, evil.quests.size());

            Game good = table(n);
            for (int i = 0; i < 3; i++) send(good, 0);
            assertEquals(Phase.ASSASSIN, good.phase);
            assertNull(good.winner, "good has not won yet");
        }
    }

    @Test
    void theAssassinNamesOneGoodPlayerAndOnlyMerlinSavesEvil() {
        for (int n = 5; n <= 10; n++)
            for (int target = 0; target < n; target++) {
                Game g = table(n);
                for (int i = 0; i < 3; i++) send(g, 0);
                int assassin = Arrays.asList(g.roles).indexOf(ASSASSIN), named = target;
                if (g.role(target).evil()) { assertEquals("bad_target", refused(() -> g.act(assassin, Map.of("a", "aim", "seat", named)))); continue; }
                g.act(assassin, Map.of("a", "aim", "seat", target));
                g.act(assassin, Map.of("a", "strike"));
                assertEquals(g.role(target) == MERLIN ? Side.EVIL : Side.GOOD, g.winner);
            }
    }

    @Test
    void goodMustPlaySuccessWhileEvilMayPlayEither() {
        Game g = table(5);
        propose(g, 0, 3);
        voteAll(g, true);
        assertEquals("good_must_succeed", refused(() -> g.act(0, Map.of("a", "card", "ok", false))));
        g.act(0, Map.of("a", "card", "ok", true));
        g.act(3, Map.of("a", "card", "ok", true));
        g.expire();
        assertTrue(g.quests.getFirst().success(), "an evil player may keep quiet");
    }

    @Test
    void theOpeningTellsEachRoleWhatThePrintedScriptSays() {
        //                 0       1         2       3       4       5       6         7        8        9
        Game g = started(MERLIN, PERCIVAL, KNIGHT, KNIGHT, KNIGHT, KNIGHT, ASSASSIN, MORGANA, MORDRED, OBERON);
        assertEquals(List.of(6, 7, 9), g.knownEvil(0), "Merlin sees all evil but Mordred");
        assertEquals(List.of(0, 7), g.maybeMerlin(1), "Percival sees Merlin and Morgana, not which is which");
        assertEquals(List.of(), g.knownEvil(1));
        for (int s = 2; s <= 5; s++) assertEquals(List.of(), g.knownEvil(s));
        assertEquals(List.of(7, 8), g.knownEvil(6), "evil see each other, but not Oberon");
        assertEquals(List.of(6, 8), g.knownEvil(7));
        assertEquals(List.of(6, 7), g.knownEvil(8));
        assertEquals(List.of(), g.knownEvil(9), "Oberon sees nobody");
        for (int s = 0; s < 10; s++) if (s != 1) assertEquals(List.of(), g.maybeMerlin(s));

        Game plain = started(MERLIN, PERCIVAL, KNIGHT, ASSASSIN, HENCHMAN);
        assertEquals(List.of(0), plain.maybeMerlin(1), "without Morgana, Percival knows Merlin");
    }

    @Test
    void theLeaderMayStayHomeAndNobodySitsOnATeamTwice() {
        Game g = table(6);
        propose(g, 1, 2);
        assertEquals(List.of(1, 2), g.proposals.getLast().team);
        Game h = table(6);
        h.act(0, Map.of("a", "pick", "seat", 1));
        h.act(0, Map.of("a", "pick", "seat", 1));
        assertTrue(h.team().isEmpty(), "a second tap takes the player off again");
    }
}
