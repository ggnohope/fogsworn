package com.fogsworn.lobby;

import com.fogsworn.game.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.security.SecureRandom;
import java.util.*;

/**
 * A table of up to 10 players and any number of spectators. All methods are synchronized on the room.
 * <p>
 * The room is event-sourced: every lasting change is an event that {@link #apply} replays onto the
 * state, and {@link #commit} also appends it to the {@link Store}. Loading a room replays its events,
 * which works because the game is deterministic for a given seed and action list. Clocks, pauses and
 * who is online are not stored: after a restart the current phase gets its full time again.
 */
public final class Room {
    private static final Logger log = LoggerFactory.getLogger(Room.class);
    static final int VERSION = 1;
    static final List<String> HELMS = List.of("raven", "stag", "wolf", "owl", "boar", "swan", "horse", "hedgehog", "serpent", "fish");
    static final Set<String> EMOTES = Set.of("nod", "shake", "point", "doubt", "clap", "hand");
    private static final List<String> BOT_NAMES = List.of("Alba", "Bram", "Cerys", "Dunstan", "Edda", "Finn", "Greta", "Hugh", "Isolde", "Joss");
    private static final SecureRandom RNG = new SecureRandom();
    private static final long DAY = 24 * 3600_000L;
    /** A host who has been disconnected this long hands the room to the first player still here. */
    static final long HOST_GRACE_MS = 30_000;
    /** The clock waits this long for a disconnected player whose move the table needs. */
    static final long WAIT_MS = 60_000;
    /** Cards are never turned over sooner than this, so a quick answer gives nobody away. */
    static final long MIN_QUEST_MS = 8_000;
    static final long VOTE_RESULT_MS = 8_000, QUEST_RESULT_MS = 12_000;
    /** Cutscenes at the start of a phase with a clock: the way in, the team walking out, the blood moon. Nobody loses thinking time to them. */
    static final long OPEN_MS = 6_000, GATE_MS = 5_000, MOON_MS = 5_000;
    static final int MAX_WRONG_PINS = 5;
    private static final long EMOTE_GAP_MS = 3_000;
    /** Everyone sees the same table talk: this many lines are kept, and one player may add this many in this time. */
    static final int CHAT_KEPT = 200, CHAT_LENGTH = 240, CHAT_BURST = 5;
    private static final long CHAT_BURST_MS = 10_000;
    /** Where in the evening a line was said: 0 the lobby, 1 to 5 that quest, then the strike and the end screen. */
    static final int PART_STRIKE = 6, PART_END = 7;

    static final class Seat {
        String name, helm;
        final String token, pin;
        final boolean bot;
        Connection conn;
        long offlineSince = System.currentTimeMillis();
        boolean ready;
        /** The server plays this seat until its player is back. */
        boolean auto;
        /** Turns in a row this player let the clock answer for them. */
        int missed;
        long lastEmote;
        final Deque<Long> said = new ArrayDeque<>();

        Seat(String name, String helm, String token, String pin, boolean bot) {
            this.name = name;
            this.helm = helm;
            this.token = token;
            this.pin = pin;
            this.bot = bot;
        }

        boolean online() { return bot || conn != null && conn.isOpen(); }

        boolean human() { return !bot && online(); }
    }

    final String code;
    private final Store store;
    private final List<Seat> seats = new ArrayList<>();
    private final Map<Connection, String> watchers = new LinkedHashMap<>();
    private final List<Map<String, Object>> chat = new ArrayList<>();
    private Settings settings = new Settings();
    private Game game;
    private String hostToken;
    private boolean locked;
    /** The host can close the chat for the length of the games; it is always open in the lobby and at the end. */
    private boolean chatOn = true;
    private int chatSeq, games;
    volatile long lastActive = System.currentTimeMillis();

    // Not stored: clocks and pauses.
    private int clockStep = -1;
    /** Milliseconds left in this phase, or -1 when it has no clock. */
    private long left, total, elapsed, lastTick;
    /** Milliseconds of this phase that the pages spend on a cutscene. */
    private long scene;
    private boolean paused, wasWaiting;
    private int wrongPins;
    private final Map<Integer, Long> botDue = new HashMap<>();
    private final Random botRng = new Random();

