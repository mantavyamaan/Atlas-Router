// Runs the page's router outside a browser: reads requests from stdin, writes its decisions to stdout.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const store = {};
const context = vm.createContext({
  console, performance, crypto: globalThis.crypto, TextEncoder,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }
});
const source = ["model_registry.js", "router_logic.js"].map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
vm.runInContext(source + "\n;globalThis.atlas = { parseTaskRequest, planExecution, saveToMemoryBank, recall, hasWord };", context);
const { atlas } = context;

(async () => {
  const out = [];
  for (const step of JSON.parse(fs.readFileSync(0, "utf8"))) {
    if (step.remember) {
      atlas.saveToMemoryBank(...step.remember);
      continue;
    }
    if (step.word) {
      out.push(atlas.hasWord(...step.word));
      continue;
    }
    const task = await atlas.parseTaskRequest(step.args);
    if (step.profile) task.workflow_profile = step.profile;
    const d = atlas.planExecution(task);
    const p = d.plan;
    out.push({
      status: d.status, escalate: d.escalate_to_human, family: task.primary_family, domain: task.domain, risk: task.risk_tier,
      complexity: task.complexity, stages: task.required_stages, profile: d.profile_used,
      model: p && p.primary_model.name, type: p && p.type, stage_models: p && p.stage_routes.map(r => r.model),
      fallbacks: p && p.fallback_models, verifiers: p && p.verifier_models, wins: d.confidence_map,
      confidence: p && p.confidence, margin: p && p.confidence_margin, first_word_ms: p && p.expected_latency_ms,
      total_ms: p && p.expected_total_ms, cost: p && p.expected_cost_usd, quality: p && p.expected_quality
    });
  }
  console.log(JSON.stringify(out));
})();
