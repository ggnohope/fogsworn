package com.fogsworn.game;

public enum Phase {
    /** Everyone looks at their own role. */
    ROLES,
    /** The leader picks a team while the table talks. */
    TEAM,
    VOTE,
    VOTE_RESULT,
    /** The team secretly plays success or fail. */
    QUEST,
    QUEST_RESULT,
    /** Good has three quests: the assassin names Merlin. */
    ASSASSIN,
    OVER
}