    private Room(String code, Store store) {
        this.code = code;
        this.store = store;
    }

    static Room create(String code, Store store) {
        Room r = new Room(code, store);
        r.commit(event("room", "v", VERSION, "code", code));
        return r;
    }

    /** Rebuilds a room from its stored events. Throws if the events no longer replay. */
    static Room load(String code, List<Map<String, Object>> events, Store store) {
        Room r = new Room(code, store);
        for (Map<String, Object> e : events) r.apply(e);
        return r;
    }

    synchronized boolean idle() { return watchers.isEmpty() && seats.stream().noneMatch(Seat::human); }

    /** For tests in this package. */
    synchronized Game game() { return game; }

    /** How long an idle room is kept: short for lobbies and finished games, longer for games in progress. */
    synchronized long ttl() { return playing() ? 7 * DAY : DAY; }

    private boolean playing() { return game != null && !game.over(); }

    // ---------------------------------------------------------------- events

    private static Map<String, Object> event(String type, Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("e", type);
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    /** Applies then persists; nothing is stored when the event is rejected. */
    private void commit(Map<String, Object> e) {
        apply(e);
        store.append(code, e);
    }

    @SuppressWarnings("unchecked")
    private void apply(Map<String, Object> e) {
        switch (String.valueOf(e.get("e"))) {
            case "room" -> { }
            case "join" -> {
                seats.add(new Seat(str(e, "name"), str(e, "helm"), str(e, "token"), str(e, "pin"), Boolean.TRUE.equals(e.get("bot"))));
                if (hostToken == null) hostToken = str(e, "token");
            }
            case "leave" -> {
                Seat s = seat(e);
                seats.remove(s);
                if (s.token.equals(hostToken)) hostToken = seats.stream().filter(o -> !o.bot).findFirst().map(o -> o.token).orElse(null);
            }
            case "host" -> hostToken = seat(e).token;
            case "helm" -> seat(e).helm = str(e, "helm");
            case "rename" -> seat(e).name = str(e, "name");
            case "move" -> Collections.swap(seats, num(e, "from"), num(e, "to"));
            case "lock" -> locked = Boolean.TRUE.equals(e.get("on"));
            case "settings" -> settings = Settings.fromJson((Map<String, Object>) e.get("settings"));
            case "start" -> {
                game = new Game(settings, seats.size(), ((Number) e.get("seed")).longValue());
                games++;
                for (Seat s : seats) { s.auto = false; s.missed = 0; s.ready = false; }
                wrongPins = 0;
                paused = false;
            }
            case "act" -> game.act(num(e, "seat"), (Map<String, Object>) e.get("a"));
            case "expire" -> game.expire();
            case "skip" -> game.skipLeader();
            case "standIn" -> game.standIn(num(e, "seat"));
            case "auto" -> seat(e).auto = Boolean.TRUE.equals(e.get("on"));
            case "abort" -> game.abort();
            case "restart" -> {
                game = null;
                paused = false;
            }
            case "chat" -> {
                chat.add(Map.of("id", ++chatSeq, "name", str(e, "name"), "helm", str(e, "helm"), "text", str(e, "text"), "game", games, "part", part()));
                if (chat.size() > CHAT_KEPT) chat.removeFirst();
            }
            case "chatOn" -> chatOn = Boolean.TRUE.equals(e.get("on"));
            default -> throw new IllegalStateException("Unknown event " + e.get("e"));
        }
    }

    private int part() {
        if (game == null) return 0;
        if (game.over()) return PART_END;
        return game.phase == Phase.ASSASSIN ? PART_STRIKE : game.quest + 1;
    }

    private static String str(Map<String, Object> e, String k) { return (String) e.get(k); }

    private static int num(Map<String, Object> e, String k) { return ((Number) e.get(k)).intValue(); }

    private Seat seat(Map<String, Object> e) {
        for (Seat s : seats) if (s.token.equals(e.get("token"))) return s;
        throw new IllegalStateException("Unknown seat");
    }

    // ---------------------------------------------------------------- coming and going

    /** Sits down, comes back to a seat, or watches when there is no seat to take. */
    synchronized void join(Connection conn, String name, String helm, String token) {
        lastActive = System.currentTimeMillis();
        Seat back = token == null ? null : seats.stream().filter(s -> !s.bot && s.token.equals(token)).findFirst().orElse(null);
        if (back != null) { sit(conn, back); return; }
        if (seatOf(conn) != null) return;
        if (game == null && !locked && seats.size() < Rules.MAX_PLAYERS) {
            sit(conn, addSeat(cleanName(name), helm, false));
            return;
        }
        watchers.put(conn, cleanName(name));
        conn.send(Json.write(Map.of("t", "joined", "code", code)));
        sendChatLog(conn);
        broadcast();
    }

    /** A player on a new device types the 4 digits shown with their role. */
    private void claim(Connection conn, String pin) {
        if (wrongPins >= MAX_WRONG_PINS) { error(conn, "pin_locked"); return; }
        Seat s = seats.stream().filter(o -> !o.bot && o.pin.equals(pin)).findFirst().orElse(null);
        if (game == null || s == null) {
            wrongPins++;
            error(conn, wrongPins >= MAX_WRONG_PINS ? "pin_locked" : "pin_wrong");
            return;
        }
        sit(conn, s);
    }

    private void sit(Connection conn, Seat seat) {
        if (seat.conn != null && seat.conn != conn) {
            // The same seat opened somewhere else (another tab or device): tell the old page, so it
            // stops reconnecting and taking the seat back.
            seat.conn.send("{\"t\":\"replaced\"}");
            seat.conn.close();
        }
        watchers.remove(conn);
        seat.conn = conn;
        seat.offlineSince = 0;
        seat.missed = 0;
        if (seat.auto) commit(event("auto", "token", seat.token, "on", false));
        conn.send(Json.write(Map.of("t", "joined", "code", code, "token", seat.token)));
        sendChatLog(conn);
        broadcast();
    }

    private Seat addSeat(String name, String helm, boolean bot) {
        String free = helm != null && HELMS.contains(helm) && helmFree(helm) ? helm : HELMS.stream().filter(this::helmFree).findFirst().orElseThrow();
        String unique = name.isEmpty() ? "Player " + (seats.size() + 1) : name;
        for (int i = 2; nameTaken(unique, null); i++) unique = (name.isEmpty() ? "Player" : name) + " " + i;
        String pin;
        do pin = String.format("%04d", RNG.nextInt(10_000)); while (pinTaken(pin));
        commit(event("join", "name", unique, "helm", free, "token", newToken(), "pin", pin, "bot", bot));
        return seats.getLast();
    }

    private boolean helmFree(String helm) { return seats.stream().noneMatch(s -> s.helm.equals(helm)); }

    private boolean nameTaken(String name, Seat except) { return seats.stream().anyMatch(s -> s != except && s.name.equalsIgnoreCase(name)); }

    private boolean pinTaken(String pin) { return seats.stream().anyMatch(s -> pin.equals(s.pin)); }

    synchronized void leave(Connection conn) {
        if (watchers.remove(conn) != null) { broadcast(); return; }
        Seat s = seatOf(conn);
        if (s == null) return;
        s.conn = null;
        s.offlineSince = System.currentTimeMillis();
        if (game != null && game.phase == Phase.ROLES) {
            // Somebody walked out while the roles were being read: deal again without them.
            commit(event("restart"));
            notice("redeal");
        }
        if (!playing()) {
            if (game == null) commit(event("leave", "token", s.token));
        }
        broadcast();
    }

    synchronized void disconnect(Connection conn) {
        if (watchers.remove(conn) != null) { broadcast(); return; }
        Seat s = seatOf(conn);
        if (s == null) return;
        s.conn = null;
        s.offlineSince = System.currentTimeMillis();
        s.ready = false;
        broadcast();
    }

    // ---------------------------------------------------------------- messages

    @SuppressWarnings("unchecked")
    synchronized void handle(Connection conn, Map<String, Object> msg) {
        lastActive = System.currentTimeMillis();
        String type = String.valueOf(msg.get("t"));
        Seat s = seatOf(conn);
        if (s == null) {
            if (!watchers.containsKey(conn)) { error(conn, "not_joined"); return; }
            if (type.equals("claim")) claim(conn, String.valueOf(msg.get("pin")).trim());
            else if (type.equals("sit")) {
                if (game != null) error(conn, "game_started");
                else if (locked) error(conn, "room_locked");
                else if (seats.size() >= Rules.MAX_PLAYERS) error(conn, "room_full");
                else sit(conn, addSeat(watchers.get(conn), String.valueOf(msg.get("helm")), false));
            }
            return;
        }
        int idx = seats.indexOf(s);
        boolean lobby = game == null;
        boolean host = s.token.equals(hostToken);
        s.missed = 0;
        switch (type) {
            // ---- anyone at the table
            case "act" -> {
                if (lobby) { error(conn, "not_started"); return; }
                if (paused) { error(conn, "paused"); return; }
                if (!(msg.get("a") instanceof Map<?, ?> a)) { error(conn, "bad_param"); return; }
                try {
                    commit(event("act", "seat", idx, "a", a));
                } catch (GameException e) {
                    error(conn, e.getMessage());
                    return;
                }
            }
            case "ready" -> { if (lobby) s.ready = Boolean.TRUE.equals(msg.get("on")); }
            case "helm" -> {
                String h = String.valueOf(msg.get("helm"));
                if (!lobby || !HELMS.contains(h)) return;
                if (!helmFree(h)) { if (!h.equals(s.helm)) error(conn, "helm_taken"); return; }
                commit(event("helm", "token", s.token, "helm", h));
            }
            case "rename" -> {
                String n = cleanName(String.valueOf(msg.get("name")));
                if (!lobby || n.isEmpty()) return;
                if (nameTaken(n, s)) { error(conn, "name_taken"); return; }
                commit(event("rename", "token", s.token, "name", n));
            }
            case "chat" -> { say(s, idx, msg); return; }
            case "emote" -> { emote(s, idx, msg); return; }
            // ---- the host, in the lobby
            case "settings" -> {
                if (!host || !lobby) { error(conn, "host_only"); return; }
                commit(event("settings", "settings", Settings.fromJson((Map<String, Object>) msg.get("settings")).toJson()));
            }
            case "bot" -> {
                if (!host || !lobby) { error(conn, "host_only"); return; }
                if (seats.size() >= Rules.MAX_PLAYERS) { error(conn, "room_full"); return; }
                addSeat(BOT_NAMES.stream().filter(n -> !nameTaken(n, null)).findFirst().orElse("Bot"), null, true);
            }
            case "kick" -> {
                Seat t = target(msg);
                if (!host || !lobby) { error(conn, "host_only"); return; }
                if (t == null || t == s) { error(conn, "bad_param"); return; }
                Connection c = t.conn;
                commit(event("leave", "token", t.token));
                if (c != null) c.send("{\"t\":\"kicked\"}");
            }
            case "move" -> {
                int from = num(msg, "from", -1), to = num(msg, "to", -1);
                if (!host || !lobby) { error(conn, "host_only"); return; }
                if (from < 0 || to < 0 || from >= seats.size() || to >= seats.size()) { error(conn, "bad_param"); return; }
                commit(event("move", "from", from, "to", to));
            }
            case "lock" -> {
                if (!host || !lobby) { error(conn, "host_only"); return; }
                commit(event("lock", "on", Boolean.TRUE.equals(msg.get("on"))));
            }
            case "start" -> {
                if (!host || !lobby) { error(conn, "host_only"); return; }
                if (seats.stream().anyMatch(o -> o != s && !o.bot && !o.ready)) { error(conn, "not_ready"); return; }
                try {
                    settings.roles(seats.size());
                } catch (GameException e) {
                    error(conn, e.getMessage());
                    return;
                }
                commit(event("start", "seed", RNG.nextLong()));
            }
            // ---- the host, any time or during the game
            case "host" -> {
                Seat t = target(msg);
                if (!host) { error(conn, "host_only"); return; }
                if (t == null || t.bot) { error(conn, "bad_param"); return; }
                commit(event("host", "token", t.token));
            }
            case "chatOn" -> {
                if (!host) { error(conn, "host_only"); return; }
                commit(event("chatOn", "on", Boolean.TRUE.equals(msg.get("on"))));
            }
            case "pause" -> {
                if (!host || !playing()) { error(conn, "host_only"); return; }
                paused = Boolean.TRUE.equals(msg.get("on"));
            }
            case "extend" -> {
                if (!host || !playing()) { error(conn, "host_only"); return; }
                if (left >= 0) { left += 60_000; total = Math.max(total, left); }
            }
            case "hold" -> {
                Seat t = target(msg);
                if (!host || !playing()) { error(conn, "host_only"); return; }
                if (t == null || t.bot || t.auto || t.online() && t.missed < 2) { error(conn, "still_here"); return; }
                commit(event("auto", "token", t.token, "on", true));
                if (seats.stream().filter(o -> o.auto).count() >= 2) {
                    commit(event("abort"));
                    notice("too_few");
                }
            }
            case "end" -> {
                if (!host || !playing()) { error(conn, "host_only"); return; }
                commit(event("abort"));
            }
            case "restart" -> {
                if (!host || game == null || playing()) { error(conn, "host_only"); return; }
                commit(event("restart"));
                // Whoever left during the game gives up their chair now.
                for (Seat gone : List.copyOf(seats)) if (!gone.online()) commit(event("leave", "token", gone.token));
            }
            default -> { return; }
        }
        broadcast();
    }

    private Seat target(Map<String, Object> msg) {
        int i = num(msg, "seat", -1);
        return i >= 0 && i < seats.size() ? seats.get(i) : null;
    }

    private static int num(Map<String, Object> m, String k, int def) { return m.get(k) instanceof Number n ? n.intValue() : def; }

    /**
     * A line of table talk goes out on its own, like a gesture: the table did not change, so nobody needs a new
     * state and the clock is left alone.
     */
    private void say(Seat s, int idx, Map<String, Object> msg) {
        // Control characters and the marks that turn text around have no place in a single line.
        String text = msg.get("text") instanceof String raw ? raw.replaceAll("[\\p{Cntrl}\\u2028\\u2029\\u202A-\\u202E\\u2066-\\u2069]", " ").strip() : "";
        if (text.isEmpty()) return;
        if (playing() && !chatOn) { error(s.conn, "chat_off"); return; }
        long now = System.currentTimeMillis();
        while (!s.said.isEmpty() && now - s.said.getFirst() >= CHAT_BURST_MS) s.said.removeFirst();
        if (s.said.size() >= CHAT_BURST) { error(s.conn, "chat_fast"); return; }
        s.said.addLast(now);
        if (text.length() > CHAT_LENGTH) text = text.substring(0, Character.isHighSurrogate(text.charAt(CHAT_LENGTH - 1)) ? CHAT_LENGTH - 1 : CHAT_LENGTH);
        commit(event("chat", "name", s.name, "helm", s.helm, "text", text));
        Map<String, Object> line = new LinkedHashMap<>(chat.getLast());
        line.put("t", "chat");
        line.put("seat", idx);
        everyone(Json.write(line));
    }

    /** The talk so far, once, when somebody sits down, comes back or starts watching. */
    private void sendChatLog(Connection conn) { conn.send(Json.write(Map.of("t", "chatlog", "chat", chat))); }

    /** Gestures pass through and are not kept. */
    private void emote(Seat s, int idx, Map<String, Object> msg) {
        long now = System.currentTimeMillis();
        String e = String.valueOf(msg.get("e"));
        if (!EMOTES.contains(e) || now - s.lastEmote < EMOTE_GAP_MS) return;
        int at = num(msg, "at", -1);
        if (e.equals("point") && (at < 0 || at >= seats.size() || at == idx)) return;
        s.lastEmote = now;
        everyone(Json.write(Map.of("t", "emote", "seat", idx, "e", e, "at", e.equals("point") ? at : -1)));
    }

    // ---------------------------------------------------------------- the clock

    /** Called about once a second. Runs the clock, computer players, and seats the server holds. */
    synchronized void tick(long now) {
        long dt = lastTick == 0 ? 0 : Math.max(0, Math.min(5_000, now - lastTick));
        lastTick = now;
        if (moveHost(now)) broadcast();
        if (!playing() || seats.stream().noneMatch(Seat::human) || paused) return;
        if (clockStep != game.step) startClock();
        elapsed += dt;
        if (standInForAssassin(now) || playSeats(now)) { broadcast(); return; }
        boolean waiting = waiting(now);
        if (waiting != wasWaiting) { wasWaiting = waiting; broadcast(); }
        if (!waiting && left >= 0) left = Math.max(0, left - dt);
        boolean cardsDone = game.allCardsIn() && elapsed >= MIN_QUEST_MS;
        if (!cardsDone && left != 0) return;
        for (int i = 0; i < seats.size(); i++) if (missing(i)) seats.get(i).missed++;
        commit(event("expire"));
        broadcast();
    }

    private void startClock() {
        clockStep = game.step;
        elapsed = 0;
        botDue.clear();
        Settings s = game.settings;
        long secs = switch (game.phase) {
            case ROLES -> s.reveal;
            case TEAM -> s.discuss;
            case VOTE -> s.vote;
            case QUEST -> s.quest;
            case ASSASSIN -> s.strike;
            default -> 0;
        };
        left = switch (game.phase) {
            case VOTE_RESULT -> VOTE_RESULT_MS;
            case QUEST_RESULT -> QUEST_RESULT_MS;
            default -> secs == 0 ? -1 : secs * 1000;
        };
        scene = switch (game.phase) {
            case ROLES -> OPEN_MS;
            case QUEST -> GATE_MS;
            case ASSASSIN -> MOON_MS;
            default -> 0;
        };
        if (left >= 0) left += scene;
        total = left;
    }

    /** Is the table waiting for this seat's answer right now? */
    private boolean missing(int i) {
        return switch (game.phase) {
            case TEAM -> i == game.leader;
            case VOTE -> !game.voted(i);
            case QUEST -> game.team().contains(i) && !game.played(i);
            case ASSASSIN -> i == game.striker;
            default -> false;
        };
    }

    /** Holds the clock for a while when a player the game cannot do without has just dropped out. */
    private boolean waiting(long now) {
        if (game.phase == Phase.VOTE) return false;
        for (int i = 0; i < seats.size(); i++) {
            Seat s = seats.get(i);
            if (missing(i) && !s.online() && !s.auto && now - s.offlineSince < WAIT_MS) return true;
        }
        return false;
    }

    private boolean standInForAssassin(long now) {
        if (game.phase != Phase.ASSASSIN) return false;
        Seat a = seats.get(game.striker);
        if (a.online() || !a.auto && now - a.offlineSince < WAIT_MS) return false;
        List<Integer> others = new ArrayList<>();
        for (int i = 0; i < seats.size(); i++) if (i != game.striker && game.role(i).evil() && seats.get(i).online()) others.add(i);
        if (others.isEmpty()) return false;
        commit(event("standIn", "seat", others.get(botRng.nextInt(others.size()))));
        return true;
    }

    /** Computer players and held seats answer after a short pause, whatever their role. */
    private boolean playSeats(long now) {
        boolean any = false;
        for (int i = 0; i < seats.size(); i++) {
            Seat s = seats.get(i);
            if (!s.bot && !s.auto) continue;
            long due = botDue.computeIfAbsent(i, k -> now + scene + 1200 + botRng.nextInt(2600));
            if (now < due) continue;
            int before = game.step;
            if (s.auto && game.phase == Phase.TEAM) {
                if (i == game.leader) { commit(event("skip")); return true; }
                continue;
            }
            List<Map<String, Object>> moves = s.auto && game.phase == Phase.VOTE ? heldVote(i) : Bot.moves(game, i, botRng);
            for (Map<String, Object> a : moves) {
                commit(event("act", "seat", i, "a", a));
                any = true;
            }
            if (game.step != before) return true;
        }
        return any;
    }

    /** A held seat votes with the majority of everyone else, once they have voted. */
    private List<Map<String, Object>> heldVote(int seat) {
        if (game.voted(seat)) return List.of();
        int others = 0;
        for (int i = 0; i < seats.size(); i++) if (!seats.get(i).auto && !game.voted(i)) others++;
        return others > 0 ? List.of() : List.of(Map.of("a", "vote", "ok", game.yesVotes() * 2 > seats.size() - 1));
    }

    /** When the host has been away for a while, the first player still here becomes host. */
    private boolean moveHost(long now) {
        Seat h = seats.stream().filter(s -> s.token.equals(hostToken)).findFirst().orElse(null);
        if (h != null && (h.online() || now - h.offlineSince < HOST_GRACE_MS)) return false;
        for (Seat s : seats) {
            if (s != h && s.human()) {
                commit(event("host", "token", s.token));
                return true;
            }
        }
        return false;
    }

    // ---------------------------------------------------------------- what everyone sees

    private void everyone(String text) {
        for (Seat s : seats) if (s.conn != null) s.conn.send(text);
        for (Connection c : List.copyOf(watchers.keySet())) c.send(text);
    }

    private void notice(String what) { everyone(Json.write(Map.of("t", "notice", "code", what))); }

    private void broadcast() {
        if (playing() && clockStep != game.step) startClock();
        for (int i = 0; i < seats.size(); i++) {
            Seat s = seats.get(i);
            if (s.conn != null && s.conn.isOpen()) s.conn.send(Json.write(state(i)));
        }
        if (watchers.isEmpty()) return;
        String view = Json.write(state(-1));
        for (Connection c : List.copyOf(watchers.keySet())) c.send(view);
    }

    Map<String, Object> state(int seat) {
        List<Object> list = new ArrayList<>();
        int host = -1;
        for (int i = 0; i < seats.size(); i++) {
            Seat s = seats.get(i);
            if (s.token.equals(hostToken)) host = i;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", s.name);
            m.put("helm", s.helm);
            m.put("bot", s.bot);
            m.put("online", s.online());
            m.put("away", s.missed >= 2);
            m.put("auto", s.auto);
            m.put("ready", s.bot || s.ready);
            list.add(m);
        }
        Map<String, Object> room = new LinkedHashMap<>();
        room.put("code", code);
        room.put("host", host);
        room.put("seats", list);
        room.put("watchers", List.copyOf(watchers.values()));
        room.put("locked", locked);
        room.put("chatOn", chatOn);
        room.put("settings", settings.toJson());
        room.put("suggested", settings.extraFor(Math.clamp(seats.size(), Rules.MIN_PLAYERS, Rules.MAX_PLAYERS)).stream().map(Role::name).toList());
        if (playing()) room.put("clock", Map.of("left", left, "total", total, "paused", paused, "waiting", !paused && waiting(System.currentTimeMillis())));
        if (seat >= 0 && playing()) room.put("pin", seats.get(seat).pin);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("t", "state");
        m.put("you", seat);
        m.put("room", room);
        m.put("chat", List.of()); // for pages opened before the talk had its own messages: they would stop without it
        m.put("game", game == null ? null : GameView.view(game, seat));
        return m;
    }

    private Seat seatOf(Connection conn) {
        for (Seat s : seats) if (s.conn == conn) return s;
        return null;
    }

    static void error(Connection conn, String code) { conn.send(Json.write(Map.of("t", "error", "code", code))); }

    private static String cleanName(String name) {
        String n = name == null || name.equals("null") ? "" : name.replaceAll("[\\p{Cntrl}<>]", "").strip();
        return n.length() > 14 ? n.substring(0, 14).strip() : n;
    }

    private static String newToken() {
        byte[] b = new byte[18];
        RNG.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }
}
