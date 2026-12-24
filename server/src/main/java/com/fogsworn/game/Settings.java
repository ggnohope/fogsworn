package com.fogsworn.game;

import java.util.*;

/** What the host chooses in the lobby: optional roles and the clock of each phase (seconds). */
public final class Settings {
    public static final List<Role> OPTIONAL = List.of(Role.PERCIVAL, Role.MORGANA, Role.MORDRED, Role.OBERON);

    /** Follow the suggested roles for however many players sit down. */
    public boolean auto = true;
    public final Set<Role> extra = EnumSet.noneOf(Role.class);
    public int reveal = 20, vote = 20, quest = 20, strike = 90;
    /** Talking and picking a team; 0 = no clock. */
    public int discuss = 120;
    /** Where the friends are talking (a Discord or Zalo invite), shown as a link in the lobby. */
    public String call = "";

    public static Settings fromJson(Map<String, Object> m) {
        Settings s = new Settings();
        if (m == null) return s;
        s.auto = !Boolean.FALSE.equals(m.get("auto"));
        if (m.get("extra") instanceof Collection<?> c)
            for (Role r : OPTIONAL) if (c.contains(r.name())) s.extra.add(r);
        s.reveal = clamp(m.get("reveal"), 10, 60, s.reveal);
        s.vote = clamp(m.get("vote"), 10, 60, s.vote);
        s.quest = clamp(m.get("quest"), 10, 40, s.quest);
        s.strike = clamp(m.get("strike"), 60, 180, s.strike);
        s.discuss = m.get("discuss") instanceof Number n && n.intValue() == 0 ? 0 : clamp(m.get("discuss"), 60, 300, s.discuss);
        if (m.get("call") instanceof String c && c.matches("https://[^\\s<>\"']{4,200}")) s.call = c;
        return s;
    }

    public Map<String, Object> toJson() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("auto", auto);
        m.put("extra", extra.stream().map(Role::name).toList());
        m.put("reveal", reveal);
        m.put("discuss", discuss);
        m.put("vote", vote);
        m.put("quest", quest);
        m.put("strike", strike);
        m.put("call", call);
        return m;
    }

    private static int clamp(Object v, int lo, int hi, int def) {
        return v instanceof Number n ? Math.max(lo, Math.min(hi, n.intValue())) : def;
    }

    /** The optional roles used at a table of this size. */
    public Collection<Role> extraFor(int players) { return auto ? Rules.suggested(players) : extra; }

    /** Every role dealt at a table of this size, or an error code when they do not fit. */
    public List<Role> roles(int players) {
        if (!Rules.validCount(players)) throw new GameException("need_players");
        List<Role> evil = new ArrayList<>(List.of(Role.ASSASSIN)), good = new ArrayList<>(List.of(Role.MERLIN));
        for (Role r : extraFor(players)) (r.evil() ? evil : good).add(r);
        int evils = Rules.evilCount(players);
        if (evil.size() > evils) throw new GameException("too_many_evil");
        while (evil.size() < evils) evil.add(Role.HENCHMAN);
        while (good.size() < players - evils) good.add(Role.KNIGHT);
        good.addAll(evil);
        return good;
    }
}
