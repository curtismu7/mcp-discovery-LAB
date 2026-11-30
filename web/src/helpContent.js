// What the Help dialog says. Plain, and as hedged as the rest of the lab (rule 2): what was measured, what is simulated, what is UNVERIFIED.
export const HELP_SECTIONS = [
  {
    heading: "What this lab is",
    body: "A read-only MCP discovery demo. It finds MCP servers (processes, listening ports, Compose services, client configs, remote URLs), probes each reachable one for its tool metadata, flags poisoned metadata, and shows what changed between two scans — including a possible rug-pull, where a tool's metadata changed after it was first seen. Tester-tier: it detects and reports; it blocks nothing."
  },
  {
    heading: "Measured vs simulated vs UNVERIFIED",
    body: [
      "Demo mode (the default) scans fixtures and five in-process stub MCP servers on loopback; it never reads your machine. The hostile/offline/degraded classifications come from the lab's heuristics against those fixtures.",
      "Live mode (owner-run, MCP_DISCOVERY_LIVE=1) reads this machine — processes, listening ports, Docker, client configs — read-only, loopback and stdio only, secrets redacted. The hosted build is Mock only.",
      "The rug-pull detection is a diff between scans, not proof of intent; and a clean scan proves only that the lab found nothing, not that a server is safe."
    ]
  },
  {
    heading: "How to use the page",
    body: [
      "Two views, switched with the Inventory and Pipeline tab buttons. Inventory shows the summary chips, the server list (open one for detail), the diff panel and the story; Pipeline walks the scan stages.",
      "The Scan button in the top menu is the primary action on Inventory; Reset clears the inventory so the next scan is a new baseline. The mode toggle, theme, font size, Present (P), Talk track, Help and version sit in the same top menu.",
      "The status line under the header reports scan progress and the result counts (total, hostile, offline, degraded, and any suspected rug-pull)."
    ]
  },
  {
    heading: "Mode honesty",
    body: "The mode badge in the header says DEMO MODE, HOSTED SIMULATION or LIVE, and the page opens on a MOCK or REAL modal that states which. LIVE means the server is reading this machine, read-only. HOSTED SIMULATION means every server, tool and finding is synthetic, your workspace is private to this browser tab and held in memory only. If the API is unreachable the page says so, and notes that in the hosted build everything shown is still a simulation."
  },
  {
    heading: "What this lab is not",
    body: "It makes zero outbound calls beyond the servers it probes, never blocks or quarantines anything, and its poisoning flags are heuristics — a tripwire, not a verdict. Real clients were not probed for how they would react to any finding shown here."
  }
];
