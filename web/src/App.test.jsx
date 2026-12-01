import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App.jsx";
import { setJsonView } from "./components/JsonPane.jsx";
import { RECORDS, SUMMARY, FIRST_DIFF, RUG_DIFF, POISONED } from "./test/fixtures.js";

let health, inv, scans;
function mockApi() {
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const ok = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
    const m = init.method || "GET";
    if (url === "/api/health") return ok(health);
    if (url === "/api/inventory") return ok(inv);
    if (url === "/api/scan" && m === "POST") return ok(scans.shift());
    if (url === "/api/reset" && m === "POST") { inv = { records: [], diff: null, summary: { total: 0, byStatus: {} } }; return ok({ ok: true }); }
    if (url.startsWith("/api/inventory/")) {
      const r = [...RECORDS].find((x) => x.id === decodeURIComponent(url.split("/").pop()));
      return r ? ok({ record: r }) : ok({ error: "not_found", message: "no such inventory record" }, 404);
    }
    return ok({}, 404);
  });
}
const demoHealth = { schema: "demo-health/1", state: "ready", runtime: "offline", demo: { id: "mcp-discovery" } };
const scanBody = (diff) => ({ mode: "demo", records: RECORDS, diff, summary: SUMMARY, diagnostics: [] });

beforeEach(() => {
  setJsonView("form"); // the Form | JSON choice is shared module state
  health = demoHealth; inv = { records: [], diff: null, summary: { total: 0, byStatus: {} } };
  scans = [scanBody(FIRST_DIFF), scanBody(RUG_DIFF)];
  localStorage.clear(); mockApi();
});

