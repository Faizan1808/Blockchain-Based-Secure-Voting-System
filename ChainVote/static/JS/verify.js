(function () {
  "use strict";
  const { $, h, api, msg, clear, short, header } = UI;
  const L = VoteLib;
  header("/verify");

  let original = null,
    working = null,
    difficulty = 0,
    serverTally = null;

  async function audit(chain) {
    const t0 = performance.now();
    const chainErrors = await L.validateChain(chain, difficulty);
    const rep = await L.replay(chain);
    const problems = chainErrors.concat(rep.problems);
    render(
      chain,
      rep,
      chainErrors,
      problems,
      Math.round(performance.now() - t0),
    );
  }

  function render(chain, rep, chainErrors, problems, ms) {
    const banner = $("#banner"),
      ok = problems.length === 0;
    banner.className = "banner " + (ok ? "ok" : "bad");
    clear(banner);
    banner.append(
      ok
        ? "Chain verified: every hash, link, proof-of-work and signature is valid."
        : "TAMPERING DETECTED: " + problems.length + " problem(s) found.",
      h("small", {
        text: ok
          ? "Audit finished in " + ms + " ms."
          : problems
              .slice(0, 3)
              .map((p) => "block " + p.block + ": " + p.error)
              .join(" · "),
      }),
    );

    const stats = $("#stats");
    clear(stats);
    [
      [chain.length, "blocks"],
      [rep.total, "valid votes"],
      [rep.status, "election status"],
      // [short(chain[chain.length - 1].hash), "chain head"],
      [
  chain.length ? short(chain[chain.length - 1].hash) : "No blocks",
  "chain head"
]
    ].forEach(([v, l]) =>
      stats.append(
        h(
          "div",
          { class: "stat" },
          h("b", { text: String(v), class: l === "chain head" ? "mono" : "" }),
          h("span", { text: l }),
        ),
      ),
    );

    const tally = $("#tally");
    clear(tally);
    if (rep.config)
      rep.config.candidates.forEach((c) => {
        const n = rep.counts[c.id] || 0,
          pct = rep.total ? Math.round((n / rep.total) * 100) : 0;
        const fill = h("i");
        tally.append(
          h(
            "div",
            { class: "bar-row" },
            h(
              "div",
              { class: "bar-head" },
              h("span", { text: c.name }),
              h("span", { text: n + " (" + pct + "%)" }),
            ),
            h(
              "div",
              {
                class: "bar",
                role: "img",
                "aria-label": c.name + " " + pct + " percent",
              },
              fill,
            ),
          ),
        );
        requestAnimationFrame(() => {
          fill.style.width = pct + "%";
        });
      });

    const cmp = $("#cmp");
    if (serverTally && rep.config) {
      const same =
        rep.config.candidates.every(
          (c) =>
            (serverTally.candidates.find((x) => x.id === c.id) || {}).votes ===
            (rep.counts[c.id] || 0),
        ) && serverTally.total === rep.total;
      msg(
        cmp,
        same ? "ok" : "bad",
        same
          ? "The server's reported tally matches your independent recount."
          : "The server's reported tally does NOT match this chain.",
      );
    }

    const bad = new Set(problems.map((p) => p.block)),
      blocks = $("#blocks");
    clear(blocks);
    chain
      .slice()
      .reverse()
      .forEach((b) => {
        const names = {};
        (rep.config ? rep.config.candidates : []).forEach((c) => {
          names[c.id] = c.name;
        });
        const rows = b.transactions.map((tx) => {
          let d = {};
          try {
            d = JSON.parse(tx.data);
          } catch (_) {
            /* shown as-is */
          }
          const what =
            tx.type === "VOTE"
              ? "VOTE → " + (names[d.candidate_id] || d.candidate_id)
              : tx.type;
          return h("dd", { class: "mono" }, what + "  ·  " + short(tx.hash));
        });
        blocks.append(
          h(
            "details",
            { class: "block" + (bad.has(b.index) ? " err" : "") },
            h(
              "summary",
              {},
              h("b", { text: "#" + b.index }),
              h("span", { class: "mono", text: short(b.hash) }),
              h("span", { text: b.transactions.length + " tx" }),
              bad.has(b.index) ? h("b", { text: "⚠ invalid" }) : null,
            ),
            h(
              "div",
              { class: "body" },
              h(
                "dl",
                { class: "kv" },
                h("dt", { text: "Block hash" }),
                h("dd", { class: "mono", text: b.hash }),
                h("dt", { text: "Previous hash" }),
                h("dd", { class: "mono", text: b.prev_hash }),
                h("dt", { text: "Nonce" }),
                h("dd", { class: "mono", text: b.nonce }),
                h("dt", { text: "Transactions" }),
                rows.length ? h("dl", {}, rows) : h("dd", { text: "(none)" }),
              ),
            ),
          ),
        );
      });
  }

  // ---- Receipt verification ----
  $("#rcBtn").addEventListener("click", async () => {
    const input = $("#rc");
    const out = $("#rcMsg");
    const btn = $("#rcBtn");

    const receipt = input.value.trim().toLowerCase();

    if (!/^[0-9a-f]{64}$/.test(receipt)) {
      msg(
        out,
        "bad",
        "Invalid receipt. Enter exactly 64 hexadecimal characters.",
      );
      return;
    }

    btn.disabled = true;
    msg(out, "warn", "Searching for your receipt...");

    try {
      const result = await api("tx/" + receipt);

      if (result.status === "confirmed") {
        msg(
          out,
          "ok",
          `Vote found in blockchain block #${result.block}. Confirmations: ${result.confirmations}.`,
        );
      } else if (result.status === "pending") {
        msg(
          out,
          "warn",
          "Your vote was accepted but is waiting to be mined. Please check again shortly.",
        );
      } else {
        msg(
          out,
          "bad",
          "Receipt not found in the blockchain or pending transactions.",
        );
      }
    } catch (error) {
      console.error("Receipt verification failed:", error);
      msg(out, "bad", error.message);
    }

    btn.disabled = false;
  });

  // ---- Initial blockchain audit ----
  async function loadAudit() {
    const banner = $("#banner");
    const tamperBtn = $("#tamperBtn");
    const resetBtn = $("#resetBtn");

    try {
      banner.className = "banner";
      banner.textContent = "Auditing blockchain...";

      // Fetch the complete blockchain
      const data = await api("chain");

      if (!data || !Array.isArray(data.chain)) {
        throw new Error("Invalid blockchain response from server.");
      }

      if (data.chain.length === 0) {
        throw new Error("Blockchain is empty. No blocks available to audit.");
      }

      // Store mining difficulty
      difficulty = Number(data.difficulty);

      if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 8) {
        throw new Error("Invalid blockchain mining difficulty.");
      }

      // Keep an untouched copy for the tamper test
      original = JSON.parse(JSON.stringify(data.chain));

      // Create the working copy
      working = JSON.parse(JSON.stringify(original));

      // Get server tally for independent comparison
      try {
        serverTally = await api("results");
      } catch (error) {
        console.warn("Could not load server tally:", error);
        serverTally = null;
      }

      // Run independent browser audit
      await audit(working);

      // Enable tamper test only after successful loading
      if (tamperBtn) tamperBtn.disabled = false;

      if (resetBtn) resetBtn.disabled = true;
    } catch (error) {
      console.error("Public audit failed:", error);

      banner.className = "banner bad";
      clear(banner);

      banner.textContent = "Audit could not complete: " + error.message;

      if (tamperBtn) tamperBtn.disabled = true;
      if (resetBtn) resetBtn.disabled = true;
    }
  }

  // Start audit when the page loads
  loadAudit();
})();
