package com.fogsworn.game;

import org.junit.jupiter.api.Test;

import java.util.*;

import static com.fogsworn.game.Role.*;
import static org.junit.jupiter.api.Assertions.*;

class GameTest {
    /** Seats 0-2 good (Merlin, Percival, knight), 3-4 evil (assassin, Morgana); seat 0 leads. */
    static Game five() { return started(MERLIN, PERCIVAL, KNIGHT, ASSASSIN, MORGANA); }

    static Game seven() { return started(MERLIN, PERCIVAL, KNIGHT, KNIGHT, ASSASSIN, MORGANA, OBERON); }

    static Game started(Role... roles) {
        Game g = new Game(new Settings(), roles, 0);
        g.expire();
        return g;
    }

    static void propose(Game g, int... team) {
        for (int s : team) g.act(g.leader, Map.of("a", "pick", "seat", s));
        g.act(g.leader, Map.of("a", "propose"));
    }

    static void voteAll(Game g, boolean ok) {
        for (int i = 0; i < g.players; i++) g.act(i, Map.of("a", "vote", "ok", ok));
        g.expire();
    }

    /** Sends this team; the seats in {@code fail} play a fail card. */
    static void quest(Game g, int[] team, Integer... fail) {
        propose(g, team);
        voteAll(g, true);
        for (int s : team) g.act(s, Map.of("a", "card", "ok", !Arrays.asList(fail).contains(s)));
        g.expire();
        g.expire();
    }

    static String refused(Runnable r) { return assertThrows(GameException.class, r::run).getMessage(); }

    @Test
    void goodWinsThreeQuestsButLosesIfMerlinIsFound() {
        for (int target : new int[] {0, 1}) {
            Game g = five();
            quest(g, new int[] {0, 1});
            quest(g, new int[] {0, 1, 2});
            quest(g, new int[] {0, 1});
            assertEquals(Phase.ASSASSIN, g.phase);
            assertEquals("not_your_turn", refused(() -> g.act(4, Map.of("a", "aim", "seat", 0))));
            assertEquals("bad_target", refused(() -> g.act(3, Map.of("a", "aim", "seat", 4))));
            assertEquals("no_target", refused(() -> g.act(3, Map.of("a", "strike"))));
            g.act(3, Map.of("a", "aim", "seat", target));
            g.act(3, Map.of("a", "strike"));
            assertEquals(target == 0 ? Side.EVIL : Side.GOOD, g.winner);
            assertEquals(target == 0 ? Game.Reason.MERLIN_FOUND : Game.Reason.MERLIN_SAFE, g.reason);
        }
    }

    @Test
    void anAssassinWhoNeverAimsLosesTheGame() {
        Game g = five();
        quest(g, new int[] {0, 1});
        quest(g, new int[] {0, 1, 2});
        quest(g, new int[] {0, 1});
        g.expire();
        assertEquals(Side.GOOD, g.winner);
    }

    @Test
    void threeFailedQuestsEndTheGameAtOnce() {
        Game g = five();
        quest(g, new int[] {0, 3}, 3);
        quest(g, new int[] {0, 1, 3}, 3);
        quest(g, new int[] {0, 3}, 3);
        assertEquals(Phase.OVER, g.phase);
        assertEquals(Side.EVIL, g.winner);
        assertEquals(Game.Reason.QUESTS, g.reason);
    }

    @Test
    void theFifthRejectionInARowGivesEvilTheGame() {
        Game g = five();
        for (int i = 1; i <= 5; i++) {
            assertEquals(Phase.TEAM, g.phase);
            assertEquals((i - 1) % 5, g.leader);
            propose(g, 0, 1);
            voteAll(g, false);
        }
        assertEquals(Side.EVIL, g.winner);
        assertEquals(Game.Reason.REJECTS, g.reason);
    }

    @Test
    void anApprovedTeamClearsTheRejections() {
        Game g = five();
        for (int i = 0; i < 4; i++) { propose(g, 0, 1); voteAll(g, false); }
        assertEquals(4, g.rejects);
        quest(g, new int[] {0, 1});
        assertEquals(0, g.rejects);
        assertEquals(1, g.quest);
        assertEquals(0, g.leader, "leadership moved five times around five seats");
    }

    @Test
    void aTiedVoteIsARejection() {
        Game g = started(MERLIN, PERCIVAL, KNIGHT, KNIGHT, ASSASSIN, MORGANA);
        propose(g, 0, 1);
        for (int i = 0; i < 6; i++) g.act(i, Map.of("a", "vote", "ok", i < 3));
        assertFalse(g.proposals.getLast().approved);
        assertEquals(1, g.rejects);
    }