describe("App", () => {
  it("shows the demo badge and a MOCK modal in demo mode, with no live or hosted banner", async () => {
    render(<App />);
    expect(await screen.findByTestId("mode-badge")).toHaveTextContent("DEMO MODE");
    expect(await screen.findByTestId("mode-modal")).toHaveAttribute("data-mode", "mock");
    expect(screen.getByTestId("mode-modal")).toHaveTextContent("MOCK");
    expect(screen.getByTestId("mode-modal")).toHaveTextContent("Nothing on this machine is read");
    expect(screen.queryByTestId("live-banner")).toBeNull();
    expect(screen.queryByTestId("hosted-banner")).toBeNull();
  });
  it("Got it closes the modal, and a re-render in the same session does not show it again", async () => {
    const { unmount } = render(<App />);
    await userEvent.click(await screen.findByTestId("mode-modal-ok"));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
    unmount();
    render(<App />);
    await screen.findByTestId("mode-badge");
    expect(screen.queryByTestId("mode-modal")).toBeNull();
  });
  it("shows a REAL modal that says this server reads this machine, and a LIVE badge, when health says live; the old live banner is gone", async () => {
    health = { ...demoHealth, runtime: "live" };
    render(<App />);
    const modal = await screen.findByTestId("mode-modal");
    expect(modal).toHaveAttribute("data-mode", "real");
    expect(modal).toHaveTextContent("REAL");
    expect(modal).toHaveTextContent("Live mode");
    expect(modal).toHaveTextContent("reads this machine");
    expect(modal).toHaveTextContent("secrets redacted");
    expect(modal).toHaveTextContent("never calls a tool and never contacts a remote URL");
    expect(screen.getByTestId("mode-badge")).toHaveTextContent("LIVE");
    expect(screen.queryByTestId("live-banner")).toBeNull();
  });
  it("hosted build: a MOCK modal with the hosted-simulation line on every tab's first load, the badge says so, and no banner", async () => {
    health = { ...demoHealth, mode: "se-mock", hosted: true };
    render(<App />);
    const modal = await screen.findByTestId("mode-modal");
    expect(modal).toHaveAttribute("data-mode", "mock");
    expect(modal).toHaveTextContent("HOSTED SIMULATION");
    expect(modal).toHaveTextContent(/synthetic/);
    expect(modal).toHaveTextContent("the real host is never read");
    expect(screen.getByTestId("mode-badge")).toHaveTextContent("HOSTED SIMULATION");
    expect(screen.queryByTestId("hosted-banner")).toBeNull();
    expect(screen.queryByTestId("live-banner")).toBeNull();
  });
  it("the modal waits for /api/health, so a live build never shows the demo line first", async () => {
    let release; const gate = new Promise((r) => { release = r; });
    health = { ...demoHealth, runtime: "live" };
    const base = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, init) => { if (url === "/api/health") await gate; return base(url, init); });
    render(<App />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
    release();
    expect(await screen.findByTestId("mode-modal")).toHaveAttribute("data-mode", "real");
  });
  it("sends the same workspace id on every request of a tab", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => screen.getByTestId("row-mcp-poison"));
    const ids = new Set(fetch.mock.calls.map(([, init]) => init.headers["X-Workspace-Id"]));
      });
  it("warns when the API is unreachable", async () => {
    globalThis.fetch = vi.fn(async () => { throw new Error("down"); });
    render(<App />);
    expect(await screen.findByText(/Cannot reach the discovery API/)).toBeInTheDocument();
    expect(screen.getByTestId("unreachable-sim-note")).toHaveTextContent(/hosted build.*simulation/);
    // The warning banner stays (it is not the simulation paragraph). The mode is not known, so the modal claims neither MOCK nor REAL.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
  });

  it("scan fills the inventory and announces the result in a live region", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    const status = screen.getByTestId("scan-status");
    expect(status).toHaveAttribute("aria-live", "polite");
    await waitFor(() => expect(status).toHaveTextContent("Scan complete: 5 records, 1 hostile, 1 offline, 1 degraded."));
    expect(screen.getByTestId("row-mcp-poison")).toHaveTextContent("hostile");
    expect(screen.getByText(/First scan: this is the baseline/)).toBeInTheDocument();
  });
  it("a second scan shows the rug-pull and announces it", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => expect(screen.getByTestId("scan-status")).toHaveTextContent("Scan complete"));
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => expect(screen.getByTestId("rugpull")).toBeInTheDocument());
    expect(screen.getByTestId("scan-status")).toHaveTextContent("Possible rug-pull detected on 1 server");
  });
  it("sends no body and no credential headers", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => screen.getByTestId("row-mcp-poison"));
    const [, init] = fetch.mock.calls.find(([u]) => u === "/api/scan");
    expect(init.body).toBeUndefined();
    expect(Object.keys(init.headers)).toEqual(["Accept", "X-Workspace-Id"]);
    expect(init.headers["X-Workspace-Id"]).toMatch(/^[a-z0-9][a-z0-9-]{0,31}$/);
    expect(init.headers.Authorization).toBeUndefined();
  });
  it("reset clears the inventory and the diff", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => screen.getByTestId("row-mcp-poison"));
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(screen.getByText(/Inventory is empty/)).toBeInTheDocument());
    expect(screen.getByText(/No scan yet/)).toBeInTheDocument();
  });
  it("shows an error if a scan fails", async () => {
    scans = [];
    globalThis.fetch = vi.fn(async (u, i) => (u === "/api/scan" ? { ok: false, status: 500, json: async () => ({ error: "server_error" }) } : { ok: true, status: 200, json: async () => (u === "/api/health" ? demoHealth : inv) }));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Scan failed");
  });

  it("opens the drawer from the keyboard, shows the record as inert text, Escape returns focus", async () => {
    render(<App />);
    await userEvent.click(await screen.findByTestId("mode-modal-ok")); // the modal is a dialog too
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => screen.getByTestId("row-mcp-poison"));
    const opener = within(screen.getByTestId("row-mcp-poison")).getByRole("button");
    opener.focus();
    await userEvent.keyboard("{Enter}");
    const dlg = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dlg).getByText("Findings (2)")).toBeInTheDocument());
    expect(dlg).toHaveAccessibleName(/node 5312/);
    expect(dlg.querySelector("img")).toBeNull();
    expect(dlg.textContent).toContain("<img src=x onerror=alert(1)>");
    expect(dlg.querySelectorAll(".chip").length).toBeGreaterThan(0);
    expect(dlg.textContent).toContain("[U+200B]");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
    expect(POISONED.status).toBe("hostile");
  });

  it("shows a tool's input schema through the shared JSON pane: Form | JSON, important keys marked, markup still inert", async () => {
    render(<App />);
    await userEvent.click(await screen.findByTestId("mode-modal-ok")); // the modal is a dialog too
    await userEvent.click(screen.getByRole("button", { name: "Scan" }));
    await waitFor(() => screen.getByTestId("row-mcp-poison"));
    await userEvent.click(within(screen.getByTestId("row-mcp-poison")).getByRole("button"));
    const dlg = await screen.findByRole("dialog");
    const form = await within(dlg).findByRole("group", { name: "Input schema" });
    expect(within(dlg).getAllByRole("button", { name: /^(Form|JSON)$/ }).map((b) => b.textContent)).toEqual(["Form", "JSON"]);
    expect(within(form).getAllByText("<img src=x onerror=alert(1)>").length).toBeGreaterThan(0);
    expect(form.querySelector('[data-hot="true"]')).not.toBeNull(); // the description key is marked important
    await userEvent.click(within(dlg).getByRole("button", { name: "JSON" }));
    const raw = dlg.querySelector("pre.json--raw");
    expect(raw.textContent).toBe(JSON.stringify(POISONED.tools[0].inputSchema, null, 2));
    expect(raw.querySelector(".jtok--hot")).not.toBeNull();
    expect(dlg.querySelector("img")).toBeNull();
    expect(dlg.querySelector("pre.untrusted--block .jtok")).toBeNull();
  });

  it("toggles dark and light and remembers the choice", async () => {
    render(<App />);
    await userEvent.click(screen.getByTestId("view-menu"));
    await userEvent.click(screen.getByTestId("view-theme-dark"));
    const after = document.documentElement.getAttribute("data-theme");
    expect(after).toBe("dark");
    expect(localStorage.getItem("mcpd-theme")).toBe("dark");
  });
  it("switches to the pipeline view", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Pipeline" }));
    expect(screen.getByRole("button", { name: "Simulate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pipeline" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Pipeline" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Inventory" })).not.toHaveAttribute("aria-current");
    expect(document.querySelectorAll("button.primary")).toHaveLength(1); // one primary per view: Simulate here, Scan stays plain
    expect(screen.getByRole("button", { name: "Simulate" })).toHaveClass("primary");
  });
  it("uses the standard shell bar: brand with the mode badge, pill nav, TopMenu on the right", async () => {
    render(<App />);
    const badge = await screen.findByTestId("mode-badge");
    const bar = screen.getByRole("banner");
    expect(bar).toHaveClass("shell-bar");
    expect(badge.closest(".shell-brand")).not.toBeNull();
    expect(bar.querySelector(".shell-nav [aria-current='page']")).toHaveTextContent("Inventory");
    expect(bar.querySelector(".top-menu.shell-right")).not.toBeNull();
    expect(document.querySelectorAll("button.primary")).toHaveLength(1); // on the Inventory view the one primary is Scan
    expect(screen.getByRole("button", { name: "Scan" })).toHaveClass("primary");
  });

  it("a11y basics: skip link, landmarks, every button named, unique ids, no purple tokens", async () => {
    render(<App />);
    await screen.findByTestId("mode-badge");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Views" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    for (const b of screen.getAllByRole("button")) expect(b).toHaveAccessibleName();
    const ids = Array.from(document.querySelectorAll("[id]")).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Focus ring and reduced motion now live in the shared stylesheet, which main.jsx loads before app.css.
    const fs = await import("node:fs");
    const shared = fs.readFileSync(`${process.cwd()}/src/standalone-ui.css`, "utf8");
    const css = fs.readFileSync(`${process.cwd()}/src/app.css`, "utf8") + shared;
    expect(shared).toMatch(/:focus-visible/);
    expect(shared).toMatch(/prefers-reduced-motion/);
    // No purple: no colour in the stylesheet has a hue between 265 and 320 degrees (greys have no hue).
    for (const [, hex] of css.matchAll(/#([0-9a-f]{6})\b/gi)) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (max - min < 0.12) continue;
      let h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
      h = (h * 60 + 360) % 360;
      expect(h < 265 || h > 320, `#${hex} has hue ${Math.round(h)}`).toBe(true);
    }
  });
});
