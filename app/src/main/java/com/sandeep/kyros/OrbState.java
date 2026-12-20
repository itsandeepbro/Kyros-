package com.sandeep.kyros;

/** Native orb states shared by the router, overlay, and wake bridge. */
public enum OrbState {
    IDLE("Idle"),
    LISTENING("Listening"),
    THINKING("Thinking"),
    SPEAKING("Speaking"),
    EXECUTING("Executing");

    private final String label;

    OrbState(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    public static OrbState fromBackendMode(String mode) {
        String normalized = mode == null ? "" : mode.trim().toUpperCase();
        switch (normalized) {
            case "LISTENING":
            case "WAKE":
                return LISTENING;
            case "THINKING":
                return THINKING;
            case "SPEAKING":
                return SPEAKING;
            case "EXECUTING":
            case "TOOL":
                return EXECUTING;
            case "IDLE":
            case "PAUSED":
            default:
                return IDLE;
        }
    }
}
