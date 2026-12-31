package com.fogsworn.game;

import java.util.*;

/**
 * The game as one seat may see it. Anything a player must not know is left out of the message, not
 * just hidden on the page, so the browser's tools reveal nothing. Seat -1 is a spectator.
 */
public final class GameView {
    private GameView() {}

    public static Map<String, Object> view(Game g, int seat) {
        boolean over = g.over();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("phase", g.phase.name());
        m.put("step", g.step);
        m.put("quest", g.quest);
        m.put("leader", g.leader);
        m.put("rejects", g.rejects);
        m.put("sizes", perQuest(q -> Rules.teamSize(g.players, q)));
        m.put("needs", perQuest(q -> Rules.failsNeeded(g.players, q)));
        m.put("inPlay", Arrays.stream(g.roles).sorted().map(Role::name).toList());
        m.put("team", List.copyOf(g.team));
        m.put("quests", g.quests.stream().map(q -> quest(q, over)).toList());
        m.put("proposals", proposals(g));
        switch (g.phase) {
            case ROLES, VOTE_RESULT, QUEST_RESULT -> m.put("done", seats(g, g::isReady));
            case VOTE -> m.put("done", seats(g, g::voted));
            // Only how many cards are in: who was quick or slow would give players away.
            case QUEST -> m.put("cardsIn", g.cardsIn());
            case ASSASSIN -> {
                m.put("evil", seats(g, s -> g.roles[s].evil()));
                m.put("striker", g.striker);
                m.put("target", g.target);
            }
            case OVER -> {
                m.put("winner", g.winner == null ? null : g.winner.name());
                m.put("reason", g.reason.name());
                m.put("striker", g.striker);
                m.put("target", g.target);
                m.put("roles", Arrays.stream(g.roles).map(Role::name).toList());
            }
            default -> { }
        }
        if (seat >= 0) m.put("me", me(g, seat));
        return m;
    }

    private static Map<String, Object> me(Game g, int seat) {
        Role r = g.role(seat);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("role", r.name());
        m.put("side", r.side.name());
        m.put("evil", g.knownEvil(seat));
        m.put("maybeMerlin", g.maybeMerlin(seat));
        if (g.phase == Phase.VOTE) m.put("vote", g.votes.get(seat));
        if (g.phase == Phase.QUEST) m.put("played", g.played(seat));
        return m;
    }

    private static Map<String, Object> quest(Game.Quest q, boolean over) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("team", q.team());
        m.put("fails", q.fails());
        m.put("success", q.success());
        if (over) m.put("failers", List.copyOf(q.failers()));
        return m;
    }

    /** Votes are public, but only once they have been turned over. */
    private static List<Object> proposals(Game g) {
        List<Object> out = new ArrayList<>();
        for (Game.Proposal p : g.proposals) {
            boolean open = g.phase == Phase.VOTE && p == g.proposals.getLast();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("quest", p.quest);
            m.put("leader", p.leader);
            m.put("team", p.team);
            if (!open) {
                m.put("approved", p.approved);
                m.put("votes", box(p.votes));
                m.put("missed", box(p.missed));
            }
            out.add(m);
        }
        return out;
    }

    private static List<Integer> perQuest(java.util.function.IntUnaryOperator f) {
        List<Integer> out = new ArrayList<>();
        for (int q = 0; q < Rules.QUESTS; q++) out.add(f.applyAsInt(q));
        return out;
    }

    private static List<Integer> seats(Game g, java.util.function.IntPredicate p) {
        List<Integer> out = new ArrayList<>();
        for (int s = 0; s < g.players; s++) if (p.test(s)) out.add(s);
        return out;
    }

    private static List<Boolean> box(boolean[] a) {
        List<Boolean> out = new ArrayList<>();
        for (boolean b : a) out.add(b);
        return out;
    }
}
