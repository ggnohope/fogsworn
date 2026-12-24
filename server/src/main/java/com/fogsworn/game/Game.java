package com.fogsworn.game;

import java.util.*;

/**
 * One game, from dealing the roles to the last strike. Deterministic: the same settings, seed and
 * list of actions always give the same game, so a room can be replayed from its event log.
 * <p>
 * Players act through {@link #act}. {@link #expire} ends the current phase, filling in for anyone
 * who did not answer; the room calls it when a clock runs out.
 */
public final class Game {
    public enum Reason { QUESTS, REJECTS, MERLIN_FOUND, MERLIN_SAFE, ABORTED }

    /** A team that was put to the vote. */
    public static final class Proposal {
        public final int quest, leader;
        public final List<Integer> team;
        public final boolean[] votes, missed;
        public boolean approved;

        Proposal(int quest, int leader, List<Integer> team, int players) {
            this.quest = quest;
            this.leader = leader;
            this.team = team;
            this.votes = new boolean[players];
            this.missed = new boolean[players];
        }
    }

    /** A finished quest. {@code failers} stays secret until the game is over. */
    public record Quest(List<Integer> team, int fails, boolean success, Set<Integer> failers) {}

    public final int players;
    public final Settings settings;
    final Role[] roles;

    public Phase phase = Phase.ROLES;
    /** Grows with every phase change, so clocks know when to start again. */
    public int step;
    /** The quest being played, 0 to 4. */
    public int quest;
    public int leader;
    public int rejects;
    /** Whoever strikes at the end: the assassin, or a stand-in when that player is gone. */
    public int striker;
    public int target = -1;
    public Side winner;
    public Reason reason;

    final Set<Integer> team = new LinkedHashSet<>();
    final Map<Integer, Boolean> votes = new HashMap<>();
    final Map<Integer, Boolean> cards = new HashMap<>();
    final Set<Integer> ready = new HashSet<>();
    public final List<Proposal> proposals = new ArrayList<>();
    public final List<Quest> quests = new ArrayList<>();

    public Game(Settings settings, int players, long seed) {
        this(settings, deal(settings, players, new Random(seed)), new Random(seed ^ 0x5DEECE66DL).nextInt(players));
    }

    /** For tests: a game with these exact roles. */
    Game(Settings settings, Role[] roles, int leader) {
        this.settings = settings;
        this.players = roles.length;
        this.roles = roles;
        this.leader = leader;
        this.striker = Arrays.asList(roles).indexOf(Role.ASSASSIN);
    }

    private static Role[] deal(Settings s, int players, Random rng) {
        List<Role> deck = s.roles(players);
        Collections.shuffle(deck, rng);
        return deck.toArray(new Role[0]);
    }

    // ---------------------------------------------------------------- what the table knows

    public int teamSize() { return Rules.teamSize(players, quest); }

    public int failsNeeded() { return Rules.failsNeeded(players, quest); }

    public boolean over() { return phase == Phase.OVER; }

    public Role role(int seat) { return roles[seat]; }

    public Set<Integer> team() { return Collections.unmodifiableSet(team); }

    public boolean voted(int seat) { return votes.containsKey(seat); }

    /** For a seat the server holds, which votes with the others. */
    public int yesVotes() { return (int) votes.values().stream().filter(v -> v).count(); }

    public boolean played(int seat) { return cards.containsKey(seat); }

    public boolean isReady(int seat) { return ready.contains(seat); }

    public int cardsIn() { return cards.size(); }

    public boolean allCardsIn() { return phase == Phase.QUEST && cards.size() == team.size(); }

    public int wins(boolean success) { return (int) quests.stream().filter(q -> q.success() == success).count(); }

