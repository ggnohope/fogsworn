package com.fogsworn.game;

import java.util.*;

/**
 * A simple computer player, for trying the game alone or filling an empty chair. It only uses what
 * its own seat may know: its role, who it was shown, and the public votes and quests.
 */
public final class Bot {
    private Bot() {}

    /** What this seat does next, in order, or nothing when it is not needed right now. */
    public static List<Map<String, Object>> moves(Game g, int seat, Random rng) {
        return switch (g.phase) {
            case ROLES, VOTE_RESULT, QUEST_RESULT -> g.isReady(seat) ? List.of() : List.of(Map.of("a", "ready"));
            case TEAM -> seat == g.leader ? team(g, seat, rng) : List.of();
            case VOTE -> g.voted(seat) ? List.of() : List.of(Map.of("a", "vote", "ok", vote(g, seat, rng)));
            case QUEST -> !g.team.contains(seat) || g.played(seat) ? List.of() : List.of(Map.of("a", "card", "ok", card(g, seat, rng)));
            case ASSASSIN -> seat == g.striker ? strike(g, rng) : List.of();
            case OVER -> List.of();
        };
    }

    private static List<Map<String, Object>> team(Game g, int seat, Random rng) {
        double[] s = suspicion(g, seat, rng);
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < g.players; i++) if (i != seat) order.add(i);
        order.sort(Comparator.comparingDouble(i -> s[i]));
        List<Integer> want = new ArrayList<>(List.of(seat));
        want.addAll(order.subList(0, g.teamSize() - 1));
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i : g.team) if (!want.contains(i)) out.add(Map.of("a", "pick", "seat", i));
        for (int i : want) if (!g.team.contains(i)) out.add(Map.of("a", "pick", "seat", i));
        out.add(Map.of("a", "propose"));
        return out;
    }

    private static boolean vote(Game g, int seat, Random rng) {
        boolean lastChance = g.rejects == Rules.MAX_REJECTS - 1;
        if (g.role(seat).evil()) {
            boolean useful = g.team.contains(seat) || g.knownEvil(seat).stream().anyMatch(g.team::contains);
            return useful ? rng.nextDouble() < 0.9 : !lastChance && rng.nextDouble() < 0.4;
        }
        if (lastChance || seat == g.leader) return true;
        double[] s = suspicion(g, seat, rng);
        double team = 0, all = 0;
        for (int i = 0; i < g.players; i++) {
            if (i == seat) continue;
            all += s[i];
            if (g.team.contains(i)) team += s[i];
        }
        int others = g.team.contains(seat) ? g.team.size() - 1 : g.team.size();
        double average = all / (g.players - 1);
        return team / Math.max(1, others) <= average * (g.team.contains(seat) ? 1.05 : 0.9);
    }

    private static boolean card(Game g, int seat, Random rng) {
        if (!g.role(seat).evil()) return true;
        long mates = g.knownEvil(seat).stream().filter(g.team::contains).count();
        if (g.failsNeeded() > 1 && mates == 0) return true;
        boolean decisive = g.wins(true) == Rules.TO_WIN - 1 || g.wins(false) == Rules.TO_WIN - 1;
        return !decisive && rng.nextDouble() < (g.team.size() == 2 ? 0.6 : 0.3);
    }

    /** Names the good player whose votes looked best informed. */
    private static List<Map<String, Object>> strike(Game g, Random rng) {
        int best = -1;
        double top = -1;
        for (int i = 0; i < g.players; i++) {
            if (g.role(i).evil()) continue;
            double score = rng.nextDouble();
            for (Game.Proposal p : g.proposals) {
                boolean dirty = p.team.stream().anyMatch(x -> g.role(x).evil());
                if (p.votes[i] != dirty) score++;
            }
            if (score > top) { top = score; best = i; }
        }
        return List.of(Map.of("a", "aim", "seat", best), Map.of("a", "strike"));
    }

    private static double[] suspicion(Game g, int seat, Random rng) {
        double[] s = new double[g.players];
        for (int i = 0; i < g.players; i++) s[i] = 1 + rng.nextDouble() * 0.3;
        for (Game.Quest q : g.quests)
            for (int i : q.team()) s[i] += q.fails() > 0 ? 3.0 * q.fails() / (q.team().contains(seat) ? q.team().size() - 1 : q.team().size()) : -0.3;
        List<Integer> known = g.knownEvil(seat);
        if (g.role(seat) == Role.MERLIN) {
            // Merlin steers away from evil, but not every single time.
            for (int i : known) if (rng.nextDouble() < 0.85) s[i] += 4;
        } else if (g.role(seat).evil()) {
            for (int i : known) s[i] += 1; // two of us on one team is a waste
        }
        return s;
    }
}
