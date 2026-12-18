# Matchday 1.78.8 ownership recovery

The actual check page confirmed installed 1.78.7 at 18:00 UTC, with collector state in-use, one retained source page at version 1.78.0, no current worker, and no fresh directory. Browser window inventory showed no separate source window. This remained a failed automatic-collection check.

When a retained collector window no longer has exclusive source ownership, maintenance now relinquishes that window untouched and creates one fresh minimized collector. It neither moves, navigates, minimizes nor closes any page in the old window. Replacements are bounded for 30 minutes across restarts. An exclusive restored/focused collector still pauses, respecting deliberate user inspection. Closed-window cooldowns and all source data/settings remain intact.

This build also includes the follow-through clock normalization, team-image player mapping and matched display names for league badges. Automated and actual multi-game evidence pending.

Subsequent fixes and consolidated installed observations are recorded in verification-1.78.13.md; the failures above remain part of the evidence.
