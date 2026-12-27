# Atlas Router – Intelligent LLM Routing Control Plane

> **Note:** Atlas Router is the original prototype. Its successor, **[Neural Gateway](https://github.com/mantavyamaan/Neural-Gateway)**, is the actively developed version — a FastAPI service with live model pricing and benchmark sync, a trained semantic parser, and a faster scoring core (scoring and picking a model takes about 4 ms instead of 26 ms, 85% less).

A prototype LLM routing control plane that intelligently selects and orchestrates the optimal AI model workflow using structured task understanding, policy enforcement, runtime telemetry, Bayesian quality estimation, and multi-objective optimization.

You can access the model here: [Atlas Router](https://mantavyamaan.github.io/Atlas-Router/atlas_router.html)

---

## 🚀 The Architecture (V1 vs V2)

This repository contains two distinct implementations of the Atlas Router to suit different deployment needs:

### **V1: Data-Science Prototyping (`ATLAS_Router.ipynb`)**
The router as a notebook: every stage has its own cell with an explanation in front of it, and the last cell runs seven scenarios and compares them in a `pandas` table. The code is the same as in V2, so both give the same decisions.

### **V2: Web-Ready Pure Math (`ATLAS_Router_V2.py`)**
A deterministic engine that needs nothing but Python itself. It uses a custom Pseudo-Random Number Generator (PRNG) and standard Python mathematics (`math`, `statistics`), and the same request always gives the same decision. This allows the entire Bayesian confidence simulation and routing pipeline to be ported 1-to-1 into **Vanilla JavaScript** (`router_logic.js`) and to run entirely inside the browser on static websites. The tests compare both versions on 150 requests: family, risk, profile, model, reviewers, confidence, time and cost are the same.

If they are installed, PyMuPDF, Pillow, openpyxl, python-pptx, mutagen and FFprobe are used to look inside attached files. Without them the router estimates from the file type and the prompt.

---

## 🧠 101-Model 2026 Registry

> **Simulated data:** the values in `model_registry.py` (benchmark scores, latency profiles, domain scores, context windows, win/loss counts) are synthetic, generated to exercise the routing logic. They are not measured results. Neural Gateway replaces this with live data synced from OpenRouter and Hugging Face.

Both V1 and V2 pull from a centralized `model_registry.py` featuring 101 cutting-edge frontier and open-weight models (including `GPT-5.5`, `Claude-Opus-4.8`, `Gemini-3.1-Pro`, `Llama-4-Maverick`, `DeepSeek-V4-Pro`, and `o3`).
- **2026-Era Specs**: Models are parameterized with context windows of up to 10M tokens.
- **Domain Specialization**: Every model has its own scores per skill and domain, so tasks go to different models (e.g. proofs go to `o3`, which has the best math score, and quick Python fixes to the cheap and fast `DeepSeek-R1-Distill`).

---

# Overview

Atlas Router is a decision intelligence engine designed to solve one of the biggest challenges in modern AI systems:

> **Given a task, operational constraints, runtime conditions, and available models, which model—or combination of models—should execute the request?**

Rather than routing every request to a single fixed model, Atlas Router analyzes the incoming request, extracts structured routing signals, evaluates 101 candidate models across multiple dimensions, and produces an optimized execution plan balancing quality, latency, cost, safety, reliability, and confidence.

The router supports both **single-model execution** and **multi-stage orchestration**, enabling workflows such as:
- OCR → Reasoning
- Document Analysis → Domain Reasoning → Structured Output
- Generation → Verification
- Multi-model collaboration with fallbacks

It plans the work and stops there: it doesn't call the chosen models.

---

# Core Routing Pipeline

1. **Hard Feasibility Filtering:** Removes models that can't take the input, don't have a needed capability, have too small a context window for the request and its answer, or would break the latency or cost limit. The latency limit applies to the wait for the first word.
2. **Policy:** Refuses offensive security requests, keeps high-risk tasks on frontier models with a good safety score, and decides which reviews are required.
3. **Bayesian Contextual Quality Estimation:** Combines priors and past outcomes, task fit, domain expertise, and runtime telemetry.
4. **Pareto-Optimal Candidate Reduction:** Dominated candidates are removed before the simulation.
5. **Multi-Objective Utility Optimization:** Balances quality, uncertainty, cost, latency, reliability, safety and runtime health with the weights of a profile that fits the task.
6. **Thompson-Sampling Confidence Estimation:** Plays the choice 1,500 times with quality drawn from each model's distribution. The share of rounds the picked model wins is the confidence.
7. **Planning:** Adds fallbacks and reviewers, and splits the work between several models if that raises the quality clearly.
8. **Route, Escalate or Abstain:** Below 20% confidence (or the caller's own minimum) the router declines to choose. Below 30%, or 45% for high-risk tasks, it chooses and asks for human review.

---

# Example Routing Outputs

These are real outputs of `python ATLAS_Router_V2.py`, on the simulated registry.

### Scenario 1: Complex Coding Task
*"Implement a concurrent web crawler in Python with rate limiting, retry logic, and structured JSON output…"* is read as a coding task of medium difficulty. All 101 models could do it, and 13 are left after the Pareto step. `Llama-3.1-405B` is picked: it is strong at coding and costs under a cent per request here. It wins 47% of the simulated rounds, against 14% for the next model, `GLM-4`, which becomes the first fallback.

### Scenario 2: High-Risk Legal Review
A 45-page NDA is a high-risk legal task, so the policy engine keeps only frontier models with a good safety score and demands reviews. That leaves 27 of 101 models. `Claude-Sonnet-4.5` is picked, with `GPT-5.5-Thinking` and `o3` as reviewers. Its confidence is 48%, just above the 45% that a high-risk task needs to go ahead without a person; with less, the router would ask for human review.

### Scenario 5: Budget-Constrained Customer Support
Summarizing support tickets is an easy task, so cost and speed count for more than top quality. 20 of the 101 models would cost more than the limit of $0.05 and 7 more would need longer than 3 seconds to start answering, so they are left out. Among the others `Nova-Micro` wins: it answers fast and the request costs less than a tenth of a cent.

---

# Explainability

Every routing decision includes:
- Selected model(s)
- Multi-stage execution plan
- Alternative candidates
- Confidence estimate (via Thompson Sampling)
- Utility score
- Expected time to the first word and to the whole answer
- Estimated cost
- Verification strategy
- Fallback models
- Human escalation status
- Reproducibility metadata

---

# Technologies

- **V1:** Python, Pandas, Jupyter
- **V2:** Pure Python (standard library only) and vanilla JavaScript
- **Math:** Bayesian Statistics (Gamma / Beta Distributions), Multi-Objective Optimization

---

# Tests

```bash
python -m unittest discover tests
```

The tests that compare the web page with the Python version need [Node.js](https://nodejs.org) and are skipped without it.
