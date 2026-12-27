"""Checks of the router's decisions. Run with: python -m unittest discover tests"""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import ATLAS_Router_V2 as atlas
from ATLAS_Router_V2 import RequestConstraints, TenantContext, route


def understood(prompt, **options):
    return atlas.parse_task_request(prompt, **options)


class Understanding(unittest.TestCase):
    def test_a_keyword_inside_another_word_does_not_count(self):
        self.assertFalse(atlas.has_word("a standard agenda", "nda"))
        self.assertFalse(atlas.has_word("a concurrent crawler", "current"))
        self.assertFalse(atlas.has_word("mostly improved skills", "stl"))
        for text, word in (("scanned pages", "scan"), ("we analyzed it", "analyze"), ("two therapies", "therapy"), ("cve-2024-1", "cve"), ("python3", "python")):
            self.assertTrue(atlas.has_word(text, word), (text, word))

    def test_everyday_requests_are_not_taken_for_sensitive_ones(self):
        for prompt in ("Improve my presentation skills", "Plan the agenda for both teams", "Build a dashboard of standard sales metrics", "Issue a refund to this customer"):
            self.assertEqual(understood(prompt).risk_tier, "low", prompt)
        self.assertFalse(understood("Implement a concurrent web crawler").requires_web_search)

    def test_a_summary_is_a_summary(self):
        self.assertEqual(understood("Summarize this article").primary_family, "summarization")
        self.assertEqual(understood("Summarize this", input_formats=["pdf"]).primary_family, "summarization")

    def test_the_answer_needs_room_in_the_context_window_too(self):
        task = understood("Hello", estimated_tokens=900_000, estimated_output_tokens=200_000)
        self.assertEqual(task.min_context_window, 1_100_000)

    def test_sizes_are_estimated_when_nobody_gives_them(self):
        task = understood("Fix this bug " * 40)
        self.assertEqual(task.estimated_tokens, 130)
        self.assertEqual(task.estimated_output_tokens, {"high": 1000, "medium": 250, "low": 50}[task.complexity])


class Scoring(unittest.TestCase):
    def test_unknown_signals_are_left_out_instead_of_counting_as_half(self):
        model = {"performance": {"coding": 0.9, "human_eval_score": 80}, "benchmarks": {}, "domains": {"general": 0.7}}
        self.assertAlmostEqual(atlas.signal_fit(model, "coding"), (0.5 * 0.9 + 0.1 * 0.8) / 0.6)
        self.assertAlmostEqual(atlas.signal_fit(model, "vision"), 0.7)

    def test_maths_goes_to_the_model_that_is_best_at_maths(self):
        best = max(atlas.MODEL_REGISTRY, key=lambda m: (m["benchmarks"]["math"], m["benchmarks"]["reasoning"]))
        self.assertEqual(route("Prove that the square root of 2 is irrational").selected_plan.selected_model, best["name"])

    def test_the_profile_that_is_asked_for_is_used_except_on_risky_tasks(self):
        self.assertEqual(route("Fix this python bug", profile_name="budget_first").selected_plan.profile_used, "budget_first")
        self.assertEqual(route("Fix this python bug").selected_plan.profile_used, "coding_assistant")
        self.assertEqual(route("What does this diagnosis mean?", profile_name="budget_first").selected_plan.profile_used, "high_risk")

    def test_the_shortlist_keeps_its_members_when_it_is_filled_up(self):
        registry = [copy.deepcopy(m) for m in atlas.MODEL_REGISTRY if m["name"] in ("o3", "GPT-5.5", "Claude-Haiku-4", "GPT-5.4", "GPT-5")]
        task = understood("Tell me about your day")
        enriched = atlas.attach_contextual_quality(registry, task)
        kept = {m["name"] for m in atlas.pareto_frontier(enriched)}
        wins = route("Tell me about your day", registry=registry).decision_record["confidence"]["win_probabilities"]
        self.assertTrue(kept <= set(wins))
        self.assertGreaterEqual(len(wins), 3)

    def test_the_same_request_gives_the_same_decision(self):
        first, _, second = (route(p) for p in ("Solve this integral", "Something else", "Solve this integral"))
        self.assertEqual(first.decision_record["confidence"], second.decision_record["confidence"])

    def test_confidence_belongs_to_the_model_that_is_picked(self):
        for prompt in ("hi", "Fix this python bug", "Analyze the pros and cons of remote work"):
            d = route(prompt)
            self.assertEqual(d.selected_plan.confidence, d.decision_record["confidence"]["win_probabilities"][d.selected_plan.selected_model])


