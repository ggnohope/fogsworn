package com.fogsworn.game;

import java.util.List;

/** The numbers of the game for each player count. */
public final class Rules {
    public static final int MIN_PLAYERS = 5, MAX_PLAYERS = 10, QUESTS = 5, TO_WIN = 3, MAX_REJECTS = 5;

    private static final int[] EVIL = {2, 2, 3, 3, 3, 4};
    private static final int[][] TEAM = {
            {2, 3, 2, 3, 3},
            {2, 3, 4, 3, 4},
            {2, 3, 3, 4, 4},
            {3, 4, 4, 5, 5},
            {3, 4, 4, 5, 5},
            {3, 4, 4, 5, 5},
    };

    private Rules() {}

    public static boolean validCount(int players) { return players >= MIN_PLAYERS && players <= MAX_PLAYERS; }

    public static int evilCount(int players) { return EVIL[players - MIN_PLAYERS]; }

    /** @param quest 0 to 4 */
    public static int teamSize(int players, int quest) { return TEAM[players - MIN_PLAYERS][quest]; }

    /** How many fail cards sink the quest: one, except the fourth quest from seven players up. */
    public static int failsNeeded(int players, int quest) { return players >= 7 && quest == 3 ? 2 : 1; }

    /** The roles suggested for a table of this size. */
    public static List<Role> suggested(int players) {
        return switch (players) {
            case 5, 6 -> List.of(Role.PERCIVAL, Role.MORGANA);
            case 7 -> List.of(Role.PERCIVAL, Role.MORGANA, Role.OBERON);
            case 8 -> List.of(Role.PERCIVAL, Role.MORGANA);
            case 9 -> List.of(Role.PERCIVAL, Role.MORGANA, Role.MORDRED);
            case 10 -> List.of(Role.PERCIVAL, Role.MORGANA, Role.MORDRED, Role.OBERON);
            default -> List.of();
        };
    }
}