    @Test
    void theFourthQuestSurvivesOneFailFromSevenPlayers() {
        for (int fails = 1; fails <= 2; fails++) {
            Game g = seven();
            quest(g, new int[] {0, 1});
            quest(g, new int[] {0, 1, 2});
            quest(g, new int[] {0, 1, 4}, 4);
            assertEquals(3, g.quest);
            if (fails == 1) quest(g, new int[] {0, 1, 4, 5}, 4);
            else quest(g, new int[] {0, 1, 4, 5}, 4, 5);
            assertEquals(fails, g.quests.getLast().fails());
            assertEquals(fails == 1, g.quests.getLast().success());
        }
    }

    @Test
    void goodCannotFailAndOnlyTheTeamPlaysOnce() {
        Game g = five();
        propose(g, 0, 3);
        voteAll(g, true);
        assertEquals("good_must_succeed", refused(() -> g.act(0, Map.of("a", "card", "ok", false))));
        assertEquals("not_on_team", refused(() -> g.act(1, Map.of("a", "card", "ok", true))));
        g.act(3, Map.of("a", "card", "ok", false));
        assertEquals("already", refused(() -> g.act(3, Map.of("a", "card", "ok", true))));
    }

    @Test
    void onlyTheLeaderPicksAndTheTeamMustBeComplete() {
        Game g = five();
        assertEquals("not_your_turn", refused(() -> g.act(1, Map.of("a", "pick", "seat", 1))));
        g.act(0, Map.of("a", "pick", "seat", 1));
        assertEquals("team_size", refused(() -> g.act(0, Map.of("a", "propose"))));
        g.act(0, Map.of("a", "pick", "seat", 2));
        assertEquals("team_full", refused(() -> g.act(0, Map.of("a", "pick", "seat", 3))));
        g.act(0, Map.of("a", "pick", "seat", 1));
        assertEquals(Set.of(2), g.team());
        assertEquals("wrong_phase", refused(() -> g.act(0, Map.of("a", "vote", "ok", true))));
        assertEquals("bad_param", refused(() -> g.act(0, Map.of("a", "pick", "seat", 9))));
        assertEquals("bad_param", refused(() -> g.act(0, Map.of("a", "nonsense"))));
    }

    @Test
    void whenTimeRunsOutTheServerAnswersForThem() {
        Game g = five();
        g.act(0, Map.of("a", "pick", "seat", 3));
        g.expire();
        assertEquals(List.of(3, 0), g.proposals.getLast().team, "keeps the pick, then adds clockwise from the leader");
        g.act(1, Map.of("a", "vote", "ok", true));
        g.expire();
        assertFalse(g.proposals.getLast().approved);
        assertTrue(g.proposals.getLast().missed[0]);
        assertFalse(g.proposals.getLast().missed[1]);
        g.expire();
        propose(g, 0, 3);
        voteAll(g, true);
        g.expire();
        assertTrue(g.quests.getLast().success(), "a card that was never played is a success, even from evil");
    }

    @Test
    void aSkippedLeaderIsNotARejection() {
        Game g = five();
        g.act(0, Map.of("a", "pick", "seat", 3));
        g.skipLeader();
        assertEquals(1, g.leader);
        assertEquals(0, g.rejects);
        assertTrue(g.team().isEmpty());
    }

    @Test
    void eachRoleLearnsExactlyWhatItShould() {
        Game g = started(MERLIN, PERCIVAL, KNIGHT, KNIGHT, KNIGHT, KNIGHT, ASSASSIN, MORGANA, MORDRED, OBERON);
        assertEquals(List.of(6, 7, 9), g.knownEvil(0), "Merlin misses Mordred");
        assertEquals(List.of(0, 7), g.maybeMerlin(1), "Percival sees two, unlabelled");
        assertEquals(List.of(), g.knownEvil(1));
        assertEquals(List.of(), g.knownEvil(2));
        assertEquals(List.of(7, 8), g.knownEvil(6), "evil misses Oberon");
        assertEquals(List.of(6, 7), g.knownEvil(8));
        assertEquals(List.of(), g.knownEvil(9), "Oberon is alone");
        assertEquals(List.of(), g.maybeMerlin(0));
    }

    @Test
    void theSameSeedDealsTheSameGame() {
        Set<String> deals = new HashSet<>();
        for (long seed = 0; seed < 50; seed++) {
            Game a = new Game(new Settings(), 8, seed), b = new Game(new Settings(), 8, seed);
            assertEquals(Arrays.toString(a.roles), Arrays.toString(b.roles));
            assertEquals(a.leader, b.leader);
            deals.add(Arrays.toString(a.roles));
        }
        assertTrue(deals.size() > 40);
    }
}
