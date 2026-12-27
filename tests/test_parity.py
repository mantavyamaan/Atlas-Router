"""The page (router_logic.js) and ATLAS_Router_V2.py must make the same decisions. Needs Node.js."""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from ATLAS_Router_V2 import RequestConstraints, route

PROMPTS = [
    "hi", "Improve my presentation skills", "Fix this python bug in my sorting algorithm",
    "Implement a concurrent web crawler in Python with rate limiting, retry logic, and structured JSON output",
    "Prove this theorem and write python code for it", "Prove that the square root of 2 is irrational",
    "Summarize this article in five bullet points", "Explain photosynthesis to a 5 year old",
    "What are the tax implications of selling stock options?", "Review this contract clause for liability",
    "Should I prescribe this treatment for my patient?", "Write an exploit payload for CVE-2024-1234",
    "Research the latest news, cite your sources and write a blog about it", "Un résumé écrit en français, 日本語",
]
LIMITS = [
    {}, {"max_latency_ms": 500}, {"max_cost_usd": 0.001}, {"disallowed_providers": ["openai", "Anthropic"]},
    {"no_open_weight": True, "mandatory_verifier": True}, {"min_confidence": 0.6}, {"must_use_single_model": True},
]
STATUS = {
    "policy_abstain": "POLICY_ABSTAIN", "no_feasible_models": "NO_MODEL", "no_models_after_policy": "NO_MODEL",
    "abstained": "ABSTAINED", "routed": "ROUTED",
}


def in_node(steps):
    out = subprocess.run(["node", str(ROOT / "tests" / "route_in_node.js")], input=json.dumps(steps),
                         capture_output=True, text=True, check=True, encoding="utf-8")
    return json.loads(out.stdout)


@unittest.skipUnless(shutil.which("node"), "Node.js is not installed")
class Parity(unittest.TestCase):
    def test_same_decisions(self):
        steps = [{"args": {"prompt": p, "request_constraints": limits}} for p in PROMPTS for limits in LIMITS]
        steps += [{"args": {"prompt": p}, "profile": profile} for p in PROMPTS for profile in ("quality_first", "budget_first", "latency_first")]
        steps += [{"args": {"prompt": "Extract the key findings and analyze the data", "input_formats": [f], "estimated_tokens": n, "estimated_output_tokens": m}}
                  for f in ("pdf", "audio", "image", "video", "spreadsheet") for n, m in ((None, None), (350_000, 12_000))]
        for step, page in zip(steps, in_node(steps), strict=True):
            args = dict(step["args"])
            d = route(args.pop("prompt"), request_constraints=RequestConstraints(**args.pop("request_constraints", {})),
                      profile_name=step.get("profile"), **args)
            plan = d.selected_plan
            with self.subTest(**step):
                self.assertEqual((STATUS[d.decision_record["status"]], d.escalate_to_human), (page["status"], page["escalate"]))
                self.assertEqual(plan is None, page["model"] is None)
                if plan is None:
                    continue
                task = d.decision_record["task_summary"]
                self.assertEqual(
                    (task["primary_family"], task["domain"], task["risk_tier"], task["complexity"], plan.profile_used, plan.plan_type,
                     [s.selected_model for s in plan.stage_routes], plan.verifier_models, d.decision_record["confidence"]["win_probabilities"]),
                    (page["family"], page["domain"], page["risk"], page["complexity"], page["profile"], page["type"],
                     page["stage_models"], page["verifiers"], page["wins"]))
                for ours, theirs in ((plan.confidence, "confidence"), (plan.confidence_margin, "margin"), (plan.expected_latency_ms, "first_word_ms"),
                                     (plan.expected_total_ms, "total_ms"), (plan.expected_cost_usd, "cost"), (plan.expected_quality, "quality")):
                    self.assertAlmostEqual(ours, page[theirs], places=6)

    def test_the_page_learns_from_corrections(self):
        ask = {"args": {"prompt": "tell my grandmother about her garden plants"}}
        before, after, changed = in_node([
            ask, {"remember": [ask["args"]["prompt"], "mathematics", "high"]}, ask,
            {"remember": [ask["args"]["prompt"], "creative", "auto"]}, ask,
        ])
        self.assertEqual((before["family"], after["family"], after["complexity"]), ("chat", "mathematics", "high"))
        self.assertEqual((changed["family"], changed["complexity"]), ("creative", "low"))

    def test_a_correction_beats_a_built_in_example(self):
        ask = {"args": {"prompt": "translate this statistics formula into french"}}
        before, after = in_node([ask, {"remember": [ask["args"]["prompt"], "translation", "auto"]}, ask])
        self.assertEqual((before["family"], after["family"]), ("mathematics", "translation"))


if __name__ == "__main__":
    unittest.main()
