package com.fogsworn.lobby;

import com.fogsworn.game.Phase;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class RoomTest {
    static final class Fake implements Connection {
        final List<Map<String, Object>> got = new ArrayList<>();
        boolean open = true;
        public void send(String text) { if (open) got.add(Json.parseObject(text)); }
        public boolean isOpen() { return open; }
        public void close() { open = false; }

        Map<String, Object> last(String type) {
            for (int i = got.size() - 1; i >= 0; i--) if (type.equals(got.get(i).get("t"))) return got.get(i);
            return null;
        }
        String error() { return last("error") == null ? null : (String) last("error").get("code"); }
        String token() { return (String) last("joined").get("token"); }
        int you() { return ((Number) last("state").get("you")).intValue(); }
        @SuppressWarnings("unchecked") Map<String, Object> room() { return (Map<String, Object>) last("state").get("room"); }
        @SuppressWarnings("unchecked") Map<String, Object> game() { return (Map<String, Object>) last("state").get("game"); }
        @SuppressWarnings("unchecked") Map<String, Object> seat(int i) { return ((List<Map<String, Object>>) room().get("seats")).get(i); }
    }

    static final class MemoryStore implements Store {
        final Map<String, List<Map<String, Object>>> rooms = new HashMap<>();
        public void append(String code, Map<String, Object> e) { rooms.computeIfAbsent(code, k -> new ArrayList<>()).add(Json.parseObject(Json.write(e))); }
        public void delete(String code) { rooms.remove(code); }
        public Map<String, List<Map<String, Object>>> loadAll() { return rooms; }
    }

    final MemoryStore store = new MemoryStore();
    final Room room = Room.create("TESTS", store);
    final List<Fake> players = new ArrayList<>();
    long now = System.currentTimeMillis();

    Fake join(String name) {
        Fake f = new Fake();
        room.join(f, name, null, null);
        players.add(f);
        return f;
    }

    void send(Fake f, Object... kv) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        room.handle(f, m);
    }

    /** Seats {@code n} friends and starts; the first one is the host. */
    void start(int n) {
        for (int i = 0; i < n; i++) join("P" + i);
        for (int i = 1; i < n; i++) send(players.get(i), "t", "ready", "on", true);
        send(players.getFirst(), "t", "start");
        assertNotNull(room.game(), "started: " + players.getFirst().error());
    }

    void seconds(int s) { for (int i = 0; i < s * 2; i++) room.tick(now += 500); }

    @Test
    void namesAndHelmsAreUnique() {
        Fake a = join("Lan"), b = join("Lan"), c = join("  ");
        assertEquals("Lan", a.seat(0).get("name"));
        assertEquals("Lan 2", c.seat(1).get("name"));
        assertEquals("Player 3", c.seat(2).get("name"));
        send(b, "t", "helm", "helm", "raven");
        assertEquals("helm_taken", b.error());
        send(b, "t", "helm", "helm", "owl");
        assertEquals("owl", b.seat(1).get("helm"));
    }

    @Test
    void startNeedsEnoughReadyPlayersAndTheHost() {
        for (int i = 0; i < 4; i++) join("P" + i);
        for (Fake f : players) send(f, "t", "ready", "on", true);
        send(players.get(0), "t", "start");
        assertEquals("need_players", players.get(0).error());
        Fake e = join("P4");
        send(e, "t", "start");
        assertEquals("host_only", e.error());
        send(players.get(0), "t", "start");
        assertEquals("not_ready", players.get(0).error());
        send(e, "t", "ready", "on", true);
        send(players.get(0), "t", "start");
        assertNotNull(room.game());
    }

    @Test
    void theEleventhGuestAndLatecomersWatch() {
        for (int i = 0; i < 10; i++) join("P" + i);
        assertEquals(-1, join("Late").you());
        for (int i = 1; i < 10; i++) send(players.get(i), "t", "ready", "on", true);
        send(players.getFirst(), "t", "start");
        Fake w = join("Later");
        assertEquals(-1, w.you());
        assertFalse(w.game().containsKey("me"));
        assertFalse(w.room().containsKey("pin"));
        send(w, "t", "act", "a", Map.of("a", "ready"));
        assertFalse(room.game().isReady(0));
    }

    @Test
    void comingBackKeepsTheSeatAndASecondTabTakesOver() {
        start(5);
        Fake old = players.get(2);
        String token = old.token();
        Object role = ((Map<?, ?>) old.game().get("me")).get("role");
        room.disconnect(old);
        assertEquals(false, players.getFirst().seat(2).get("online"));
        Fake back = new Fake();
        room.join(back, null, null, token);
        assertEquals(2, back.you());
        assertEquals(role, ((Map<?, ?>) back.game().get("me")).get("role"));
        Fake tab = new Fake();
        room.join(tab, null, null, token);
        assertNotNull(back.last("replaced"));
        assertFalse(back.open);
        assertEquals(2, tab.you());
    }

    @Test
    void theSeatCodeWorksOnANewDeviceAndLocksAfterFiveMisses() {
        start(5);
        String pin = (String) players.get(3).room().get("pin");
        Fake phone = join("Phone");
        send(phone, "t", "claim", "pin", pin);
        assertEquals(3, phone.you());
        Set<String> pins = new HashSet<>();
        for (int i = 0; i < 5; i++) pins.add((String) (i == 3 ? phone : players.get(i)).room().get("pin"));
        String wrong = "0000";
        while (pins.contains(wrong)) wrong = String.format("%04d", Integer.parseInt(wrong) + 1);
        Fake thief = join("Thief");
        for (int i = 0; i < 4; i++) { send(thief, "t", "claim", "pin", wrong); assertEquals("pin_wrong", thief.error()); }
        send(thief, "t", "claim", "pin", wrong);
        assertEquals("pin_locked", thief.error());
        send(thief, "t", "claim", "pin", pin);
        assertEquals("pin_locked", thief.error());
        assertEquals(-1, thief.you());
    }

    @Test
    void walkingOutWhileRolesAreReadDealsAgain() {
        start(6);
        room.leave(players.get(4));
        assertNull(room.game());
        assertEquals("redeal", players.getFirst().last("notice").get("code"));
        assertEquals(5, ((List<?>) players.getFirst().room().get("seats")).size());
    }

    @Test
    void theClockMovesTheGameOnAndPauseStopsIt() {
        start(5);
        send(players.getFirst(), "t", "pause", "on", true);
        seconds(60);
        assertEquals(Phase.ROLES, room.game().phase);
        send(players.get(1), "t", "act", "a", Map.of("a", "ready"));
        assertEquals("paused", players.get(1).error());
        send(players.getFirst(), "t", "pause", "on", false);
        seconds(22 + (int) (Room.OPEN_MS / 1000));
        assertEquals(Phase.TEAM, room.game().phase);
        send(players.getFirst(), "t", "extend");
        seconds(125);
        assertEquals(Phase.TEAM, room.game().phase);
        seconds(60);
        assertEquals(Phase.VOTE, room.game().phase);
    }

    private void act(int seat, Object... kv) {
        Map<String, Object> a = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) a.put((String) kv[i], kv[i + 1]);
        send(players.get(seat), "t", "act", "a", a);
    }

    private void sendTeam() {
        if (room.game().phase == Phase.ROLES) for (int i = 0; i < players.size(); i++) act(i, "a", "ready");
        int l = room.game().leader, n = players.size();
        for (int i = 0; i < room.game().teamSize(); i++) act(l, "a", "pick", "seat", (l + i) % n);
        act(l, "a", "propose");
        for (int i = 0; i < n; i++) act(i, "a", "vote", "ok", true);
        for (int i = 0; i < n; i++) act(i, "a", "ready");
        assertEquals(Phase.QUEST, room.game().phase);
    }

    @Test
    void cardsStayDownForEightSecondsEvenWhenAllAreIn() {
        start(5);
        sendTeam();
        for (int s : room.game().team()) act(s, "a", "card", "ok", true);
        assertTrue(room.game().allCardsIn());
        seconds(6);
        assertEquals(Phase.QUEST, room.game().phase);
        seconds(3);
        assertEquals(Phase.QUEST_RESULT, room.game().phase);
    }

    private long left() { return ((Number) ((Map<?, ?>) players.getFirst().room().get("clock")).get("left")).longValue(); }

    @Test
    void cutscenesDoNotEatTheTimeForRolesAndCards() {
        start(5);
        assertEquals(room.game().settings.reveal * 1000 + Room.OPEN_MS, left());
        seconds(room.game().settings.reveal + 4);
        assertEquals(Phase.ROLES, room.game().phase);
        sendTeam();
        assertEquals(room.game().settings.quest * 1000 + Room.GATE_MS, left());
        seconds(room.game().settings.quest + 3);
        assertEquals(Phase.QUEST, room.game().phase);
        seconds(3);
        assertEquals(Phase.QUEST_RESULT, room.game().phase);
    }

    @Test
    void computerPlayersWaitForTheCutscene() {
        for (int round = 0; round < 20; round++) {
            Room r = Room.create("OPEN" + round, store);
            Fake me = new Fake();
            r.join(me, "Me", "fish", null);
            for (int i = 1; i < 7; i++) r.handle(me, Map.of("t", "bot"));
            r.handle(me, Map.of("t", "start"));
            long t = now;
            r.tick(t);
            for (long end = t + Room.OPEN_MS; t < end; ) r.tick(t += 500);
            for (int i = 1; i < 7; i++) assertFalse(r.game().isReady(i));
            for (int i = 0; i < 20_000 && r.game().phase != Phase.QUEST; i++) r.tick(t += 500);
            for (long end = t + Room.GATE_MS - 500; t < end; ) r.tick(t += 500);
            assertEquals(0, r.game().cardsIn());
        }
    }

    @Test
    void theBloodMoonDoesNotEatTheHuntersTime() {
        start(5);
        for (int q = 0; q < 3; q++) {
            sendTeam();
            for (int s : room.game().team()) act(s, "a", "card", "ok", true);
            seconds(9);
            for (int i = 0; i < 5; i++) act(i, "a", "ready");
        }
        assertEquals(Phase.ASSASSIN, room.game().phase);
        assertEquals(room.game().settings.strike * 1000 + Room.MOON_MS, left());
        seconds(room.game().settings.strike + 3);
        assertEquals(Phase.ASSASSIN, room.game().phase);
        seconds(3);
        assertEquals(Phase.OVER, room.game().phase);
    }

    @Test
    void aComputerAssassinWaitsForTheBloodMoon() {
        int hunts = 0;
        for (int round = 0; round < 60 && hunts < 5; round++) {
            Room r = Room.create("MOON" + round, store);
            Fake me = new Fake();
            r.join(me, "Me", "fish", null);
            for (int i = 1; i < 7; i++) r.handle(me, Map.of("t", "bot"));
            r.handle(me, Map.of("t", "start"));
            long t = now;
            for (int i = 0; i < 20_000 && !r.game().over() && r.game().phase != Phase.ASSASSIN; i++) r.tick(t += 500);
            if (r.game().over() || r.game().striker == 0) continue;
            hunts++;
            for (long end = t + Room.MOON_MS; t < end; ) r.tick(t += 500);
            assertEquals(Phase.ASSASSIN, r.game().phase);
        }
        assertEquals(5, hunts);
    }

    @Test
    void theClockWaitsAMinuteForALostLeaderThenMovesOn() {
        start(5);
        for (int i = 0; i < 5; i++) act(i, "a", "ready");
        int leader = room.game().leader;
        // Uses the real clock for "offline since", so start ticking from now.
        now = System.currentTimeMillis();
        room.disconnect(players.get(leader));
        seconds(55);
        Fake other = players.get((leader + 1) % 5);
        assertEquals(true, ((Map<?, ?>) other.last("state").get("room")) != null);
        assertEquals(Phase.TEAM, room.game().phase);
        seconds(130);
        assertEquals(Phase.VOTE, room.game().phase);
    }

    @Test
    void aHeldSeatIsSkippedAsLeaderAndGivesWayWhenItsPlayerReturns() {
        start(6);
        for (int i = 0; i < 6; i++) act(i, "a", "ready");
        int leader = room.game().leader;
        Fake gone = players.get(leader);
        String token = gone.token();
        Fake host = players.get(leader == 0 ? 1 : 0);
        if (leader == 0) send(gone, "t", "host", "seat", 1);
        send(host, "t", "hold", "seat", leader);
        assertEquals("still_here", host.error());
        room.disconnect(gone);
        send(host, "t", "hold", "seat", leader);
        assertEquals(true, host.seat(leader).get("auto"));
        seconds(6);
        assertEquals((leader + 1) % 6, room.game().leader);
        assertEquals(0, room.game().rejects);
        room.join(new Fake(), null, null, token);
        assertEquals(false, host.seat(leader).get("auto"));
    }

    @Test
    void twoHeldSeatsEndTheGameWithoutAWinner() {
        start(7);
        for (int s : new int[] {3, 4}) {
            room.disconnect(players.get(s));
            send(players.getFirst(), "t", "hold", "seat", s);
        }
        assertEquals(Phase.OVER, room.game().phase);
        assertNull(room.game().winner);
        send(players.getFirst(), "t", "restart");
        assertNull(room.game());
        assertEquals(5, ((List<?>) players.getFirst().room().get("seats")).size());
    }

    @Test
    void theHostMovesOnAfterHalfAMinute() {
        for (int i = 0; i < 3; i++) join("P" + i);
        now = System.currentTimeMillis();
        room.disconnect(players.getFirst());
        seconds(25);
        assertEquals(0, players.get(1).room().get("host"));
        seconds(10);
        assertEquals(1, players.get(1).room().get("host"));
    }

    @Test
    void onePersonAndBotsPlayAWholeGame() {
        for (int n = 5; n <= 10; n++) {
            Room r = Room.create("BOT" + n, store);
            Fake me = new Fake();
            r.join(me, "Me", "fish", null);
            for (int i = 1; i < n; i++) r.handle(me, Map.of("t", "bot"));
            r.handle(me, Map.of("t", "start"));
            assertNotNull(r.game());
            long t = now;
            for (int i = 0; i < 20_000 && !r.game().over(); i++) r.tick(t += 500);
            assertTrue(r.game().over(), n + " seats stuck in " + r.game().phase);
            assertNotNull(r.game().winner);
        }
    }

    @Test
    void aRestartReplaysTheRoomExactly() {
        start(8);
        sendTeam();
        for (int s : room.game().team()) act(s, "a", "card", "ok", true);
        seconds(9);
        Room again = Room.load("TESTS", store.rooms.get("TESTS"), Store.NONE);
        assertEquals(Json.write(com.fogsworn.game.GameView.view(room.game(), 2)), Json.write(com.fogsworn.game.GameView.view(again.game(), 2)));
        Fake back = new Fake();
        again.join(back, null, null, players.get(2).token());
        assertEquals(2, back.you());
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> log(Fake f) { return (List<Map<String, Object>>) f.last("chatlog").get("chat"); }

    @Test
    void everyoneHearsALineSaidDuringTheGameAndNothingElseIsSent() {
        start(5);
        Fake watcher = join("Guest");
        int states = players.get(3).got.size();
        long step = room.game().step;
        send(players.get(1), "t", "chat", "text", " tôi nghi  P3 \n");
        for (Fake f : players) {
            assertEquals("tôi nghi  P3", f.last("chat").get("text"));
            assertEquals(1, ((Number) f.last("chat").get("seat")).intValue());
            assertEquals(1, ((Number) f.last("chat").get("part")).intValue());
        }
        assertNotNull(watcher.last("chat"));
        assertEquals(states + 1, players.get(3).got.size(), "one short message, no new state");
        assertEquals(step, room.game().step);
    }

    @Test
    void theHostClosesAndOpensTheChatAtAnyTime() {
        join("Host");
        send(players.getFirst(), "t", "chatOn", "on", false);
        assertEquals(false, players.getFirst().room().get("chatOn"));
        send(players.getFirst(), "t", "chat", "text", "the lobby is always open");
        assertNotNull(players.getFirst().last("chat"));
        for (int i = 1; i < 5; i++) { join("P" + i); send(players.get(i), "t", "ready", "on", true); }
        send(players.getFirst(), "t", "start");
        send(players.get(2), "t", "chat", "text", "hello");
        assertEquals("chat_off", players.get(2).error());
        assertNull(players.get(2).last("chat"));
        send(players.get(2), "t", "chatOn", "on", true);
        assertEquals("host_only", players.get(2).error());
        send(players.getFirst(), "t", "chatOn", "on", true);
        send(players.get(2), "t", "chat", "text", "hello");
        assertEquals("hello", players.get(4).last("chat").get("text"));
    }

    @Test
    void watchersOnlyRead() {
        start(5);
        Fake watcher = join("Guest");
        send(watcher, "t", "chat", "text", "Merlin is P2!");
        assertNull(players.getFirst().last("chat"));
        assertNull(watcher.last("chat"));
        send(watcher, "t", "chatOn", "on", false);
        assertEquals(true, players.getFirst().room().get("chatOn"));
    }

    @Test
    void talkingTooFastIsHeldBackForThatPlayerOnly() {
        start(5);
        for (int i = 0; i < Room.CHAT_BURST; i++) send(players.get(1), "t", "chat", "text", "line " + i);
        assertNull(players.get(1).error());
        send(players.get(1), "t", "chat", "text", "one too many");
        assertEquals("chat_fast", players.get(1).error());
        assertEquals("line " + (Room.CHAT_BURST - 1), players.get(3).last("chat").get("text"));
        send(players.get(2), "t", "chat", "text", "my turn");
        assertEquals("my turn", players.get(3).last("chat").get("text"));
    }

    @Test
    void comingBackShowsWhatWasSaid() {
        start(5);
        send(players.get(1), "t", "chat", "text", "before");
        Fake old = players.get(2);
        room.disconnect(old);
        send(players.get(1), "t", "chat", "text", "while you were away");
        Fake back = new Fake();
        room.join(back, null, null, old.token());
        assertEquals(List.of("before", "while you were away"), log(back).stream().map(c -> c.get("text")).toList());
        // The same after the server restarted, and for somebody who only watches.
        Room again = Room.load("TESTS", store.rooms.get("TESTS"), Store.NONE);
        Fake guest = new Fake();
        again.join(guest, "Guest", null, null);
        assertEquals(log(back), log(guest));
    }

    @Test
    void linesAreCutToLengthAndOldOnesFallAway() {
        for (int i = 0; i < 10; i++) join("P" + i);
        send(players.getFirst(), "t", "chat", "text", "x".repeat(239) + "\uD83D\uDE00!");
        assertEquals("x".repeat(239), players.getFirst().last("chat").get("text"), "never half an emoji");
        List<Map<String, Object>> events = new ArrayList<>(store.rooms.get("TESTS"));
        for (int i = 0; i < 250; i++) events.add(Map.of("e", "chat", "name", "P1", "helm", "stag", "text", "n" + i));
        Room full = Room.load("TESTS", events, Store.NONE);
        Fake guest = new Fake();
        full.join(guest, "Late", null, null);
        assertEquals(Room.CHAT_KEPT, log(guest).size());
        assertEquals("n249", log(guest).getLast().get("text"));
    }
}
