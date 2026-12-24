package com.fogsworn.game;

import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Computer players finish thousands of games at every table size without breaking a rule. */
class SimulationTest {
    @Test
    void everyTableSizeFinishes() {
        int games = Integer.getInteger("sim.games", 300);
        for (int n = Rules.MIN_PLAYERS; n <= Rules.MAX_PLAYERS; n++) {
            Map<Game.Reason, Integer> ends = new EnumMap<>(Game.Reason.class);
            for (int i = 0; i < games; i++) ends.merge(play(n, i).reason, 1, Integer::sum);
            System.out.println(n + " players: " + ends);
            assertFalse(ends.containsKey(Game.Reason.ABORTED));
            assertTrue(ends.size() >= 3, n + " players end in different ways: " + ends);
        }
    }

    private static Game play(int n, long seed) {
        Random rng = new Random(seed);
        Game g = new Game(new Settings(), n, seed);
        for (int guard = 0; !g.over(); guard++) {
            assertTrue(guard < 2000, "stuck in " + g.phase);
            int step = g.step;
            for (int s = 0; s < n && g.step == step; s++)
                for (Map<String, Object> a : Bot.moves(g, s, rng)) g.act(s, a);
            if (g.allCardsIn()) g.expire();
        }
        assertTrue(g.quests.size() <= Rules.QUESTS);
        assertNotNull(g.winner);
        return g;
    }
}
