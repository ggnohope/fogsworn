package com.fogsworn.game;

import com.fogsworn.lobby.Json;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The browser must never receive a secret. The main test here deals two games that differ only in
 * something a seat may not know, plays both the same way, and compares what that seat is sent.
 */
class GameViewTest {
    private static String view(Game g, int seat) { return Json.write(GameView.view(g, seat)); }

    /** What a seat learns when the roles are dealt; seat -1 (a spectator) learns nothing. */
    private static List<Object> knowledge(Game g, int seat) {
        return seat < 0 ? List.of() : List.of(g.role(seat), g.knownEvil(seat), g.maybeMerlin(seat));
    }

    @Test
    void nobodyIsSentAnythingTheyMayNotKnow() {
        Random rng = new Random(7);
        int compared = 0;
        Set<Role> viewers = EnumSet.noneOf(Role.class);
        for (int round = 0; round < 400; round++) {
            int n = 5 + rng.nextInt(6);
            Settings s = new Settings();
            Game first = new Game(s, n, rng.nextLong());
            for (int seat = -1; seat < n; seat++) {
                for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
                    if (i == seat || j == seat || first.roles[i] == first.roles[j]) continue;
                    Role[] swapped = first.roles.clone();
                    swapped[i] = first.roles[j];
                    swapped[j] = first.roles[i];
                    Game a = new Game(s, first.roles.clone(), first.leader), b = new Game(s, swapped, first.leader);
                    if (!knowledge(a, seat).equals(knowledge(b, seat))) continue;
                    playTheSameWay(a, b, seat, new Random(round));
                    compared++;
                    if (seat >= 0) viewers.add(first.roles[seat]);
                }
            }
        }
        assertTrue(compared > 1000, "compared " + compared);
        assertEquals(EnumSet.allOf(Role.class), viewers, "every role was checked as a viewer");
    }

    /** Runs both games with the same public moves up to the strike, comparing after every single one. */
    private static void playTheSameWay(Game a, Game b, int seat, Random rng) {
        same(a, b, seat);
        a.expire(); b.expire();
        while (a.phase != Phase.ASSASSIN && a.phase != Phase.OVER) {
            same(a, b, seat);
            switch (a.phase) {
                case TEAM -> {
                    int s = rng.nextInt(a.players);
                    if (a.team().size() == a.teamSize()) both(a, b, a.leader, Map.of("a", "propose"));
                    else if (!a.team().contains(s)) both(a, b, a.leader, Map.of("a", "pick", "seat", s));
                }
                case VOTE -> {
                    for (int s = 0; s < a.players - 1; s++) {
                        both(a, b, s, Map.of("a", "vote", "ok", rng.nextDouble() < 0.7));
                        same(a, b, seat);
                    }
                    both(a, b, a.players - 1, Map.of("a", "vote", "ok", true));
                }
                case QUEST -> {
                    // Different players fail in each game; the number of fails is public, so keep it equal.
                    List<Integer> ea = evilOn(a), eb = evilOn(b);
                    int fails = rng.nextInt(Math.min(ea.size(), eb.size()) + 1);
                    // The viewer plays the same card in both, or it would rightly see a difference.
                    if (ea.contains(seat) != eb.contains(seat)) fails = 0;
                    List<Integer> order = new ArrayList<>(a.team());
                    for (int s : order) {
                        a.act(s, Map.of("a", "card", "ok", !(ea.indexOf(s) >= 0 && ea.indexOf(s) < fails)));
                        b.act(s, Map.of("a", "card", "ok", !(eb.indexOf(s) >= 0 && eb.indexOf(s) < fails)));
                        same(a, b, seat);
                    }
                    a.expire(); b.expire();
                }
                default -> { a.expire(); b.expire(); }
            }
        }
        assertEquals(a.phase, b.phase);
    }

    private static List<Integer> evilOn(Game g) { return g.team().stream().filter(s -> g.role(s).evil()).toList(); }

    private static void both(Game a, Game b, int seat, Map<String, Object> move) { a.act(seat, move); b.act(seat, move); }

    private static void same(Game a, Game b, int seat) {
        if (a.phase == Phase.OVER) return;
        assertEquals(view(a, seat), view(b, seat), "seat " + seat + " in " + a.phase);
    }

    @Test
    void openVotesShowWhoAnsweredButNotWhat() {
        Game g = GameTest.five();
        GameTest.propose(g, 0, 1);
        g.act(2, Map.of("a", "vote", "ok", true));
        String yes = view(g, 0), own = view(g, 2);
        Game h = GameTest.five();
        GameTest.propose(h, 0, 1);
        h.act(2, Map.of("a", "vote", "ok", false));
        assertEquals(yes, view(h, 0));
        assertTrue(own.contains("\"vote\":true"), own);
        assertFalse(yes.contains("votes"), yes);
    }

    @Test
    void whoFailedAQuestComesOutOnlyAtTheEnd() {
        Game g = GameTest.five();
        GameTest.quest(g, new int[] {0, 3}, 3);
        GameTest.quest(g, new int[] {0, 1, 3}, 3);
        for (int s = -1; s < 5; s++) assertFalse(view(g, s).contains("failers"));
        GameTest.quest(g, new int[] {0, 3}, 3);
        for (int s = -1; s < 5; s++) assertTrue(view(g, s).contains("\"failers\":[3]"));
    }

    @Test
    void theStrikeShowsWhoIsEvilButNotWhoIsWho() {
        Game g = GameTest.seven();
        GameTest.quest(g, new int[] {0, 1});
        GameTest.quest(g, new int[] {0, 1, 2});
        GameTest.quest(g, new int[] {0, 1, 2});
        assertEquals(Phase.ASSASSIN, g.phase);
        String spectator = view(g, -1);
        assertTrue(spectator.contains("\"evil\":[4,5,6]"), spectator);
        assertFalse(spectator.contains("\"roles\""), spectator);
        assertFalse(spectator.contains("\"me\""), spectator);
    }

    @Test
    void theEndTellsWhoStruckAndWhom() {
        Game g = GameTest.seven();
        GameTest.quest(g, new int[] {0, 1});
        GameTest.quest(g, new int[] {0, 1, 2});
        GameTest.quest(g, new int[] {0, 1, 2});
        g.act(g.striker, Map.of("a", "aim", "seat", 1));
        g.act(g.striker, Map.of("a", "strike"));
        String end = view(g, 2);
        assertTrue(end.contains("\"striker\":" + g.striker + ",\"target\":1"), end);
    }
}
