# Emergency recovery guide

| Problem | What to do |
|---|---|
| Player refreshed or closed the browser | Reopen the link. The session restores itself; points live on the server. |
| Player's phone died / storage cleared | New phone → "Rejoin existing session" → squad code + their 6-digit recovery PIN (shown in the squad lobby). A teammate can read out the code. |
| PIN forgotten | Not recoverable by design. They can watch a teammate's screen; the squad keeps playing. |
| Captain disconnected mid-round | After about 25 s teammates see "Captain disconnected — Take over". One tap makes them captain. Split clues redeal to connected phones automatically. |
| Venue Wi-Fi drops | Press PAUSE (from any device with the host page, mobile data works). Resume when back; no time is lost. Phones show "Reconnecting" and resync alone. |
| Host laptop crashes | Nothing stops. Open `/host/` on any device and enter the passphrase. |
| Projector browser closed | Reopen from the host dashboard ("Open projector display"). It resyncs to the current phase. |
| A round started badly | EXTEND ROUND, or EMERGENCY SKIP ROUND to move on. |
| False start | Advanced controls → Reset event (type RESET). Scores clear, squads stay, back to lobby. |
| "Wrong host passphrase" lockout | Eight wrong tries lock the host page for 60 seconds. Wait, then retry. Change it with `npm run db:migrate` (new HOST_SECRET). |
| Database unreachable for everyone | Check the Supabase project is not paused (dashboard). Scores persist; when it is back, press RESUME if you paused. |
| Leaked projector link | Advanced controls → New projector key. |
| Question-bank health is red | Run `npm run db:seed` again. |

Scores cannot be edited from any browser: every answer is checked in the database, each challenge can be resolved once per squad, and late or duplicate submissions are rejected.
