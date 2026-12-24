package com.fogsworn.game;

/** A move the rules do not allow. The message is an error code the client translates. */
public class GameException extends RuntimeException {
    public GameException(String code) { super(code); }
}
