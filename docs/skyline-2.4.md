# Skyline 2.4 · Room controls and research

Starting point 988b939, reviewed December 16, 2026. The changes keep the existing Skyline shell, original Pair presets, user placements, source URLs, account boundaries and event-specific college Top 25 filters.

## Interaction references

The following documentation was checked December 16, 2026. These are design references. The proposed benefits need testing on a physical Quest 3.

| Source | Documented pattern | Application in Skyline | Remaining question |
| --- | --- | --- | --- |
| [Apple spatial layout](https://developer.apple.com/design/human-interface-guidelines/spatial-layout/) | Limit simultaneous windows and support indirect input. | Bring the two side screens forward together. The familiar trigger and pinch targets remain active. | Is looking between those two surfaces easier than reading the whole room? |
| [Microsoft mixed reality comfort](https://learn.microsoft.com/en-us/windows/mixed-reality/design/comfort) | Group important content at similar depths. | Both side monitors share a radius of about 1.86 m, consistent with the previous reading distance. | The guidance covers other hardware. Check spacing and legibility in both Quest modes. |
| [TradingView screener](https://www.tradingview.com/support/solutions/43000718885-tradingview-screeners-walkthrough/) | Make each numeric column sortable from its heading. | Sort Agentic targets by planned weight or an observed factor score. Open a row and return to the same page. | This is a small comparison of planned names. Missing evidence limits coverage. |

## Verification paths

- **Investments**. Choose Compare for Apex research and Agentic targets. Selecting a stock brings its wall forward. From Agentic mix, open Factors and sort by a heading. A score of zero remains visible. A dash means there is no accepted score. No single date means the supporting records lack one unambiguous date. Score bars share the same 0–10 scale. Dates refer to the evidence, and the plan has its own timestamp.
- **Operations**. Daily pairs the action queue and Today. Compare the queue with Operations HQ. Only exact matches from the project's resolved-blocker list are suppressed. A revised blocker must reappear. Open a matching item to check the original wording and published steps.
- **Sports**. Clubs puts the league selector beside fantasy and pools. Selecting a board restores its score view. In NFL archive, the same control pairs Weeks and Offense. Verify no local league summaries remain visible on departure.
- **Study**. Mark a quick card Again, start the timer and open Review from the timer. Clear the card and return to All cards. The deadline stays fixed. Course-bank practice keeps its own results.
- **Every room**. Check Room, Pair, single-screen focus and both dock sides with a controller and hand pinch. Move a monitor, change reading layouts, return to Room and confirm the monitor retained its placement. Check the device log separately from emulator output.

Node tests use synthetic records. The local emulator can replay the six published feeds with optional sources offline. Keep screenshots, captured feeds and device records outside this repository.
