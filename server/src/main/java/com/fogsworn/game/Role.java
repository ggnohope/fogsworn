package com.fogsworn.game;

/** The hidden roles, named after figures of the Arthurian legend. They differ in what they learn at the start. */
public enum Role {
    MERLIN(Side.GOOD),
    PERCIVAL(Side.GOOD),
    KNIGHT(Side.GOOD),
    ASSASSIN(Side.EVIL),
    MORGANA(Side.EVIL),
    MORDRED(Side.EVIL),
    OBERON(Side.EVIL),
    HENCHMAN(Side.EVIL);

    public final Side side;

    Role(Side side) { this.side = side; }

    public boolean evil() { return side == Side.EVIL; }
}