    /** The seats this player is shown as evil at the start. Merlin misses Mordred; Oberon and the rest of evil miss each other. */
    public List<Integer> knownEvil(int seat) {
        Role me = roles[seat];
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < players; i++) {
            if (i == seat || !roles[i].evil()) continue;
            boolean shown = me == Role.MERLIN ? roles[i] != Role.MORDRED
                    : me.evil() && me != Role.OBERON && roles[i] != Role.OBERON;
            if (shown) out.add(i);
        }
        return out;
    }

    /** The seats Percival is shown: Merlin and Morgana, in seat order so the order says nothing. */
    public List<Integer> maybeMerlin(int seat) {
        List<Integer> out = new ArrayList<>();
        if (roles[seat] == Role.PERCIVAL)
            for (int i = 0; i < players; i++) if (roles[i] == Role.MERLIN || roles[i] == Role.MORGANA) out.add(i);
        return out;
    }

    // ---------------------------------------------------------------- moves

    public void act(int seat, Map<String, Object> a) {
        switch (String.valueOf(a.get("a"))) {
            case "ready" -> {
                if (phase != Phase.ROLES && phase != Phase.VOTE_RESULT && phase != Phase.QUEST_RESULT) throw new GameException("wrong_phase");
                ready.add(seat);
                if (ready.size() == players) expire();
            }
            case "pick" -> {
                leaderOnly(seat);
                int s = seatParam(a);
                if (team.remove(s)) return;
                if (team.size() >= teamSize()) throw new GameException("team_full");
                team.add(s);
            }
            case "propose" -> {
                leaderOnly(seat);
                if (team.size() != teamSize()) throw new GameException("team_size");
                propose();
            }
            case "vote" -> {
                need(Phase.VOTE);
                votes.put(seat, flag(a));
                if (votes.size() == players) countVotes();
            }
            case "card" -> {
                need(Phase.QUEST);
                if (!team.contains(seat)) throw new GameException("not_on_team");
                if (cards.containsKey(seat)) throw new GameException("already");
                boolean success = flag(a);
                if (!success && !roles[seat].evil()) throw new GameException("good_must_succeed");
                cards.put(seat, success);
            }
            case "aim" -> {
                need(Phase.ASSASSIN);
                if (seat != striker) throw new GameException("not_your_turn");
                int s = seatParam(a);
                if (roles[s].evil()) throw new GameException("bad_target");
                target = s;
            }
            case "strike" -> {
                need(Phase.ASSASSIN);
                if (seat != striker) throw new GameException("not_your_turn");
                if (target < 0) throw new GameException("no_target");
                strike();
            }
            default -> throw new GameException("bad_param");
        }
    }

    /** Ends the phase now. Missing votes count as reject, missing cards as success, a missing strike as mercy. */
    public void expire() {
        switch (phase) {
            case ROLES -> enter(Phase.TEAM);
            case TEAM -> {
                for (int i = 0; i < players && team.size() < teamSize(); i++) team.add((leader + i) % players);
                propose();
            }
            case VOTE -> countVotes();
            case VOTE_RESULT -> afterVote();
            case QUEST -> resolveQuest();
            case QUEST_RESULT -> afterQuest();
            case ASSASSIN -> strike();
            case OVER -> { }
        }
    }

    /** The leader's seat is played by the server: the next player leads, and it does not count as a rejected team. */
    public void skipLeader() {
        need(Phase.TEAM);
        team.clear();
        leader = (leader + 1) % players;
        step++;
    }

    /** Another evil player strikes for an absent assassin. */
    public void standIn(int seat) {
        need(Phase.ASSASSIN);
        if (!roles[seat].evil()) throw new GameException("bad_target");
        striker = seat;
        target = -1;
    }

    public void abort() {
        if (over()) return;
        finish(null, Reason.ABORTED);
    }

    // ---------------------------------------------------------------- phases

    private void enter(Phase p) {
        phase = p;
        step++;
        ready.clear();
    }

    private void propose() {
        proposals.add(new Proposal(quest, leader, List.copyOf(team), players));
        votes.clear();
        enter(Phase.VOTE);
    }

    private void countVotes() {
        Proposal p = proposals.getLast();
        int yes = 0;
        for (int i = 0; i < players; i++) {
            p.missed[i] = !votes.containsKey(i);
            p.votes[i] = votes.getOrDefault(i, false);
            if (p.votes[i]) yes++;
        }
        p.approved = yes * 2 > players;
        if (p.approved) rejects = 0;
        else rejects++;
        enter(Phase.VOTE_RESULT);
    }

    private void afterVote() {
        if (proposals.getLast().approved) {
            cards.clear();
            enter(Phase.QUEST);
        } else if (rejects >= Rules.MAX_REJECTS) {
            finish(Side.EVIL, Reason.REJECTS);
        } else {
            nextLeader();
        }
    }

    private void resolveQuest() {
        Set<Integer> failers = new TreeSet<>();
        for (int s : team) if (!cards.getOrDefault(s, true)) failers.add(s);
        quests.add(new Quest(List.copyOf(team), failers.size(), failers.size() < failsNeeded(), failers));
        enter(Phase.QUEST_RESULT);
    }

    private void afterQuest() {
        if (wins(false) >= Rules.TO_WIN) finish(Side.EVIL, Reason.QUESTS);
        else if (wins(true) >= Rules.TO_WIN) enter(Phase.ASSASSIN);
        else {
            quest++;
            nextLeader();
        }
    }

    private void nextLeader() {
        leader = (leader + 1) % players;
        team.clear();
        enter(Phase.TEAM);
    }

    private void strike() {
        boolean found = target >= 0 && roles[target] == Role.MERLIN;
        finish(found ? Side.EVIL : Side.GOOD, found ? Reason.MERLIN_FOUND : Reason.MERLIN_SAFE);
    }

    private void finish(Side side, Reason why) {
        winner = side;
        reason = why;
        enter(Phase.OVER);
    }

    // ---------------------------------------------------------------- checks

    private void need(Phase p) { if (phase != p) throw new GameException("wrong_phase"); }

    private void leaderOnly(int seat) {
        need(Phase.TEAM);
        if (seat != leader) throw new GameException("not_your_turn");
    }

    private int seatParam(Map<String, Object> a) {
        int s = a.get("seat") instanceof Number n ? n.intValue() : -1;
        if (s < 0 || s >= players) throw new GameException("bad_param");
        return s;
    }

    private static boolean flag(Map<String, Object> a) {
        if (!(a.get("ok") instanceof Boolean b)) throw new GameException("bad_param");
        return b;
    }
}
