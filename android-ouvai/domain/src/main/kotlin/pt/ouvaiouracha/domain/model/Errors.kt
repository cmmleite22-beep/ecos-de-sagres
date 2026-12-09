package pt.ouvaiouracha.domain.model

/** Motivos de erro que o servidor devolve (ver functions-ouvai/src/validation.ts) mais os de ligação. */
enum class ErrorReason(val code: String) {
    UNAUTHENTICATED("unauthenticated"),
    INVALID_NAME("invalid-name"),
    INVALID_AVATAR("invalid-avatar"),
    INVALID_LANG("invalid-lang"),
    INVALID_MODES("invalid-modes"),
    INVALID_MAX("invalid-max"),
    INVALID_ROUNDS("invalid-rounds"),
    INVALID_PIN("invalid-pin"),
    PIN_NOT_FOUND("pin-not-found"),
    ROOM_FULL("room-full"),
    GAME_STARTED("game-started"),
    KICKED("kicked"),
    INVALID_PLAYER("invalid-player"),
    NAME_TAKEN("name-taken"),
    TOO_MANY_ATTEMPTS("too-many-attempts"),
    NOT_MEMBER("not-member"),
    NOT_HOST("not-host"),
    NOT_ENOUGH_PLAYERS("not-enough-players"),
    BAD_STATE("bad-state"),
    MODES_NOT_READY("modes-not-ready"),
    TOO_EARLY("too-early"),
    TOO_LATE("too-late"),
    ALREADY_ANSWERED("already-answered"),
    INVALID_ANSWER("invalid-answer"),
    NOT_YOUR_TURN("not-your-turn"),
    PIN_EXHAUSTED("pin-exhausted"),
    NEEDS_UNLOCK("needs-unlock"),
    INVALID_PURCHASE("invalid-purchase"),
    PURCHASE_LIMIT("purchase-limit"),
    NETWORK("network"),
    NOT_CONFIGURED("not-configured"),
    UNKNOWN("internal");

    companion object {
        fun fromCode(code: String?): ErrorReason = entries.firstOrNull { it.code == code } ?: UNKNOWN
    }
}

class GameException(val reason: ErrorReason, cause: Throwable? = null) : Exception(reason.code, cause)