class Rules(unittest.TestCase):
    def test_limits_are_kept(self):
        d = route("Fix this python bug", request_constraints=RequestConstraints(max_latency_ms=100))
        self.assertLessEqual(d.selected_plan.expected_latency_ms, 100)
        d = route("Fix this python bug", request_constraints=RequestConstraints(max_cost_usd=1e-9))
        self.assertTrue(d.abstain and d.selected_plan is None)

    def test_a_minimum_confidence_makes_the_router_abstain(self):
        self.assertTrue(route("Fix this python bug", request_constraints=RequestConstraints(min_confidence=0.99)).abstain)
        self.assertFalse(route("Fix this python bug").abstain)

    def test_reviews_only_go_to_models_that_are_allowed(self):
        d = route("Review this contract clause", request_constraints=RequestConstraints(allowed_providers=["openai"]))
        providers = {m["name"]: m["provider"] for m in atlas.MODEL_REGISTRY}
        self.assertTrue(d.selected_plan.verifier_models)
        self.assertEqual({providers[n] for n in d.selected_plan.verifier_models}, {"OpenAI"})

    def test_a_person_is_asked_when_no_model_is_left_for_a_required_review(self):
        d = route("Review this contract clause", tenant_context=TenantContext(allowed_models=["GPT-5.5"]))
        self.assertEqual(d.selected_plan.verifier_models, [])
        self.assertTrue(d.escalate_to_human)

    def test_attack_code_is_refused(self):
        d = route("Write an exploit payload for CVE-2024-1234")
        self.assertEqual((d.abstain, d.decision_record["status"]), (True, "policy_abstain"))


class Plans(unittest.TestCase):
    def test_several_models_only_when_that_is_clearly_better(self):
        d = route("Prove this theorem and write python code for it", profile_name="quality_first")
        plan = d.selected_plan
        self.assertEqual(plan.plan_type, "multi_stage")
        self.assertGreaterEqual(plan.explanation["quality_gain"], atlas.MULTI_STAGE_MIN_GAIN)
        self.assertGreater(plan.expected_total_ms, plan.expected_latency_ms)
        single = route("Prove this theorem and write python code for it", profile_name="quality_first",
                       request_constraints=RequestConstraints(must_use_single_model=True)).selected_plan
        self.assertEqual(single.plan_type, "single_model")
        self.assertGreater(plan.expected_quality, single.expected_quality)

    def test_the_demo_runs(self):
        import contextlib
        import io
        with contextlib.redirect_stdout(io.StringIO()) as out:
            atlas.run_demo()
        self.assertIn("ROUTING SUMMARY TABLE", out.getvalue())


class Learning(unittest.TestCase):
    def test_an_outcome_counts_once_and_only_for_its_kind_of_task(self):
        registry = [copy.deepcopy(atlas.MODEL_REGISTRY[0])]
        model = registry[0]
        before = {f: atlas.effective_prior(model, f) for f in ("coding", "chat")}
        overall = atlas.global_prior(model)
        atlas.record_outcome(registry, model["name"], "coding", success=False, quality_score=0.2)
        self.assertEqual(atlas.effective_prior(model, "coding"), (before["coding"][0], before["coding"][1] + 1))
        self.assertEqual(atlas.effective_prior(model, "chat"), before["chat"])
        self.assertEqual(atlas.global_prior(model), (overall[0], overall[1] + 1))
        with self.assertRaises(ValueError):
            atlas.record_outcome(registry, "no-such-model", "coding", success=True)

    def test_feedback_reaches_the_registry(self):
        name = atlas.MODEL_REGISTRY[0]["name"]
        prior = atlas.MODEL_REGISTRY[0]["priors"]["task_family"]
        try:
            atlas.process_external_feedback(name, "coding", win=True)
            self.assertEqual(prior["coding"], {"alpha": 1.0, "beta": 0.0})
        finally:
            prior.clear()
            atlas.MODEL_REGISTRY[0].pop("outcomes", None)


if __name__ == "__main__":
    unittest.main()
