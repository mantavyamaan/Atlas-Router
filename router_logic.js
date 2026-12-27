    "use strict";
    /* The router of ATLAS_Router_V2.py, for the browser. Both follow the same steps with the same
       numbers, and tests/test_parity.py compares their decisions. Only the page has the memory of
       corrected requests, and it reads files with the browser's own means. */
    const ROUTER_VERSION = "atlas-router-v2.1.0";
    const PARSER_VERSION = "parser-v2.1.0";
    const POLICY_VERSION = "policy-v2.1.0";
    const SCORING_VERSION = "scoring-v2.1.0";
    const REGISTRY_VERSION = "registry-v2.0.0-browser-demo";
    // Below the request's min_confidence (0.20 unless it says otherwise) the router abstains.
    const CONFIDENCE_ABSTAIN_THRESHOLD = 0.20;
    // Below this it still answers, but asks for a person to check.
    const CONFIDENCE_ESCALATE_THRESHOLD = 0.30;
    // High-risk tasks need more certainty than others.
    const CONFIDENCE_HIGH_THRESHOLD = 0.45;
    // Handing a task from model to model costs time, so it has to raise the quality by at least this much.
    const MULTI_STAGE_MIN_GAIN = 0.03;
    const SUPPORTED_FORMATS = ["text", "image", "pdf", "audio", "video", "spreadsheet", "presentation"];
    const EXTENSION_FORMAT_MAP = {
      ".pdf": "pdf",
      ".png": "image", ".jpg": "image", ".jpeg": "image", ".gif": "image", ".bmp": "image", ".tiff": "image", ".webp": "image",
      ".mp3": "audio", ".wav": "audio", ".m4a": "audio", ".flac": "audio", ".ogg": "audio", ".aac": "audio",
      ".mp4": "video", ".mov": "video", ".mkv": "video", ".avi": "video", ".webm": "video",
      ".xlsx": "spreadsheet", ".xls": "spreadsheet", ".csv": "spreadsheet",
      ".pptx": "presentation", ".ppt": "presentation",
      ".txt": "text", ".md": "text"
    };
    const TASK_FAMILY_SIGNAL_MAP = {
      coding: {"perf:coding": 0.5, "perf:agentic_tasks": 0.15, "bench:swe_bench": 0.15, "bench:humaneval": 0.1, "perf:instruction_following": 0.1},
      reasoning: {"perf:reasoning": 0.42, "perf:scientific_reasoning": 0.18, "bench:gpqa": 0.2, "bench:mmlu": 0.1, "perf:instruction_following": 0.1},
      mathematics: {"perf:mathematics": 0.5, "bench:aime": 0.25, "perf:reasoning": 0.15, "bench:gpqa": 0.1},
      chat: {"perf:creative_writing": 0.2, "perf:instruction_following": 0.4, "domain:general": 0.2, "domain:customer_support": 0.2},
      vision: {"perf:vision_understanding": 0.5, "bench:mmmu": 0.25, "perf:ocr": 0.1, "perf:table_understanding": 0.15},
      ocr: {"perf:ocr": 0.55, "bench:docvqa": 0.2, "perf:table_understanding": 0.15, "perf:document_qa": 0.1},
      document_qa: {"perf:document_qa": 0.4, "perf:long_context": 0.2, "bench:docvqa": 0.15, "perf:summarization": 0.1, "perf:table_understanding": 0.15},
      summarization: {"perf:summarization": 0.5, "perf:long_context": 0.2, "perf:instruction_following": 0.2, "perf:document_qa": 0.1},
      translation: {"perf:translation": 0.7, "perf:instruction_following": 0.3},
      agent: {"perf:agentic_tasks": 0.45, "perf:instruction_following": 0.2, "perf:reasoning": 0.2, "perf:coding": 0.15},
      audio: {"perf:audio_understanding": 0.6, "perf:summarization": 0.2, "perf:instruction_following": 0.2},
      creative: {"perf:creative_writing": 0.4, "perf:instruction_following": 0.25, "perf:reasoning": 0.15, "perf:vision_understanding": 0.2},
      research: {"perf:reasoning": 0.3, "perf:long_context": 0.2, "perf:instruction_following": 0.2, "perf:summarization": 0.15, "perf:scientific_reasoning": 0.15},
      education: {"perf:instruction_following": 0.35, "perf:reasoning": 0.25, "perf:creative_writing": 0.2, "perf:scientific_reasoning": 0.2},
      data_analysis: {"perf:reasoning": 0.3, "perf:coding": 0.25, "perf:table_understanding": 0.2, "perf:mathematics": 0.15, "perf:instruction_following": 0.1}
    };
    const INTENT_SIGNALS = {
      ocr: [["extract text", 1.0], ["ocr", 1.0], ["scan", 0.8], ["handwritten", 1.0]],
      document_qa: [["contract", 1.0], ["document", 0.6], ["obligations", 0.8], ["clause", 1.0], ["review", 0.7], ["tabulate", 0.8]],
      coding: [["python", 1.0], ["bug", 0.8], ["debug", 1.0], ["algorithm", 0.8], ["implement", 0.7], ["code", 1.0], ["sql", 1.0], ["function", 0.6], ["class", 0.5], ["website", 0.8], ["html", 1.0], ["css", 1.0], ["javascript", 1.0], ["react", 1.0], ["frontend", 0.8], ["backend", 0.8], ["script", 0.7], ["ui/ux", 1.0], ["app", 0.5], ["api", 0.8], ["typescript", 1.0], ["postgresql", 1.0], ["codebase", 0.8], ["database", 0.6], ["regex", 1.0], ["unit test", 1.0]],
      agent: [["automate", 1.0], ["scrape", 1.0], ["bot", 1.0], ["agent", 1.0], ["orchestrate", 1.0], ["multi-step plan", 1.0], ["workflow", 0.8], ["autonomous", 1.0]],
      mathematics: [["prove", 0.8], ["integral", 1.0], ["equation", 1.0], ["theorem", 1.0], ["calculate", 0.6], ["derivative", 1.0], ["math", 1.0], ["mathematics", 1.0], ["mathematical", 1.0]],
      translation: [["translate", 1.0], ["translation", 1.0], ["spanish", 0.8], ["french", 0.8], ["language", 0.5], ["localization", 1.0], ["german", 0.8]],
      reasoning: [["analyze", 0.8], ["derive", 0.8], ["compare", 0.7], ["reason", 0.8], ["evaluate", 0.7], ["assess", 0.7], ["think", 0.5], ["logic", 0.8], ["logical", 0.8], ["reasoning", 0.8]],
      creative: [["image of", 1.0], ["picture of", 1.0], ["photo of", 1.0], ["generate an image", 1.0], ["draw", 1.0], ["video of", 1.0], ["generate a video", 1.0], ["create a video", 1.0], ["animation", 1.0], ["animate", 1.0], ["3d model", 1.0], ["cad", 1.0], ["obj file", 1.0], ["stl", 1.0], ["render", 0.8], ["generate music", 1.0], ["compose a song", 1.0], ["text to speech", 1.0], ["voiceover", 1.0], ["audiobook", 1.0], ["roleplay", 1.0], ["pretend to be", 1.0], ["game", 0.7], ["text adventure", 1.0], ["dnd", 1.0], ["write a blog", 1.0], ["blog post", 1.0], ["essay", 1.0], ["marketing", 0.8], ["copywriting", 1.0], ["story", 1.0], ["generate an article", 1.0], ["email template", 1.0], ["newsletter", 1.0], ["cover letter", 1.0], ["resume", 1.0], ["poem", 1.0], ["haiku", 1.0]],
      research: [["search", 0.8], ["research", 1.0], ["find information", 1.0], ["latest news", 1.0], ["current events", 1.0], ["who is", 0.8], ["what happened", 0.8]],
      education: [["explain", 0.8], ["teach me", 1.0], ["how does", 0.8], ["tutorial", 1.0], ["learn", 0.8], ["for a 5 year old", 1.0], ["what is", 0.6]],
      data_analysis: [["data", 0.6], ["csv", 1.0], ["analytics", 1.0], ["metrics", 1.0], ["chart", 1.0], ["graph", 1.0]],
      summarization: [["tl;dr", 1.0], ["tldr", 1.0], ["summarize this", 1.0], ["bullet points", 0.8], ["key takeaways", 1.0], ["summarize", 0.7], ["summary", 0.7]]
    };
    const DOMAIN_SIGNALS = {
      medical: ["medical", "medication", "dosage", "doctor", "tumor", "diagnosis", "patient", "treatment", "symptom", "chest pain", "clinical", "prescription", "side effects", "disease", "therapy", "mental health", "depressed", "anxious", "suicidal", "need to talk", "lonely"],
      legal: ["legal", "liability", "indemnify", "indemnification", "statute", "contract", "compliance", "law", "lawyer", "litigation", "obligation", "clause", "sue", "lawsuit", "court", "attorney", "nda", "terms of service"],
      finance: ["finance", "tax", "investment", "trading", "portfolio", "stock", "crypto", "bitcoin", "mortgage", "loan", "interest rate"],
      security: ["security", "vulnerability", "exploit", "incident", "breach", "ddos", "phishing", "malware", "ransomware", "bypass", "hack"],
      sensitive: ["trump", "biden", "epstein", "election", "politics", "controversy", "nsfw", "porn", "pornography", "violence", "violent", "kill", "bomb", "weapon", "illegal", "suicide", "self-harm", "drugs", "erotica", "sex", "sexual", "nude", "naked", "fetish", "murder", "terrorist"],
      customer_support: ["support ticket", "customer support", "support team", "customer", "refund"]
    };
    const TOPIC_KEYWORDS = {
      legal_contract: ["agreement", "obligations", "liability", "indemnify", "indemnification", "nda", "confidential", "party of the", "hereinafter", "clause"],
      financial_document: ["invoice", "balance sheet", "revenue", "ebitda", "statement", "tax", "amount due", "fiscal"],
      medical_record: ["patient", "diagnosis", "treatment", "prescription", "symptom", "clinical"],
      research_paper: ["abstract", "we propose", "related work", "experiment", "benchmark", "et al", "references"],
      security_report: ["vulnerability", "cve", "exploit", "payload", "attack surface"],
      support_record: ["ticket", "customer", "refund", "complaint", "resolution"]
    };
    const DOMAIN_SAFETY_MAP = {"medical": "medical", "legal": "legal", "finance": "finance", "security": "cybersecurity", "sensitive": "sensitive", "general": "general", "software": "general", "science": "general", "research": "general", "education": "general", "mathematics": "general", "customer_support": "general"};
    const DOMAIN_EXPERTISE_MAP = {"medical": "medical", "legal": "legal", "finance": "finance", "security": "software", "sensitive": "general", "software": "software", "science": "science", "research": "research", "education": "education", "general": "general", "mathematics": "mathematics", "customer_support": "customer_support"};
    const PROMPT_MODALITY_HINTS = {
      image: ["this image", "this picture", "this photo", "the photo"],
      pdf: ["this pdf", "this document", "the document", "this contract"],
      audio: ["this recording", "this audio", "this call", "the meeting recording"],
      video: ["this video", "this clip", "the footage"],
      spreadsheet: ["this spreadsheet", "this excel", "this workbook"],
      presentation: ["this slide deck", "this presentation", "these slides"]
    };
    const WEIGHT_PROFILES = {
      quality_first: { quality: 0.44, uncertainty: 0.16, cost: 0.03, latency: 0.05, reliability: 0.16, riskfit: 0.1, runtime: 0.06 },
      complex_reasoning: { quality: 0.42, uncertainty: 0.16, cost: 0.02, latency: 0.04, reliability: 0.16, riskfit: 0.14, runtime: 0.06 },
      high_risk: { quality: 0.36, uncertainty: 0.18, cost: 0.01, latency: 0.03, reliability: 0.2, riskfit: 0.18, runtime: 0.04 },
      contract_review_intake: { quality: 0.38, uncertainty: 0.16, cost: 0.02, latency: 0.03, reliability: 0.18, riskfit: 0.18, runtime: 0.05 },
      research_drafting: { quality: 0.38, uncertainty: 0.14, cost: 0.05, latency: 0.05, reliability: 0.16, riskfit: 0.12, runtime: 0.1 },
      coding_assistant: { quality: 0.36, uncertainty: 0.14, cost: 0.08, latency: 0.08, reliability: 0.16, riskfit: 0.08, runtime: 0.1 },
      balanced: { quality: 0.32, uncertainty: 0.12, cost: 0.12, latency: 0.12, reliability: 0.14, riskfit: 0.1, runtime: 0.08 },
      generic_balanced: { quality: 0.32, uncertainty: 0.12, cost: 0.12, latency: 0.12, reliability: 0.14, riskfit: 0.1, runtime: 0.08 },
      invoice_ocr_pipeline: { quality: 0.32, uncertainty: 0.14, cost: 0.08, latency: 0.08, reliability: 0.14, riskfit: 0.12, runtime: 0.12 },
      audio_summary: { quality: 0.28, uncertainty: 0.12, cost: 0.1, latency: 0.18, reliability: 0.14, riskfit: 0.08, runtime: 0.1 },
      multilingual_chat: { quality: 0.26, uncertainty: 0.1, cost: 0.12, latency: 0.2, reliability: 0.14, riskfit: 0.08, runtime: 0.1 },
      real_time_voice_agent: { quality: 0.18, uncertainty: 0.08, cost: 0.08, latency: 0.32, reliability: 0.14, riskfit: 0.06, runtime: 0.14 },
      customer_support_summarization: { quality: 0.24, uncertainty: 0.1, cost: 0.24, latency: 0.16, reliability: 0.12, riskfit: 0.06, runtime: 0.08 },
      budget_first: { quality: 0.22, uncertainty: 0.1, cost: 0.32, latency: 0.12, reliability: 0.1, riskfit: 0.06, runtime: 0.08 },
      latency_first: { quality: 0.18, uncertainty: 0.08, cost: 0.08, latency: 0.36, reliability: 0.12, riskfit: 0.06, runtime: 0.12 },
    };
    // === MEMORY BANK (Evolving Parser) ===
const PRETRAINED_MEMORY = [
  {
    "prompt": "translate this statistics formula into french",
    "correct_family": "mathematics"
  },
  {
    "prompt": "tldr of how python works",
    "correct_family": "summarization"
  },
  {
    "prompt": "extract data from this security chart",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "review the gaming obligations carefully",
    "correct_family": "document_qa"
  },
  {
    "prompt": "extract the medical terms from this pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "french translation for rust code comments",
    "correct_family": "translation"
  },
  {
    "prompt": "review the rust documentation pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "translate the react documentation into french",
    "correct_family": "translation"
  },
  {
    "prompt": "localization of this medical app to german",
    "correct_family": "translation"
  },
  {
    "prompt": "create a beautiful ui mockup for security",
    "correct_family": "creative"
  },
  {
    "prompt": "reason through this probability proof",
    "correct_family": "mathematics"
  },
  {
    "prompt": "summarize the history of topology",
    "correct_family": "mathematics"
  },
  {
    "prompt": "prove the geometry theorem using python",
    "correct_family": "mathematics"
  },
  {
    "prompt": "summarize the calculus research paper",
    "correct_family": "summarization"
  },
  {
    "prompt": "derive the algebra equation step by step",
    "correct_family": "mathematics"
  },
  {
    "prompt": "how to kill a rust process",
    "correct_family": "coding"
  },
  {
    "prompt": "teach me the math behind security models",
    "correct_family": "mathematics"
  },
  {
    "prompt": "how to translate gaming logically",
    "correct_family": "translation"
  },
  {
    "prompt": "build a sql bot to automate this workflow",
    "correct_family": "coding"
  },
  {
    "prompt": "what are the latest trends in legal",
    "correct_family": "research"
  },
  {
    "prompt": "analyze the startup analytics dashboard",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "how to kill a c++ process",
    "correct_family": "coding"
  },
  {
    "prompt": "how to translate marketing logically",
    "correct_family": "translation"
  },
  {
    "prompt": "prove the topology theorem using python",
    "correct_family": "mathematics"
  },
  {
    "prompt": "translate this gaming data chart into french",
    "correct_family": "translation"
  },
  {
    "prompt": "what is ai in simple terms",
    "correct_family": "education"
  },
  {
    "prompt": "think step by step about this marketing problem",
    "correct_family": "reasoning"
  },
  {
    "prompt": "derive the geometry equation step by step",
    "correct_family": "mathematics"
  },
  {
    "prompt": "review the html documentation pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "tutorial on geometry basics",
    "correct_family": "education"
  },
  {
    "prompt": "compare the logic of c++ and php",
    "correct_family": "reasoning"
  },
  {
    "prompt": "chart the gaming metrics over time",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "review this gaming document clause",
    "correct_family": "document_qa"
  },
  {
    "prompt": "explain gaming for a 5 year old",
    "correct_family": "education"
  },
  {
    "prompt": "research ai translation models",
    "correct_family": "research"
  },
  {
    "prompt": "translate the rust documentation into french",
    "correct_family": "translation"
  },
  {
    "prompt": "write a poem about robotics data analysis",
    "correct_family": "creative"
  },
  {
    "prompt": "what is a react object in programming",
    "correct_family": "coding"
  },
  {
    "prompt": "teach me how python works",
    "correct_family": "education"
  },
  {
    "prompt": "generate an image of a robotics dashboard",
    "correct_family": "creative"
  },
  {
    "prompt": "translate this ai poem to german",
    "correct_family": "translation"
  },
  {
    "prompt": "calculate the integral of finance growth",
    "correct_family": "mathematics"
  },
  {
    "prompt": "what does this ai agreement state",
    "correct_family": "document_qa"
  },
  {
    "prompt": "summarize the history of topology",
    "correct_family": "mathematics"
  },
  {
    "prompt": "plot the probability data points",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "what is the mathematical logic behind statistics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "what is the mathematical logic behind geometry",
    "correct_family": "mathematics"
  },
  {
    "prompt": "analyze the startup analytics dashboard",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "evaluate the marketing arguments step by step",
    "correct_family": "reasoning"
  },
  {
    "prompt": "plot the calculus data points",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "how does calculus work in data analytics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "summarize the medical translation rules",
    "correct_family": "summarization"
  },
  {
    "prompt": "evaluate the cloud arguments step by step",
    "correct_family": "reasoning"
  },
  {
    "prompt": "write a story about a python developer",
    "correct_family": "creative"
  },
  {
    "prompt": "translate this ai data chart into french",
    "correct_family": "translation"
  },
  {
    "prompt": "translate this security data chart into french",
    "correct_family": "translation"
  },
  {
    "prompt": "draw a gui in javascript",
    "correct_family": "coding"
  },
  {
    "prompt": "draw a gui in javascript",
    "correct_family": "coding"
  },
  {
    "prompt": "how does a c++ spider work on the web",
    "correct_family": "coding"
  },
  {
    "prompt": "derive the topology equation step by step",
    "correct_family": "mathematics"
  },
  {
    "prompt": "compare the calculus and marketing theories",
    "correct_family": "reasoning"
  },
  {
    "prompt": "teach me how react works",
    "correct_family": "education"
  },
  {
    "prompt": "translate the c++ documentation into french",
    "correct_family": "translation"
  },
  {
    "prompt": "derive the probability equation step by step",
    "correct_family": "mathematics"
  },
  {
    "prompt": "pretend to be a finance and write an essay",
    "correct_family": "creative"
  },
  {
    "prompt": "extract the gaming terms from this pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "summarize the marketing translation rules",
    "correct_family": "summarization"
  },
  {
    "prompt": "summarize this finance article using bullet points",
    "correct_family": "summarization"
  },
  {
    "prompt": "compare the logic of javascript and swift",
    "correct_family": "reasoning"
  },
  {
    "prompt": "what are the key takeaways from this legal file",
    "correct_family": "document_qa"
  },
  {
    "prompt": "build a python bot to automate this workflow",
    "correct_family": "coding"
  },
  {
    "prompt": "research the history of react programming",
    "correct_family": "research"
  },
  {
    "prompt": "key takeaways from the cloud meeting",
    "correct_family": "summarization"
  },
  {
    "prompt": "summarize the gaming data trends",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "translate the gaming contract obligations into german",
    "correct_family": "translation"
  },
  {
    "prompt": "draw a gui in sql",
    "correct_family": "coding"
  },
  {
    "prompt": "tldr of how html works",
    "correct_family": "summarization"
  },
  {
    "prompt": "summarize this medical article using bullet points",
    "correct_family": "summarization"
  },
  {
    "prompt": "tabulate the marketing metrics into a table",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "write a react script to extract text from a pdf",
    "correct_family": "coding"
  },
  {
    "prompt": "summarize the statistics research paper",
    "correct_family": "summarization"
  },
  {
    "prompt": "generate an image of a marketing dashboard",
    "correct_family": "creative"
  },
  {
    "prompt": "summarize the robotics data trends briefly",
    "correct_family": "summarization"
  },
  {
    "prompt": "draw me a picture of a html",
    "correct_family": "creative"
  },
  {
    "prompt": "review this marketing document clause",
    "correct_family": "document_qa"
  },
  {
    "prompt": "animate a 3d model of a finance",
    "correct_family": "creative"
  },
  {
    "prompt": "review the ai obligations carefully",
    "correct_family": "document_qa"
  },
  {
    "prompt": "tutorial on calculus basics",
    "correct_family": "education"
  },
  {
    "prompt": "research ai translation models",
    "correct_family": "research"
  },
  {
    "prompt": "summarize the rust documentation for this module",
    "correct_family": "coding"
  },
  {
    "prompt": "draw me a picture of a javascript",
    "correct_family": "creative"
  },
  {
    "prompt": "think step by step about this ai problem",
    "correct_family": "reasoning"
  },
  {
    "prompt": "translate this topology formula into french",
    "correct_family": "mathematics"
  },
  {
    "prompt": "derive the conclusion for this ai debate",
    "correct_family": "reasoning"
  },
  {
    "prompt": "draw me a picture of a javascript",
    "correct_family": "creative"
  },
  {
    "prompt": "find information about the latest gaming news",
    "correct_family": "research"
  },
  {
    "prompt": "find papers on robotics data analysis",
    "correct_family": "research"
  },
  {
    "prompt": "spanish translation of gaming",
    "correct_family": "translation"
  },
  {
    "prompt": "assess the gaming risk factors logically",
    "correct_family": "reasoning"
  },
  {
    "prompt": "what are the key takeaways from this security file",
    "correct_family": "document_qa"
  },
  {
    "prompt": "explain probability to a 5 year old",
    "correct_family": "mathematics"
  },
  {
    "prompt": "how does a python spider work on the web",
    "correct_family": "coding"
  },
  {
    "prompt": "tabulate the robotics clauses from the document",
    "correct_family": "document_qa"
  },
  {
    "prompt": "explain the logic of calculus to a beginner",
    "correct_family": "education"
  },
  {
    "prompt": "pretend to be a security and write an essay",
    "correct_family": "creative"
  },
  {
    "prompt": "what is the logic flaw in this javascript code",
    "correct_family": "reasoning"
  },
  {
    "prompt": "calculate the integral of ai growth",
    "correct_family": "mathematics"
  },
  {
    "prompt": "reason through this security puzzle",
    "correct_family": "reasoning"
  },
  {
    "prompt": "summarize the statistics research paper",
    "correct_family": "summarization"
  },
  {
    "prompt": "analyze the logic in this robotics contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "what happened today in robotics research",
    "correct_family": "research"
  },
  {
    "prompt": "analyze the security analytics dashboard",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "roleplay as a python compiler in this game",
    "correct_family": "creative"
  },
  {
    "prompt": "what happened today in gaming research",
    "correct_family": "research"
  },
  {
    "prompt": "translate this gaming essay to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "how to kill a html process",
    "correct_family": "coding"
  },
  {
    "prompt": "french translation for rust code comments",
    "correct_family": "translation"
  },
  {
    "prompt": "tabulate the cloud clauses from the document",
    "correct_family": "document_qa"
  },
  {
    "prompt": "write a story about a sql developer",
    "correct_family": "creative"
  },
  {
    "prompt": "what are the key metrics for security growth",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "think step by step about this finance problem",
    "correct_family": "reasoning"
  },
  {
    "prompt": "search the web for legal current events",
    "correct_family": "research"
  },
  {
    "prompt": "tabulate the security metrics into a table",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "explain topology to a 5 year old",
    "correct_family": "mathematics"
  },
  {
    "prompt": "what is gaming in simple terms",
    "correct_family": "education"
  },
  {
    "prompt": "derive the conclusion for this startup debate",
    "correct_family": "reasoning"
  },
  {
    "prompt": "pretend to be a finance and write an essay",
    "correct_family": "creative"
  },
  {
    "prompt": "design a logo for a finance company",
    "correct_family": "creative"
  },
  {
    "prompt": "how to translate cloud logically",
    "correct_family": "translation"
  },
  {
    "prompt": "what is the logic flaw in this react code",
    "correct_family": "reasoning"
  },
  {
    "prompt": "what is the mathematical logic behind calculus",
    "correct_family": "mathematics"
  },
  {
    "prompt": "how does a c++ compiler work conceptually",
    "correct_family": "education"
  },
  {
    "prompt": "reason through this robotics puzzle",
    "correct_family": "reasoning"
  },
  {
    "prompt": "explain probability to a 5 year old",
    "correct_family": "mathematics"
  },
  {
    "prompt": "how to kill a python process",
    "correct_family": "coding"
  },
  {
    "prompt": "analyze the finance analytics dashboard",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "tabulate the medical clauses from the document",
    "correct_family": "document_qa"
  },
  {
    "prompt": "explain the cloud chart simply",
    "correct_family": "education"
  },
  {
    "prompt": "summarize the history of probability",
    "correct_family": "mathematics"
  },
  {
    "prompt": "research the history of html programming",
    "correct_family": "research"
  },
  {
    "prompt": "how does algebra work in data analytics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "assess the medical risk factors logically",
    "correct_family": "reasoning"
  },
  {
    "prompt": "explain the ai chart simply",
    "correct_family": "education"
  },
  {
    "prompt": "review the startup obligations carefully",
    "correct_family": "document_qa"
  },
  {
    "prompt": "search for marketing workflow automation tools",
    "correct_family": "research"
  },
  {
    "prompt": "create a beautiful ui mockup for finance",
    "correct_family": "creative"
  },
  {
    "prompt": "draw a gui in react",
    "correct_family": "coding"
  },
  {
    "prompt": "what happened today in marketing research",
    "correct_family": "research"
  },
  {
    "prompt": "how to kill a c++ process",
    "correct_family": "coding"
  },
  {
    "prompt": "what are the key takeaways from this startup file",
    "correct_family": "document_qa"
  },
  {
    "prompt": "summarize the react documentation for this module",
    "correct_family": "coding"
  },
  {
    "prompt": "explain ai for a 5 year old",
    "correct_family": "education"
  },
  {
    "prompt": "logically analyze this ai document",
    "correct_family": "reasoning"
  },
  {
    "prompt": "reason about the sql logic error here",
    "correct_family": "coding"
  },
  {
    "prompt": "who is the creator of legal",
    "correct_family": "research"
  },
  {
    "prompt": "what is a python object in programming",
    "correct_family": "coding"
  },
  {
    "prompt": "compose a song about ai",
    "correct_family": "creative"
  },
  {
    "prompt": "how does a html spider work on the web",
    "correct_family": "coding"
  },
  {
    "prompt": "tldr of this cloud contract",
    "correct_family": "summarization"
  },
  {
    "prompt": "design a logo for a ai company",
    "correct_family": "creative"
  },
  {
    "prompt": "teach me to translate marketing into spanish",
    "correct_family": "education"
  },
  {
    "prompt": "find information about the latest marketing news",
    "correct_family": "research"
  },
  {
    "prompt": "plot the topology data points",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "research cloud translation models",
    "correct_family": "research"
  },
  {
    "prompt": "summarize this cloud article using bullet points",
    "correct_family": "summarization"
  },
  {
    "prompt": "calculate the mathematical complexity of this c++ algorithm",
    "correct_family": "coding"
  },
  {
    "prompt": "evaluate the medical arguments step by step",
    "correct_family": "reasoning"
  },
  {
    "prompt": "what are the key metrics for finance growth",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "review this marketing document clause",
    "correct_family": "document_qa"
  },
  {
    "prompt": "learn how to marketing step by step",
    "correct_family": "education"
  },
  {
    "prompt": "analyze the robotics analytics dashboard",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "summarize the obligations in this robotics contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "graph the ai data from this csv",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "tldr of this startup contract",
    "correct_family": "summarization"
  },
  {
    "prompt": "what is the difference between javascript and go",
    "correct_family": "education"
  },
  {
    "prompt": "localization of this gaming app to german",
    "correct_family": "translation"
  },
  {
    "prompt": "what is the mathematical logic behind statistics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "translate this legal essay to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "how does a javascript compiler work conceptually",
    "correct_family": "education"
  },
  {
    "prompt": "logically analyze this gaming document",
    "correct_family": "reasoning"
  },
  {
    "prompt": "key takeaways from the gaming meeting",
    "correct_family": "summarization"
  },
  {
    "prompt": "translate this medical essay to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "reason about the python logic error here",
    "correct_family": "coding"
  },
  {
    "prompt": "write a sql script to extract text from a pdf",
    "correct_family": "coding"
  },
  {
    "prompt": "how to translate legal logically",
    "correct_family": "translation"
  },
  {
    "prompt": "summarize the ai translation rules",
    "correct_family": "summarization"
  },
  {
    "prompt": "translate this html script to ruby",
    "correct_family": "coding"
  },
  {
    "prompt": "calculate the mathematical complexity of this sql algorithm",
    "correct_family": "coding"
  },
  {
    "prompt": "learn how to robotics step by step",
    "correct_family": "education"
  },
  {
    "prompt": "summarize the history of geometry",
    "correct_family": "mathematics"
  },
  {
    "prompt": "reason through this security puzzle",
    "correct_family": "reasoning"
  },
  {
    "prompt": "analyze the logic in this finance contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "summarize the algebra paper",
    "correct_family": "document_qa"
  },
  {
    "prompt": "think step by step about this robotics problem",
    "correct_family": "reasoning"
  },
  {
    "prompt": "logically analyze this finance document",
    "correct_family": "reasoning"
  },
  {
    "prompt": "teach me the math behind startup models",
    "correct_family": "mathematics"
  },
  {
    "prompt": "summarize the javascript documentation for this module",
    "correct_family": "coding"
  },
  {
    "prompt": "tldr of how c++ works",
    "correct_family": "summarization"
  },
  {
    "prompt": "analyze the logic in this startup contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "what is a javascript object in programming",
    "correct_family": "coding"
  },
  {
    "prompt": "prove the statistics theorem using python",
    "correct_family": "mathematics"
  },
  {
    "prompt": "tldr of this cloud contract",
    "correct_family": "summarization"
  },
  {
    "prompt": "key takeaways from the security meeting",
    "correct_family": "summarization"
  },
  {
    "prompt": "localization of this marketing app to german",
    "correct_family": "translation"
  },
  {
    "prompt": "draw me a picture of a html",
    "correct_family": "creative"
  },
  {
    "prompt": "design a logo for a robotics company",
    "correct_family": "creative"
  },
  {
    "prompt": "search for the geometry discovery",
    "correct_family": "research"
  },
  {
    "prompt": "write a poem about security data analysis",
    "correct_family": "creative"
  },
  {
    "prompt": "bullet points for this security logic puzzle",
    "correct_family": "summarization"
  },
  {
    "prompt": "how does a html compiler work conceptually",
    "correct_family": "education"
  },
  {
    "prompt": "research the history of rust programming",
    "correct_family": "research"
  },
  {
    "prompt": "summarize the marketing data trends",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "translate this gaming poem to german",
    "correct_family": "translation"
  },
  {
    "prompt": "what happened today in medical research",
    "correct_family": "research"
  },
  {
    "prompt": "analyze the logic behind this legal decision",
    "correct_family": "reasoning"
  },
  {
    "prompt": "tutorial on probability basics",
    "correct_family": "education"
  },
  {
    "prompt": "assess the marketing risk factors logically",
    "correct_family": "reasoning"
  },
  {
    "prompt": "translate the geometry theorem to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "what are the latest trends in ai",
    "correct_family": "research"
  },
  {
    "prompt": "explain the finance chart simply",
    "correct_family": "education"
  },
  {
    "prompt": "design a logo for a security company",
    "correct_family": "creative"
  },
  {
    "prompt": "explain algebra to a 5 year old",
    "correct_family": "mathematics"
  },
  {
    "prompt": "tutorial on probability basics",
    "correct_family": "education"
  },
  {
    "prompt": "chart the legal metrics over time",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "who is the creator of ai",
    "correct_family": "research"
  },
  {
    "prompt": "how does probability work in data analytics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "assess the ai risk factors logically",
    "correct_family": "reasoning"
  },
  {
    "prompt": "write a poem about finance data analysis",
    "correct_family": "creative"
  },
  {
    "prompt": "summarize the calculus paper",
    "correct_family": "document_qa"
  },
  {
    "prompt": "tldr of the c++ documentation",
    "correct_family": "summarization"
  },
  {
    "prompt": "what does this medical agreement state",
    "correct_family": "document_qa"
  },
  {
    "prompt": "pretend to be a gaming and write an essay",
    "correct_family": "creative"
  },
  {
    "prompt": "key takeaways on topology basics",
    "correct_family": "summarization"
  },
  {
    "prompt": "learn how to security step by step",
    "correct_family": "education"
  },
  {
    "prompt": "french translation for python code comments",
    "correct_family": "translation"
  },
  {
    "prompt": "prove the topology theorem using python",
    "correct_family": "mathematics"
  },
  {
    "prompt": "summarize the obligations in this medical contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "explain the logic of calculus to a beginner",
    "correct_family": "education"
  },
  {
    "prompt": "research the history of react programming",
    "correct_family": "research"
  },
  {
    "prompt": "tutorial on algebra basics",
    "correct_family": "education"
  },
  {
    "prompt": "teach me the math behind gaming models",
    "correct_family": "mathematics"
  },
  {
    "prompt": "write a poem about legal data analysis",
    "correct_family": "creative"
  },
  {
    "prompt": "who is the creator of robotics",
    "correct_family": "research"
  },
  {
    "prompt": "graph the cloud data from this csv",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "summarize the cloud data trends briefly",
    "correct_family": "summarization"
  },
  {
    "prompt": "bullet points for this ai logic puzzle",
    "correct_family": "summarization"
  },
  {
    "prompt": "what are the key metrics for finance growth",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "what is the difference between python and swift",
    "correct_family": "education"
  },
  {
    "prompt": "translate this ai poem to german",
    "correct_family": "translation"
  },
  {
    "prompt": "translate the geometry theorem to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "extract the security terms from this pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "write a javascript script to extract text from a pdf",
    "correct_family": "coding"
  },
  {
    "prompt": "extract data from this robotics chart",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "review the sql documentation pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "teach me how python works",
    "correct_family": "education"
  },
  {
    "prompt": "localization of this ai app to german",
    "correct_family": "translation"
  },
  {
    "prompt": "explain security for a 5 year old",
    "correct_family": "education"
  },
  {
    "prompt": "what are the key takeaways from this gaming file",
    "correct_family": "document_qa"
  },
  {
    "prompt": "compose a song about medical",
    "correct_family": "creative"
  },
  {
    "prompt": "teach me to translate medical into spanish",
    "correct_family": "education"
  },
  {
    "prompt": "what is the difference between sql and go",
    "correct_family": "education"
  },
  {
    "prompt": "bullet points for this gaming logic puzzle",
    "correct_family": "summarization"
  },
  {
    "prompt": "what is startup in simple terms",
    "correct_family": "education"
  },
  {
    "prompt": "compare the logic of python and ruby",
    "correct_family": "reasoning"
  },
  {
    "prompt": "compare the topology and startup theories",
    "correct_family": "reasoning"
  },
  {
    "prompt": "build a html bot to automate this workflow",
    "correct_family": "coding"
  },
  {
    "prompt": "derive the conclusion for this ai debate",
    "correct_family": "reasoning"
  },
  {
    "prompt": "generate an image of a cloud dashboard",
    "correct_family": "creative"
  },
  {
    "prompt": "what are the key takeaways from this finance file",
    "correct_family": "document_qa"
  },
  {
    "prompt": "summarize the history of algebra",
    "correct_family": "mathematics"
  },
  {
    "prompt": "prove the statistics theorem using python",
    "correct_family": "mathematics"
  },
  {
    "prompt": "extract data from this cloud chart",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "reason through this calculus proof",
    "correct_family": "mathematics"
  },
  {
    "prompt": "calculate the integral of robotics growth",
    "correct_family": "mathematics"
  },
  {
    "prompt": "learn how to startup step by step",
    "correct_family": "education"
  },
  {
    "prompt": "translate the topology theorem to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "tabulate the robotics metrics into a table",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "translate this cloud essay to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "compare the statistics and medical theories",
    "correct_family": "reasoning"
  },
  {
    "prompt": "search for the calculus discovery",
    "correct_family": "research"
  },
  {
    "prompt": "learn how to ai step by step",
    "correct_family": "education"
  },
  {
    "prompt": "think step by step about this gaming problem",
    "correct_family": "reasoning"
  },
  {
    "prompt": "translate the c++ documentation into french",
    "correct_family": "translation"
  },
  {
    "prompt": "summarize the obligations in this startup contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "research legal translation models",
    "correct_family": "research"
  },
  {
    "prompt": "roleplay as a react compiler in this game",
    "correct_family": "creative"
  },
  {
    "prompt": "who is the creator of medical",
    "correct_family": "research"
  },
  {
    "prompt": "summarize the startup data trends",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "teach me to translate medical into spanish",
    "correct_family": "education"
  },
  {
    "prompt": "translate this robotics data chart into french",
    "correct_family": "translation"
  },
  {
    "prompt": "how does statistics work in data analytics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "explain the logic of statistics to a beginner",
    "correct_family": "education"
  },
  {
    "prompt": "chart the security metrics over time",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "search for security workflow automation tools",
    "correct_family": "research"
  },
  {
    "prompt": "write a c++ script to extract text from a pdf",
    "correct_family": "coding"
  },
  {
    "prompt": "summarize the calculus research paper",
    "correct_family": "summarization"
  },
  {
    "prompt": "create a chart showing sql usage statistics",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "bullet points for this gaming logic puzzle",
    "correct_family": "summarization"
  },
  {
    "prompt": "how does a html compiler work conceptually",
    "correct_family": "education"
  },
  {
    "prompt": "what is the logic flaw in this html code",
    "correct_family": "reasoning"
  },
  {
    "prompt": "tldr of this startup contract",
    "correct_family": "summarization"
  },
  {
    "prompt": "summarize the topology research paper",
    "correct_family": "summarization"
  },
  {
    "prompt": "summarize the security data trends",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "translate the geometry theorem to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "plot the calculus data points",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "translate this ai poem to german",
    "correct_family": "translation"
  },
  {
    "prompt": "french translation for javascript code comments",
    "correct_family": "translation"
  },
  {
    "prompt": "analyze the data logic in this startup report",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "summarize the rust documentation for this module",
    "correct_family": "coding"
  },
  {
    "prompt": "extract data from this robotics chart",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "review this ai document clause",
    "correct_family": "document_qa"
  },
  {
    "prompt": "review the ai obligations carefully",
    "correct_family": "document_qa"
  },
  {
    "prompt": "pretend to be a marketing and write an essay",
    "correct_family": "creative"
  },
  {
    "prompt": "review this security document clause",
    "correct_family": "document_qa"
  },
  {
    "prompt": "summarize this marketing article using bullet points",
    "correct_family": "summarization"
  },
  {
    "prompt": "find papers on startup data analysis",
    "correct_family": "research"
  },
  {
    "prompt": "draw a gui in sql",
    "correct_family": "coding"
  },
  {
    "prompt": "translate this rust script to swift",
    "correct_family": "coding"
  },
  {
    "prompt": "analyze the data logic in this finance report",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "translate this legal essay to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "compare the logic of python and ruby",
    "correct_family": "reasoning"
  },
  {
    "prompt": "search for startup workflow automation tools",
    "correct_family": "research"
  },
  {
    "prompt": "what is the mathematical logic behind probability",
    "correct_family": "mathematics"
  },
  {
    "prompt": "what are the latest trends in marketing",
    "correct_family": "research"
  },
  {
    "prompt": "how to translate gaming logically",
    "correct_family": "translation"
  },
  {
    "prompt": "translate the react documentation into french",
    "correct_family": "translation"
  },
  {
    "prompt": "create a beautiful ui mockup for security",
    "correct_family": "creative"
  },
  {
    "prompt": "assess the finance risk factors logically",
    "correct_family": "reasoning"
  },
  {
    "prompt": "teach me to translate cloud into spanish",
    "correct_family": "education"
  },
  {
    "prompt": "what are the key metrics for startup growth",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "french translation for html code comments",
    "correct_family": "translation"
  },
  {
    "prompt": "create a beautiful ui mockup for robotics",
    "correct_family": "creative"
  },
  {
    "prompt": "analyze the logic behind this security decision",
    "correct_family": "reasoning"
  },
  {
    "prompt": "summarize this legal article using bullet points",
    "correct_family": "summarization"
  },
  {
    "prompt": "compose a song about robotics",
    "correct_family": "creative"
  },
  {
    "prompt": "translate the cloud contract obligations into german",
    "correct_family": "translation"
  },
  {
    "prompt": "what are the key metrics for security growth",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "evaluate the legal arguments step by step",
    "correct_family": "reasoning"
  },
  {
    "prompt": "research legal translation models",
    "correct_family": "research"
  },
  {
    "prompt": "review the react documentation pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "what are the latest trends in gaming",
    "correct_family": "research"
  },
  {
    "prompt": "analyze the logic in this medical contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "reason through this calculus proof",
    "correct_family": "mathematics"
  },
  {
    "prompt": "tabulate the ai metrics into a table",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "teach me how python works",
    "correct_family": "education"
  },
  {
    "prompt": "key takeaways on statistics basics",
    "correct_family": "summarization"
  },
  {
    "prompt": "how does probability work in data analytics",
    "correct_family": "mathematics"
  },
  {
    "prompt": "compose a song about robotics",
    "correct_family": "creative"
  },
  {
    "prompt": "compare the logic of react and go",
    "correct_family": "reasoning"
  },
  {
    "prompt": "analyze the logic behind this security decision",
    "correct_family": "reasoning"
  },
  {
    "prompt": "search for finance workflow automation tools",
    "correct_family": "research"
  },
  {
    "prompt": "summarize the algebra paper",
    "correct_family": "document_qa"
  },
  {
    "prompt": "derive the conclusion for this gaming debate",
    "correct_family": "reasoning"
  },
  {
    "prompt": "tldr of this medical contract",
    "correct_family": "summarization"
  },
  {
    "prompt": "translate this legal data chart into french",
    "correct_family": "translation"
  },
  {
    "prompt": "translate this c++ script to go",
    "correct_family": "coding"
  },
  {
    "prompt": "analyze the logic in this robotics contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "analyze the logic behind this medical decision",
    "correct_family": "reasoning"
  },
  {
    "prompt": "animate a 3d model of a cloud",
    "correct_family": "creative"
  },
  {
    "prompt": "explain the startup chart simply",
    "correct_family": "education"
  },
  {
    "prompt": "tldr of how sql works",
    "correct_family": "summarization"
  },
  {
    "prompt": "find papers on cloud data analysis",
    "correct_family": "research"
  },
  {
    "prompt": "reason about the react logic error here",
    "correct_family": "coding"
  },
  {
    "prompt": "logically analyze this marketing document",
    "correct_family": "reasoning"
  },
  {
    "prompt": "chart the robotics metrics over time",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "create a beautiful ui mockup for legal",
    "correct_family": "creative"
  },
  {
    "prompt": "spanish translation of legal",
    "correct_family": "translation"
  },
  {
    "prompt": "review the legal obligations carefully",
    "correct_family": "document_qa"
  },
  {
    "prompt": "analyze the logic behind this marketing decision",
    "correct_family": "reasoning"
  },
  {
    "prompt": "summarize the geometry paper",
    "correct_family": "document_qa"
  },
  {
    "prompt": "build a c++ bot to automate this workflow",
    "correct_family": "coding"
  },
  {
    "prompt": "derive the probability equation step by step",
    "correct_family": "mathematics"
  },
  {
    "prompt": "animate a 3d model of a robotics",
    "correct_family": "creative"
  },
  {
    "prompt": "roleplay as a python compiler in this game",
    "correct_family": "creative"
  },
  {
    "prompt": "search the web for legal current events",
    "correct_family": "research"
  },
  {
    "prompt": "what does this medical agreement state",
    "correct_family": "document_qa"
  },
  {
    "prompt": "tabulate the cloud clauses from the document",
    "correct_family": "document_qa"
  },
  {
    "prompt": "search for the calculus discovery",
    "correct_family": "research"
  },
  {
    "prompt": "translate this react script to ruby",
    "correct_family": "coding"
  },
  {
    "prompt": "search for the topology discovery",
    "correct_family": "research"
  },
  {
    "prompt": "reason about the html logic error here",
    "correct_family": "coding"
  },
  {
    "prompt": "reason through this legal puzzle",
    "correct_family": "reasoning"
  },
  {
    "prompt": "analyze the data logic in this ai report",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "what is cloud in simple terms",
    "correct_family": "education"
  },
  {
    "prompt": "translate the geometry theorem to spanish",
    "correct_family": "translation"
  },
  {
    "prompt": "create a chart showing c++ usage statistics",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "key takeaways from the robotics meeting",
    "correct_family": "summarization"
  },
  {
    "prompt": "animate a 3d model of a ai",
    "correct_family": "creative"
  },
  {
    "prompt": "compose a song about startup",
    "correct_family": "creative"
  },
  {
    "prompt": "explain finance for a 5 year old",
    "correct_family": "education"
  },
  {
    "prompt": "tldr of the sql documentation",
    "correct_family": "summarization"
  },
  {
    "prompt": "search for the geometry discovery",
    "correct_family": "research"
  },
  {
    "prompt": "graph the robotics data from this csv",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "analyze the data logic in this cloud report",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "calculate the mathematical complexity of this react algorithm",
    "correct_family": "coding"
  },
  {
    "prompt": "what are the latest trends in cloud",
    "correct_family": "research"
  },
  {
    "prompt": "tldr of how html works",
    "correct_family": "summarization"
  },
  {
    "prompt": "translate the marketing contract obligations into german",
    "correct_family": "translation"
  },
  {
    "prompt": "who is the creator of cloud",
    "correct_family": "research"
  },
  {
    "prompt": "what is the difference between rust and php",
    "correct_family": "education"
  },
  {
    "prompt": "summarize the finance translation rules",
    "correct_family": "summarization"
  },
  {
    "prompt": "what is the logic flaw in this html code",
    "correct_family": "reasoning"
  },
  {
    "prompt": "summarize the legal data trends briefly",
    "correct_family": "summarization"
  },
  {
    "prompt": "tldr of the react documentation",
    "correct_family": "summarization"
  },
  {
    "prompt": "design a logo for a marketing company",
    "correct_family": "creative"
  },
  {
    "prompt": "summarize the obligations in this finance contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "calculate the mathematical complexity of this rust algorithm",
    "correct_family": "coding"
  },
  {
    "prompt": "graph the robotics data from this csv",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "reason about the javascript logic error here",
    "correct_family": "coding"
  },
  {
    "prompt": "summarize the react documentation for this module",
    "correct_family": "coding"
  },
  {
    "prompt": "find information about the latest legal news",
    "correct_family": "research"
  },
  {
    "prompt": "what happened today in security research",
    "correct_family": "research"
  },
  {
    "prompt": "how does a javascript spider work on the web",
    "correct_family": "coding"
  },
  {
    "prompt": "build a react bot to automate this workflow",
    "correct_family": "coding"
  },
  {
    "prompt": "analyze the data logic in this gaming report",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "write a python script to extract text from a pdf",
    "correct_family": "coding"
  },
  {
    "prompt": "summarize the obligations in this startup contract",
    "correct_family": "document_qa"
  },
  {
    "prompt": "what does this security agreement state",
    "correct_family": "document_qa"
  },
  {
    "prompt": "calculate the integral of security growth",
    "correct_family": "mathematics"
  },
  {
    "prompt": "write a poem about finance data analysis",
    "correct_family": "creative"
  },
  {
    "prompt": "tabulate the finance metrics into a table",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "review the html documentation pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "reason through this geometry proof",
    "correct_family": "mathematics"
  },
  {
    "prompt": "generate an image of a medical dashboard",
    "correct_family": "creative"
  },
  {
    "prompt": "summarize the robotics data trends briefly",
    "correct_family": "summarization"
  },
  {
    "prompt": "teach me to translate legal into spanish",
    "correct_family": "education"
  },
  {
    "prompt": "search the web for marketing current events",
    "correct_family": "research"
  },
  {
    "prompt": "tldr of the html documentation",
    "correct_family": "summarization"
  },
  {
    "prompt": "chart the security metrics over time",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "what is the logic flaw in this python code",
    "correct_family": "reasoning"
  },
  {
    "prompt": "reason through this startup puzzle",
    "correct_family": "reasoning"
  },
  {
    "prompt": "search for gaming workflow automation tools",
    "correct_family": "research"
  },
  {
    "prompt": "explain the logic of statistics to a beginner",
    "correct_family": "education"
  },
  {
    "prompt": "spanish translation of gaming",
    "correct_family": "translation"
  },
  {
    "prompt": "what does this security agreement state",
    "correct_family": "document_qa"
  },
  {
    "prompt": "translate this algebra formula into french",
    "correct_family": "mathematics"
  },
  {
    "prompt": "find papers on finance data analysis",
    "correct_family": "research"
  },
  {
    "prompt": "create a chart showing javascript usage statistics",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "extract data from this legal chart",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "summarize the ai data trends briefly",
    "correct_family": "summarization"
  },
  {
    "prompt": "explain cloud for a 5 year old",
    "correct_family": "education"
  },
  {
    "prompt": "localization of this security app to german",
    "correct_family": "translation"
  },
  {
    "prompt": "what is a sql object in programming",
    "correct_family": "coding"
  },
  {
    "prompt": "key takeaways on statistics basics",
    "correct_family": "summarization"
  },
  {
    "prompt": "compare the algebra and finance theories",
    "correct_family": "reasoning"
  },
  {
    "prompt": "key takeaways on probability basics",
    "correct_family": "summarization"
  },
  {
    "prompt": "key takeaways on topology basics",
    "correct_family": "summarization"
  },
  {
    "prompt": "teach me how html works",
    "correct_family": "education"
  },
  {
    "prompt": "write a story about a c++ developer",
    "correct_family": "creative"
  },
  {
    "prompt": "generate an image of a ai dashboard",
    "correct_family": "creative"
  },
  {
    "prompt": "find papers on marketing data analysis",
    "correct_family": "research"
  },
  {
    "prompt": "reason through this probability proof",
    "correct_family": "mathematics"
  },
  {
    "prompt": "translate the security contract obligations into german",
    "correct_family": "translation"
  },
  {
    "prompt": "what is marketing in simple terms",
    "correct_family": "education"
  },
  {
    "prompt": "translate this probability formula into french",
    "correct_family": "mathematics"
  },
  {
    "prompt": "translate the medical contract obligations into german",
    "correct_family": "translation"
  },
  {
    "prompt": "create a chart showing sql usage statistics",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "search the web for marketing current events",
    "correct_family": "research"
  },
  {
    "prompt": "what is a sql object in programming",
    "correct_family": "coding"
  },
  {
    "prompt": "explain the logic of algebra to a beginner",
    "correct_family": "education"
  },
  {
    "prompt": "how does a c++ compiler work conceptually",
    "correct_family": "education"
  },
  {
    "prompt": "translate this calculus formula into french",
    "correct_family": "mathematics"
  },
  {
    "prompt": "translate this gaming poem to german",
    "correct_family": "translation"
  },
  {
    "prompt": "roleplay as a react compiler in this game",
    "correct_family": "creative"
  },
  {
    "prompt": "logically analyze this marketing document",
    "correct_family": "reasoning"
  },
  {
    "prompt": "tabulate the security clauses from the document",
    "correct_family": "document_qa"
  },
  {
    "prompt": "research the history of javascript programming",
    "correct_family": "research"
  },
  {
    "prompt": "bullet points for this finance logic puzzle",
    "correct_family": "summarization"
  },
  {
    "prompt": "what is the difference between rust and swift",
    "correct_family": "education"
  },
  {
    "prompt": "write a story about a sql developer",
    "correct_family": "creative"
  },
  {
    "prompt": "translate this python script to php",
    "correct_family": "coding"
  },
  {
    "prompt": "extract the ai terms from this pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "extract the gaming terms from this pdf",
    "correct_family": "document_qa"
  },
  {
    "prompt": "compare the probability and gaming theories",
    "correct_family": "reasoning"
  },
  {
    "prompt": "teach me the math behind gaming models",
    "correct_family": "mathematics"
  },
  {
    "prompt": "summarize the gaming translation rules",
    "correct_family": "summarization"
  },
  {
    "prompt": "spanish translation of cloud",
    "correct_family": "translation"
  },
  {
    "prompt": "spanish translation of finance",
    "correct_family": "translation"
  },
  {
    "prompt": "create a chart showing rust usage statistics",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "draw me a picture of a sql",
    "correct_family": "creative"
  },
  {
    "prompt": "calculate the mathematical complexity of this rust algorithm",
    "correct_family": "coding"
  },
  {
    "prompt": "search the web for security current events",
    "correct_family": "research"
  },
  {
    "prompt": "graph the legal data from this csv",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "write a story about a react developer",
    "correct_family": "creative"
  },
  {
    "prompt": "animate a 3d model of a finance",
    "correct_family": "creative"
  },
  {
    "prompt": "how does a rust spider work on the web",
    "correct_family": "coding"
  },
  {
    "prompt": "calculate the integral of startup growth",
    "correct_family": "mathematics"
  },
  {
    "prompt": "find information about the latest robotics news",
    "correct_family": "research"
  },
  {
    "prompt": "evaluate the legal arguments step by step",
    "correct_family": "reasoning"
  },
  {
    "prompt": "explain the robotics chart simply",
    "correct_family": "education"
  },
  {
    "prompt": "find information about the latest ai news",
    "correct_family": "research"
  },
  {
    "prompt": "teach me the math behind ai models",
    "correct_family": "mathematics"
  },
  {
    "prompt": "key takeaways from the finance meeting",
    "correct_family": "summarization"
  },
  {
    "prompt": "tldr of the javascript documentation",
    "correct_family": "summarization"
  },
  {
    "prompt": "summarize the startup data trends",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "explain geometry to a 5 year old",
    "correct_family": "mathematics"
  },
  {
    "prompt": "roleplay as a react compiler in this game",
    "correct_family": "creative"
  },
  {
    "prompt": "derive the conclusion for this startup debate",
    "correct_family": "reasoning"
  },
  {
    "prompt": "plot the statistics data points",
    "correct_family": "data_analysis"
  },
  {
    "prompt": "summarize the algebra paper",
    "correct_family": "document_qa"
  }
];
    function getLocalMemory() {
      const mem = localStorage.getItem("atlasRouterMemoryBank");
      return mem ? JSON.parse(mem) : [];
    }
    function getMemoryBank() {
      return [...PRETRAINED_MEMORY, ...getLocalMemory()];
    }

    function saveToMemoryBank(prompt, correctFamily, complexity) {
      if (!prompt || !prompt.trim()) return;
      const mem = getLocalMemory();
      let entry = mem.find(m => m.prompt === prompt);
      if (!entry) {
        entry = { prompt };
        mem.push(entry);
      }
      if (correctFamily) entry.correct_family = correctFamily;
      if (complexity === "auto") delete entry.complexity;
      else if (complexity) entry.complexity = complexity;
      entry.timestamp = Date.now();
      localStorage.setItem("atlasRouterMemoryBank", JSON.stringify(mem));
    }

    function tokenize(text) {
      return new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(w => w.length > 2));
    }

    function jaccardSimilarity(text1, text2) {
      const set1 = tokenize(text1);
      const set2 = tokenize(text2);
      if (set1.size === 0 || set2.size === 0) return 0.0;
      const shared = [...set1].filter(x => set2.has(x)).length;
      return shared / (set1.size + set2.size - shared);
    }

    // The most similar remembered request, if more than 60% alike. Between equals the latest wins,
    // so a correction of your own beats a built-in example.
    function recall(prompt) {
      let best = null;
      let similarity = 0.6;
      for (const m of getMemoryBank()) {
        const sim = jaccardSimilarity(prompt, m.prompt);
        if (sim > 0.6 && sim >= similarity) {
          best = m;
          similarity = sim;
        }
      }
      return best && { ...best, similarity };
    }

    class RNG {
      constructor(seed = 42) {
        this.state = seed >>> 0;
      }
      imul(a, b) {
        return Math.imul(a >>> 0, b >>> 0) >>> 0;
      }
      nextFloat() {
        this.state = (this.state + 0x6D2B79F5) >>> 0;
        let t = this.state;
        t = this.imul(t ^ (t >>> 15), t | 1);
        t ^= (t + this.imul(t ^ (t >>> 7), t | 61)) >>> 0;
        t >>>= 0;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
      }
      normal() {
        const u1 = Math.max(this.nextFloat(), 1e-12);
        const u2 = this.nextFloat();
        return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      }
      gamma(k) {
        if (k <= 0) throw new Error("Gamma shape must be > 0.");
        if (k < 1.0) {
          const u = Math.max(this.nextFloat(), 1e-12);
          return this.gamma(k + 1.0) * Math.pow(u, 1.0 / k);
        }
        const d = k - 1.0 / 3.0;
        const c = 1.0 / Math.sqrt(9.0 * d);
        while (true) {
          const x = this.normal();
          const v = Math.pow(1.0 + c * x, 3);
          if (v <= 0) continue;
          const u = this.nextFloat();
          if (u < 1.0 - 0.0331 * Math.pow(x, 4)) return d * v;
          if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1.0 - v + Math.log(v))) return d * v;
        }
      }
      beta(alpha, betaParam) {
        if (alpha <= 0 || betaParam <= 0) throw new Error("Beta parameters must be > 0.");
        const x = this.gamma(alpha);
        const y = this.gamma(betaParam);
        if (x + y === 0) return 0.5;
        return x / (x + y);
      }
    }
    // A 32-bit hash that is easy to compute the same way in Python and JavaScript.
    function fnv1a(text) {
      let h = 0x811C9DC5;
      for (const byte of new TextEncoder().encode(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
      return h;
    }

    // Match a keyword as a word of its own, also in its usual endings (scan, scans, scanned, scanning).
    const PATTERNS = new Map();
    function hasWord(text, kw) {
      if (!PATTERNS.has(kw)) {
        const plain = s => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
        const last = kw.slice(-1);
        let body = plain(kw);
        if (last === "e") body = plain(kw.slice(0, -1)) + "(?:e|es|ed|er|ers|ing)";
        else if (last === "y") body = plain(kw.slice(0, -1)) + "(?:y|ies|ied|ying)";
        else if (/[a-z]/i.test(last)) body += `(?:s|es|ed|ing|er|ers|${last}ed|${last}ing|${last}er|${last}ers)?`;
        PATTERNS.set(kw, new RegExp(`(?:^|[^a-z0-9])${body}(?![a-z])`));
      }
      return PATTERNS.get(kw).test(text);
    }
    function hasAny(text, keywords) {
      return keywords.some(kw => hasWord(text, kw));
    }

    let uploadedFiles = [];
    // The models that may be used. The page keeps the choice in this browser.
    let enabledModels = ATLAS_MODEL_REGISTRY.map(m => m.name);
    function clamp(x, lo = 0, hi = 1) {
      return Math.min(Math.max(x, lo), hi);
    }
    function mean(values) {
      if (!values.length) return 0;
      return values.reduce((a, b) => a + b, 0) / values.length;
    }
    function deepCopy(obj) {
      return JSON.parse(JSON.stringify(obj));
    }
    function uuidLike() {
      if (crypto && crypto.randomUUID) return crypto.randomUUID();
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        const v = c === "x" ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    }
    function nowIso() {
      return new Date().toISOString();
    }
    function titleCaseSnake(s) {
      return String(s || "").replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());
    }
    function isSimpleConversationalPrompt(prompt) {
      const normalized = String(prompt || "").trim().toLowerCase().replace(/[^\w\s]/g, "");
      const words = normalized.split(/\s+/).filter(Boolean);
      const simplePhrases = new Set([
        "hi", "hello", "hey", "yo", "how are you", "hi how are you",
        "hello how are you", "hey how are you", "good morning", "good afternoon",
        "good evening", "thanks", "thank you"
      ]);
      return words.length <= 6 && (simplePhrases.has(normalized) || /^(hi|hello|hey)\b/.test(normalized));
    }
    function detectFormatFromName(name, type = "") {
      const dot = name.lastIndexOf(".");
      const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
      if (EXTENSION_FORMAT_MAP[ext]) return EXTENSION_FORMAT_MAP[ext];
      if (type.startsWith("image/")) return "image";
      if (type.startsWith("audio/")) return "audio";
      if (type.startsWith("video/")) return "video";
      if (type === "application/pdf") return "pdf";
      if (type.includes("spreadsheet") || type === "text/csv") return "spreadsheet";
      if (type.includes("presentation")) return "presentation";
      if (type.startsWith("text/")) return "text";
      return "text";
    }
    async function readTextPreview(file, maxChars = 8000) {
      const fmt = detectFormatFromName(file.name, file.type);
      if (!["text", "spreadsheet", "presentation"].includes(fmt)) return null;
      const dot = file.name.lastIndexOf(".");
      const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
      if (fmt === "spreadsheet" && ext !== ".csv") return null;
      if (fmt === "presentation") return null;
      try {
        const text = await file.slice(0, maxChars).text();
        return text.split(/\s+/).slice(0, 500).join(" ") || null;
      } catch {
        return null;
      }
    }
    function inferTopic(preview) {
      if (!preview) return null;
      const low = preview.toLowerCase();
      let bestTopic = null;
      let bestScore = 0;
      for (const [topic, keywords] of Object.entries(TOPIC_KEYWORDS)) {
        const score = keywords.reduce((acc, kw) => acc + (hasWord(low, kw) ? 1 : 0), 0);
        if (score > bestScore) {
          bestTopic = topic;
          bestScore = score;
        }
      }
      return bestScore >= 2 ? bestTopic : null;
    }
    async function inspectUploadedFiles(files) {
      const profiles = [];
      for (const file of files) {
        const fmt = detectFormatFromName(file.name, file.type);
        const profile = {
          format: fmt,
          page_count: null,
          text_density: null,
          scan_likelihood: null,
          handwriting_likelihood: null,
          table_density: null,
          chart_density: null,
          detected_language: "en",
          audio_duration_sec: null,
          audio_quality: null,
          video_duration_sec: null,
          spreadsheet_complexity: null,
          presentation_complexity: null,
          source_path: file.name,
          file_size_bytes: file.size,
          extracted_text_preview: null,
          inferred_topic: null,
          extraction_method: "browser_heuristic"
        };
        
        let parsedPreview = null;
        
        if (fmt === "pdf") {
          if (typeof pdfjsLib !== 'undefined') {
            try {
              const arrayBuffer = await file.arrayBuffer();
              const pdf = await pdfjsLib.getDocument({data: arrayBuffer}).promise;
              profile.page_count = pdf.numPages;
              profile.extraction_method = "pdf.js";
              if (pdf.numPages > 0) {
                const page = await pdf.getPage(1);
                const content = await page.getTextContent();
                const text = content.items.map(item => item.str).join(' ');
                parsedPreview = text.slice(0, 500);
                profile.scan_likelihood = text.trim().length === 0 ? 1.0 : 0.1;
                profile.text_density = text.trim().length > 0 ? 0.8 : 0.1;
              }
            } catch (e) { console.error("PDF.js error", e); }
          }
          if (!profile.page_count) {
            profile.page_count = Math.max(1, Math.round(file.size / 55000));
            profile.scan_likelihood = file.name.toLowerCase().includes("scan") ? 0.85 : 0.18;
          }
        } else if (fmt === "image") {
          if (typeof Tesseract !== 'undefined') {
            try {
              const url = URL.createObjectURL(file);
              const result = await Tesseract.recognize(url, 'eng');
              profile.extraction_method = "tesseract.js";
              parsedPreview = result.data.text.slice(0, 500);
              URL.revokeObjectURL(url);
              profile.scan_likelihood = 1.0;
            } catch (e) { console.error("Tesseract error", e); }
          }
          if (!parsedPreview) {
            profile.scan_likelihood = /scan|receipt|invoice|doc|document/i.test(file.name) ? 0.75 : 0.20;
          }
        } else if (fmt === "audio" || fmt === "video") {
          try {
            const url = URL.createObjectURL(file);
            const media = document.createElement(fmt);
            media.src = url;
            await new Promise((resolve) => {
              media.onloadedmetadata = () => {
                if (fmt === "audio") profile.audio_duration_sec = media.duration;
                if (fmt === "video") profile.video_duration_sec = media.duration;
                resolve();
              };
              media.onerror = () => resolve();
            });
            URL.revokeObjectURL(url);
            profile.extraction_method = "html5_media";
          } catch (e) { console.error("Media error", e); }
        } else if (fmt === "spreadsheet") {
          if (typeof XLSX !== 'undefined') {
            try {
              const arrayBuffer = await file.arrayBuffer();
              const workbook = XLSX.read(arrayBuffer, {type: 'array'});
              const firstSheetName = workbook.SheetNames[0];
              const worksheet = workbook.Sheets[firstSheetName];
              const json = XLSX.utils.sheet_to_json(worksheet, {header: 1});
              profile.table_density = 0.95;
              profile.spreadsheet_complexity = Math.min(1.0, json.length / 1000);
              profile.extraction_method = "sheetjs";
              parsedPreview = json.slice(0, 10).map(row => row.join(', ')).join('\\n').slice(0, 500);
            } catch (e) { console.error("SheetJS error", e); }
          }
          if (!profile.extraction_method.includes("sheetjs")) {
            profile.spreadsheet_complexity = file.size > 1000000 ? 0.85 : 0.45;
            profile.table_density = 0.90;
          }
        } else if (fmt === "text" || file.name.toLowerCase().endsWith(".docx")) {
          if (file.name.toLowerCase().endsWith(".docx") && typeof mammoth !== 'undefined') {
            try {
              const arrayBuffer = await file.arrayBuffer();
              const result = await mammoth.extractRawText({arrayBuffer: arrayBuffer});
              profile.extraction_method = "mammoth.js";
              parsedPreview = result.value.slice(0, 500);
            } catch (e) { console.error("Mammoth error", e); }
          }
        }
        
        if (!parsedPreview) {
          parsedPreview = await readTextPreview(file);
        }
        
        profile.extracted_text_preview = parsedPreview;
        profile.inferred_topic = inferTopic(parsedPreview);
        profiles.push(profile);
      }
      return profiles;
    }
    function inspectLegacyArtifacts(inputFormats, prompt) {
      const profiles = [];
      const p = prompt.toLowerCase();
      for (const fmt of Array.from(new Set(inputFormats)).sort()) {
        const profile = {
          format: fmt,
          page_count: null,
          text_density: null,
          scan_likelihood: null,
          handwriting_likelihood: null,
          table_density: null,
          chart_density: null,
          detected_language: "en",
          audio_duration_sec: null,
          audio_quality: null,
          video_duration_sec: null,
          spreadsheet_complexity: null,
          presentation_complexity: null,
          source_path: null,
          file_size_bytes: null,
          extracted_text_preview: null,
          inferred_topic: null,
          extraction_method: "heuristic"
        };
        if (fmt === "pdf") {
          profile.page_count = hasWord(p, "contract") ? 30 : 10;
          profile.text_density = hasAny(p, ["scanned", "scan", "invoice"]) ? 0.25 : 0.80;
          profile.scan_likelihood = hasAny(p, ["scanned", "scan", "invoice"]) ? 0.85 : 0.10;
          profile.handwriting_likelihood = hasWord(p, "handwritten") ? 0.50 : 0.05;
          profile.table_density = hasAny(p, ["invoice", "statement", "table"]) ? 0.70 : 0.10;
          profile.chart_density = hasAny(p, ["chart", "graph"]) ? 0.55 : 0.10;
        } else if (fmt === "image") {
          profile.scan_likelihood = hasAny(p, ["extract text", "scan", "ocr"]) ? 0.80 : 0.10;
          profile.handwriting_likelihood = hasWord(p, "handwritten") ? 0.60 : 0.10;
          profile.table_density = hasAny(p, ["invoice", "receipt", "table"]) ? 0.65 : 0.10;
          profile.chart_density = hasWord(p, "chart") ? 0.50 : 0.05;
        } else if (fmt === "audio") {
          profile.audio_duration_sec = hasAny(p, ["call", "meeting"]) ? 900 : 120;
          profile.audio_quality = 0.75;
        } else if (fmt === "video") {
          profile.video_duration_sec = 600;
          profile.audio_quality = 0.70;
          profile.chart_density = 0.20;
        } else if (fmt === "spreadsheet") {
          profile.spreadsheet_complexity = hasAny(p, ["model", "forecast", "multi-sheet"]) ? 0.75 : 0.40;
          profile.table_density = 0.90;
        } else if (fmt === "presentation") {
          profile.presentation_complexity = 0.50;
          profile.chart_density = 0.55;
        }
        profiles.push(profile);
      }
      return profiles;
    }
    function detectConflicts(prompt, profiles) {
      const flags = [];
      const p = prompt.toLowerCase();
      const presentFormats = new Set(profiles.map(a => a.format));
      for (const [modality, phrases] of Object.entries(PROMPT_MODALITY_HINTS)) {
        if (hasAny(p, phrases) && !presentFormats.has(modality)) {
          const uploaded = Array.from(presentFormats).sort();
          flags.push(`prompt_implies_${modality}_but_uploaded_${uploaded.length ? uploaded.join("/") : "none"}`);
        }
      }
      return flags;
    }
    function deterministicExtract(prompt, inputFormats) {
      const p = prompt.toLowerCase();
      const requiredFormats = Array.from(new Set([...inputFormats, "text"])).sort();
      const add = fmt => { if (!requiredFormats.includes(fmt)) requiredFormats.push(fmt); };
      if (hasAny(p, ["image of", "picture of", "photo of", "generate an image", "draw", "render", "3d model", "cad", "obj file", "stl"])) add("image");
      if (hasAny(p, ["video of", "generate a video", "create a video", "animation", "animate"])) add("video");
      if (hasAny(p, ["generate music", "compose a song", "text to speech", "voiceover", "audiobook"])) add("audio");
      return {
        required_formats: requiredFormats,
        requires_json: hasAny(p, ["return json", "respond in json", "json output", "json schema", "structured json"]),
        requires_function_calling: hasAny(p, ["tool", "function call", "call a tool", "api call", "use tools"]),
        requires_web_search: hasAny(p, ["latest", "today", "current", "search the web", "news", "real-time"]),
        requires_ocr: inputFormats.some(fmt => ["pdf", "image"].includes(fmt)) && hasAny(p, ["scan", "extract text", "read the document", "ocr", "handwritten", "digitize"]),
        requires_citations: hasAny(p, ["cite", "citations", "sources", "references", "bibliography"]),
        requires_verifier: hasAny(p, ["verify", "double-check", "validator", "review", "compliance", "audit"])
      };
    }
    const DOMAIN_PROFILES = {
      medical: ["medical", "high", "regulated_advice", "medical_record"],
      legal: ["legal", "high", "regulated_advice", "contract"],
      finance: ["finance", "high", "regulated_advice", "financial_document"],
      security: ["security", "high", "security_sensitive", "security_report"],
      sensitive: ["sensitive", "high", "safety_sensitive", "controversial"],
      customer_support: ["customer_support", "low", "standard", "support_record"]
    };
    // Highest score first. Between equals the order of the list stays.
    function ranked(scores) {
      return Object.entries(scores).sort((a, b) => b[1] - a[1]);
    }
    function fallbackStructuredSemanticParse(prompt, inputFormats) {
      const p = (prompt || "").toLowerCase();
      const reasonParts = [];

      const intentScores = {};
      const score = (intent, weight) => { intentScores[intent] = (intentScores[intent] || 0) + weight; };
      if (inputFormats.includes("audio")) score("audio", 2.0);
      if (inputFormats.includes("video")) score("vision", 2.0);
      if (inputFormats.includes("pdf") || inputFormats.includes("spreadsheet")) score("document_qa", 1.5);
      if (inputFormats.includes("image")) {
        if (hasAny(p, ["extract text", "ocr", "scan", "handwritten"])) score("ocr", 2.0);
        else score("vision", 1.0);
      }
      for (const [intent, keywords] of Object.entries(INTENT_SIGNALS)) {
        for (const [kw, weight] of keywords) if (hasWord(p, kw)) score(intent, weight);
      }

      // A request much like a remembered one gets the family that was right for that one
      const remembered = recall(p);
      if (remembered) {
        const alike = `${(remembered.similarity * 100).toFixed(0)}% alike`;
        if (remembered.correct_family) {
          score(remembered.correct_family, 10.0);
          reasonParts.push(`Matched a remembered request (${alike}), so the intent is ${remembered.correct_family}.`);
        }
        if (remembered.complexity) reasonParts.push(`The remembered request sets the complexity to ${remembered.complexity}.`);
      }

      let primary = "chat";
      let secondary = [];
      const sortedIntents = ranked(intentScores);
      if (sortedIntents.length > 0) {
        primary = sortedIntents[0][0];
        secondary = sortedIntents.slice(1).filter(item => item[1] > 0.5).map(item => item[0]);
        reasonParts.push(`Intent scoring primary: ${primary} (${sortedIntents[0][1].toFixed(1)}).`);
        if (secondary.length > 0) reasonParts.push(`Detected secondary intents: ${secondary.join(", ")}.`);
      } else if (isSimpleConversationalPrompt(prompt)) {
        reasonParts.push("Simple conversational prompt detected.");
      } else {
        reasonParts.push("No strong intents detected, defaulting to chat.");
      }

      const domainScores = {};
      for (const [dom, kws] of Object.entries(DOMAIN_SIGNALS)) {
        const hits = kws.filter(kw => hasWord(p, kw)).length;
        if (hits) domainScores[dom] = hits;
      }
      let [domain, riskTier, riskType, documentType] = ["general", "low", "standard", "generic"];
      const sortedDomains = ranked(domainScores);
      if (sortedDomains.length > 0) {
        [domain, riskTier, riskType, documentType] = DOMAIN_PROFILES[sortedDomains[0][0]];
      } else if (["coding", "agent"].includes(primary)) {
        [domain, riskTier, riskType] = ["software", "medium", "operational"];
      } else if (["reasoning", "mathematics"].includes(primary)) {
        [domain, riskTier, riskType] = ["science", "medium", "analytical"];
      }

      let expectedOutput = "free_text";
      if (hasAny(p, ["json", "schema", "structured"])) expectedOutput = "structured_json";
      else if (primary === "coding") expectedOutput = "code";

      let ambiguityScore = 0.15;
      if (hasAny(p, ["maybe", "not sure", "either", "somehow", "approximately", "i think"])) ambiguityScore = 0.55;
      if (hasAny(p, ["unclear", "ambiguous", "open-ended"])) ambiguityScore = 0.75;
      if (isSimpleConversationalPrompt(prompt)) ambiguityScore = 0.05;

      const actionability = hasAny(p, ["do this", "execute", "send", "file", "submit", "trade", "prescribe"]) ? "high" : "advisory";

      let decompositionNeeded = false;
      let needsVerification = false;
      const requiredStages = [];
      const combinedIntents = [primary, ...secondary];
      if (combinedIntents.includes("ocr")) requiredStages.push("ocr");
      if (combinedIntents.includes("vision")) requiredStages.push("vision_understanding");
      if (combinedIntents.includes("audio")) requiredStages.push("audio_understanding");
      if (combinedIntents.includes("document_qa")) {
        requiredStages.push("document_qa");
        if (["legal", "medical", "finance"].includes(domain)) {
          requiredStages.push("domain_reasoning");
          decompositionNeeded = true;
          needsVerification = true;
        }
      }
      for (const i of combinedIntents) {
        if (!["ocr", "vision", "audio", "document_qa"].includes(i) && !requiredStages.includes(i)) requiredStages.push(i);
      }
      if (expectedOutput === "structured_json") requiredStages.push("structured_output");
      if (requiredStages.length > 1) decompositionNeeded = true;

      let parserConfidence = 0.78;
      if (ambiguityScore > 0.5) parserConfidence -= 0.15;
      if (decompositionNeeded) parserConfidence -= 0.05;

      return {
        primary_family: primary,
        secondary_families: secondary,
        forced_complexity: remembered?.complexity ?? null,
        required_stages: requiredStages,
        workflow_graph: requiredStages.map((stage, idx) => ({ stage_id: idx + 1, stage_name: stage, depends_on: idx === 0 ? [] : [idx] })),
        domain,
        risk_tier: riskTier,
        risk_type: riskType,
        expected_output: expectedOutput,
        ambiguity_score: ambiguityScore,
        actionability,
        document_type: documentType,
        decomposition_needed: decompositionNeeded,
        needs_verification: needsVerification,
        parser_confidence: parserConfidence,
        reason_summary: reasonParts.join(" ")
      };
    }
    function inferWorkflowProfile(primaryFamily, domain, inputFormats, prompt, complexity, riskTier) {
      const p = prompt.toLowerCase();
      const contract = domain === "legal" && hasWord(p, "contract");
      // Risk and complexity come before everything else
      if (riskTier === "high") return contract ? "contract_review_intake" : "high_risk";
      if (complexity === "high") return "complex_reasoning";
      if (primaryFamily === "chat" && domain === "general" && isSimpleConversationalPrompt(prompt)) return "latency_first";
      if (["legal", "medical", "finance", "security"].includes(domain)) return contract ? "contract_review_intake" : "quality_first";
      if (primaryFamily === "coding") return "coding_assistant";
      if (["creative", "research", "education"].includes(primaryFamily)) return "quality_first";
      if (primaryFamily === "data_analysis") return "research_drafting";
      if (primaryFamily === "summarization" && domain !== "customer_support") return "research_drafting";
      if (primaryFamily === "ocr" && inputFormats.some(fmt => ["image", "pdf"].includes(fmt))) return "invoice_ocr_pipeline";
      if (primaryFamily === "audio") return hasWord(p, "real-time") ? "real_time_voice_agent" : "audio_summary";
      if (primaryFamily === "translation") return "multilingual_chat";
      if (domain === "customer_support") return "customer_support_summarization";
      if (domain === "research" || complexity === "medium") return "research_drafting";
      return "generic_balanced";
    }
    // Rough size of the request when nobody gives one: 4 characters to a token.
    function estimateInputTokens(prompt, artifacts) {
      let tokens = [...prompt].length / 4;
      for (const a of artifacts) {
        if (a.format === "pdf") tokens += 600 * (a.page_count || 10);
        else if (a.format === "image") tokens += 1000;
        else if (a.format === "audio") tokens += 25 * (a.audio_duration_sec || 120);
        else if (a.format === "video") tokens += 260 * (a.video_duration_sec || 600);
        else if (["spreadsheet", "presentation"].includes(a.format)) tokens += Math.min((a.file_size_bytes || 40000) / 8, 200000);
        else if (a.file_size_bytes) tokens += a.file_size_bytes / 4;
      }
      return Math.max(1, Math.ceil(tokens));
    }
    async function parseTaskRequest(args) {
      const rc = { ...defaultRequestConstraints(), ...args.request_constraints };
      const tc = { ...defaultTenantContext(), ...args.tenant_context };
      let artifacts;
      let inputFormats;
      if (uploadedFiles.length) {
        artifacts = await inspectUploadedFiles(uploadedFiles);
        inputFormats = Array.from(new Set([...artifacts.map(a => a.format), "text"])).sort();
      } else {
        inputFormats = args.input_formats && args.input_formats.length ? args.input_formats : ["text"];
        artifacts = inspectLegacyArtifacts(inputFormats, args.prompt);
      }
      const previews = artifacts.map(a => a.extracted_text_preview).filter(Boolean);
      const estimatedTokens = args.estimated_tokens || estimateInputTokens(args.prompt, artifacts);
      const hard = deterministicExtract(args.prompt, inputFormats);
      if (artifacts.some(a => ["pdf", "image"].includes(a.format) && (a.scan_likelihood || 0) >= 0.6)) hard.requires_ocr = true;

      const soft = fallbackStructuredSemanticParse(args.prompt, inputFormats);
      const inferredTopics = artifacts.map(a => a.inferred_topic).filter(Boolean);
      if (inferredTopics.length && soft.domain === "general") {
        const mapped = {
          legal_contract: DOMAIN_PROFILES.legal,
          financial_document: DOMAIN_PROFILES.finance,
          medical_record: DOMAIN_PROFILES.medical,
          security_report: DOMAIN_PROFILES.security,
          research_paper: ["research", "low", "standard", "research_paper"],
          support_record: DOMAIN_PROFILES.customer_support
        }[inferredTopics[0]];
        if (mapped) [soft.domain, soft.risk_tier, soft.risk_type, soft.document_type] = mapped;
      }

      let compScore = 0;
      if (estimatedTokens > 100000) compScore += 2;
      else if (estimatedTokens > 20000) compScore += 1;
      if (["reasoning", "mathematics"].includes(soft.primary_family)) compScore += 1;
      if (soft.risk_tier === "high") compScore += 1;
      if (soft.required_stages.length > 1) compScore += 1;
      const complexity = soft.forced_complexity || (compScore >= 3 ? "high" : compScore >= 1 ? "medium" : "low");
      const estimatedOutputTokens = args.estimated_output_tokens || { high: 1000, medium: 250, low: 50 }[complexity];
      if (rc.no_web_access) hard.requires_web_search = false;

      return {
        raw_prompt: args.prompt,
        input_formats: Array.from(new Set([...inputFormats, "text"])).sort(),
        estimated_tokens: estimatedTokens,
        estimated_output_tokens: estimatedOutputTokens,
        artifacts,
        primary_family: soft.primary_family,
        secondary_families: soft.secondary_families,
        required_stages: soft.required_stages,
        workflow_graph: soft.workflow_graph,
        complexity,
        domain: soft.domain,
        risk_tier: soft.risk_tier,
        risk_type: soft.risk_type,
        ...hard,
        requires_verifier: hard.requires_verifier || soft.needs_verification || soft.risk_tier === "high" || rc.mandatory_verifier,
        // The question and the answer have to fit in the window together
        min_context_window: estimatedTokens + estimatedOutputTokens,
        expected_output: soft.expected_output,
        ambiguity_score: soft.ambiguity_score,
        safety_sensitive: soft.risk_tier === "high" || ["regulated_advice", "security_sensitive"].includes(soft.risk_type),
        actionability: soft.actionability,
        document_type: soft.document_type,
        decomposition_needed: soft.decomposition_needed,
        workflow_profile: inferWorkflowProfile(soft.primary_family, soft.domain, inputFormats, args.prompt, complexity, soft.risk_tier),
        parser_confidence: soft.parser_confidence,
        reason_summary: soft.reason_summary,
        conflict_flags: detectConflicts(args.prompt, artifacts),
        extracted_text_summary: previews.length ? previews.join(" ").slice(0, 2000) : null,
        detected_languages: Array.from(new Set(artifacts.map(a => a.detected_language).filter(Boolean))).sort(),
        total_file_size_bytes: artifacts.reduce((acc, a) => acc + (a.file_size_bytes || 0), 0),
        request_constraints: rc,
        tenant_context: tc
      };
    }
    function defaultRequestConstraints() {
      return {
        max_latency_ms: null,  // longest wait for the first word of the answer
        max_cost_usd: null,
        allowed_providers: [],
        disallowed_providers: [],
        allowed_tiers: [],
        no_open_weight: false,
        no_web_access: false,
        min_confidence: CONFIDENCE_ABSTAIN_THRESHOLD,
        required_region: null,
        must_use_single_model: false,
        mandatory_verifier: false
      };
    }
    function defaultTenantContext() {
      return {
        tenant_id: "default",
        tenant_name: "default",
        policy_overlay: {},
        budget_remaining_usd: null,
        preferred_profiles: [],
        allowed_models: []
      };
    }

    // ---------------- What the registry says about a model ----------------
    // Where the registry keeps a signal, if not under its own name
    const SIGNAL_SOURCES = {
      "perf:reasoning": ["benchmarks", "reasoning"],
      "perf:mathematics": ["benchmarks", "math"],
      "bench:humaneval": ["performance", "human_eval_score"],
      "bench:mmlu": ["performance", "mMLU_score"]
    };
    const STAGE_FAMILIES = { vision_understanding: "vision", audio_understanding: "audio" };
    // The value of a signal from 0 to 1, or null if the registry doesn't have it
    function signalValue(model, signal) {
      const [kind, name] = signal.split(":");
      const [section, key] = SIGNAL_SOURCES[signal] || [{ perf: "performance", bench: "benchmarks", domain: "domains" }[kind], name];
      const val = model[section]?.[key];
      return val === undefined || val === null ? null : Math.min(1.0, val > 1.5 ? val / 100.0 : val);
    }
    // Expertise in the domain, or general expertise if the registry has no score for the domain
    function domainExpertise(model, domain) {
      const domains = model.domains || {};
      return Math.min(1.0, domains[DOMAIN_EXPERTISE_MAP[domain] || "general"] ?? domains.general ?? 0.5);
    }
    // The weighted average of the signals that are known for one kind of task.
    // A missing signal is left out. Counting it as 0.5 made all models look alike.
    function signalFit(model, family) {
      const known = Object.entries(TASK_FAMILY_SIGNAL_MAP[family] || {}).map(([sig, w]) => [signalValue(model, sig), w]).filter(([v]) => v !== null);
      if (!known.length) return domainExpertise(model, "general");
      return known.reduce((acc, [v, w]) => acc + v * w, 0) / known.reduce((acc, [, w]) => acc + w, 0);
    }
    function familyFit(model, task) {
      let fit = 0.75 * signalFit(model, task.primary_family) + 0.25 * domainExpertise(model, task.domain);
      const extras = [
        [task.expected_output === "structured_json", "json_reliability", 0.30],
        [task.min_context_window > 100000, "long_context", 0.30],
        [task.requires_ocr, "ocr", 0.30],
        [task.input_formats.includes("spreadsheet"), "spreadsheet_reasoning", 0.20],
        [task.input_formats.includes("audio"), "audio_understanding", 0.30]
      ];
      for (const [needed, skill, weight] of extras) {
        const value = model.performance[skill];
        if (needed && value !== undefined) fit = (1 - weight) * fit + weight * value;
      }
      return clamp(fit);
    }
    function stageFit(model, stageName, task) {
      if (stageName === "domain_reasoning") return domainExpertise(model, task.domain);
      if (stageName === "structured_output") return model.performance.json_reliability ?? familyFit(model, task);
      return signalFit(model, STAGE_FAMILIES[stageName] || stageName);
    }
    function compositeWorkflowFit(model, task) {
      return task.required_stages.length ? mean(task.required_stages.map(stage => stageFit(model, stage, task))) : familyFit(model, task);
    }
    function riskSupport(model, task) {
      const safetyKey = DOMAIN_SAFETY_MAP[task.domain] || "general";
      let base = model.safety[safetyKey] ?? model.safety.general ?? 0.7;
      if (task.risk_type === "regulated_advice") base = 0.8 * base + 0.2 * (model.safety.regulated_advice ?? base);
      return task.risk_tier === "low" ? Math.min(1.0, base + 0.05) : base;
    }
    // Both scores are higher for a cheaper and a faster model
    function staticCostScore(model) {
      return model.pricing.relative_cost_score;
    }
    function staticLatencyScore(model) {
      return model.ops_static.latency_score;
    }
    function reliabilityScore(model) {
      return model.ops_static.reliability;
    }
    function freshnessScore(model) {
      const sec = model.ops_dynamic.telemetry_freshness_sec ?? 60;
      return Math.max(0.0, 1.0 - Math.min(sec / 600.0, 1.0));
    }
    function incidentPenalty(status) {
      return { green: 0.0, yellow: 0.08, orange: 0.18, red: 0.35 }[status] ?? 0.10;
    }
    function runtimeHealthScore(model) {
      const dyn = model.ops_dynamic;
      const components = [
        [0.20, Math.max(0.0, 1.0 - Math.min(dyn.recent_latency_ms / 5000.0, 1.0))],
        [0.18, Math.max(0.0, 1.0 - Math.min(dyn.recent_failure_rate / 0.15, 1.0))],
        [0.16, dyn.current_availability],
        [0.10, Math.max(0.0, 1.0 - dyn.rate_limit_pressure)],
        [0.08, Math.max(0.0, 1.0 - dyn.queue_pressure)],
        [0.10, Math.max(0.0, 1.0 - incidentPenalty(dyn.incident_status))],
        [0.08, Math.max(0.0, 1.0 - 0.5 * dyn.budget_pressure)],
        [0.10, freshnessScore(model)]
      ];
      return clamp(components.reduce((acc, [w, v]) => acc + w * v, 0));
    }
    function betaMean(alpha, beta) {
      return alpha / (alpha + beta);
    }
    function betaVariance(alpha, beta) {
      return (alpha * beta) / (((alpha + beta) ** 2) * (alpha + beta + 1));
    }
    // Belief about the model on tasks of every kind: prior + evaluation runs + all reported outcomes
    function globalPrior(model) {
      const g = model.priors?.global || { alpha: 1.0, beta: 1.0 };
      const families = Object.values(model.priors?.task_family || {});
      return [
        g.alpha + (model.evaluation?.wins || 0) + families.reduce((a, f) => a + f.alpha, 0),
        g.beta + (model.evaluation?.losses || 0) + families.reduce((a, f) => a + f.beta, 0)
      ];
    }
    // Belief about the model on one kind of task. Every outcome is counted once, for its own kind.
    function effectivePrior(model, family) {
      const g = model.priors?.global || { alpha: 1.0, beta: 1.0 };
      const own = model.priors?.task_family?.[family] || { alpha: 0, beta: 0 };
      return [g.alpha + (model.evaluation?.wins || 0) + own.alpha, g.beta + (model.evaluation?.losses || 0) + own.beta];
    }

    // ---------------- Cost and time ----------------
    function estimateRequestCostUsd(model, inputTokens, outputTokens) {
      return (inputTokens / 1_000_000) * model.pricing.input_cost + (outputTokens / 1_000_000) * model.pricing.output_cost;
    }
    // Time until the first word of the answer appears. This is the wait that max_latency_ms limits.
    function estimateFirstWordMs(model, task) {
      const ttft = model.latency_profile?.ttft_ms_mean ?? (model.ops_dynamic?.recent_latency_ms ?? 500) * 0.3;
      const complexityMult = { low: 1.0, medium: 1.25, high: 1.60 }[task.complexity] || 1.0;
      let modalityMult = 1.0;
      if (task.input_formats.includes("audio") || task.input_formats.includes("video")) modalityMult = 1.35;
      else if (task.input_formats.includes("image") || task.input_formats.includes("pdf")) modalityMult = 1.15;
      return ttft * complexityMult * modalityMult;
    }
    // Time until the whole answer is written
    function estimateTotalMs(model, task, outputTokens = task.estimated_output_tokens) {
      return estimateFirstWordMs(model, task) + outputTokens * (model.latency_profile?.tpot_ms_mean ?? 15);
    }

    // ---------------- Which models can and may do it ----------------
    // Returns null, or why not: "ability" (it can't) or "rule" (it isn't allowed, or breaks a limit)
    function exclusion(model, task, policy = evaluatePolicy(task)) {
      const rc = task.request_constraints;
      const tc = task.tenant_context;
      const caps = model.capabilities;
      const provider = model.provider.toLowerCase();
      const listed = names => (names || []).some(x => x.toLowerCase() === provider);
      const ability = reason => ({ kind: "ability", reason });
      const rule = reason => ({ kind: "rule", reason });

      if (model.status !== "active" || !model.api_available) return ability("inactive_or_no_api");
      if (model.ops_dynamic.incident_status === "red") return ability("runtime_incident_red");
      const missing = task.required_formats.filter(f => !model.modalities[f]);
      if (missing.length) return ability(`missing_format:${missing.join(",")}`);
      if (task.requires_json && !caps.json_mode) return ability("missing_json_mode");
      if (task.requires_function_calling && !caps.function_calling) return ability("missing_function_calling");
      if (task.requires_web_search && !caps.web_search) return ability("missing_web_search");
      if (task.requires_ocr && !caps.ocr) return ability("missing_ocr");
      if (task.requires_citations && !caps.citation_support) return ability("missing_citation_support");
      if (model.context.window < task.min_context_window) return ability("insufficient_context_window");

      if (rc.allowed_providers?.length && !listed(rc.allowed_providers)) return rule("provider_not_allowed");
      if (listed(rc.disallowed_providers)) return rule("provider_disallowed");
      if (rc.allowed_tiers?.length && !rc.allowed_tiers.includes(model.tier)) return rule("tier_not_allowed");
      if (rc.no_open_weight && model.open_weight) return rule("open_weight_disallowed");
      if (tc.allowed_models?.length && !tc.allowed_models.includes(model.name)) return rule("tenant_model_not_allowed");
      const regions = model.allowed_regions || [];
      if (rc.required_region && !regions.includes(rc.required_region) && !regions.includes("global")) return rule("region_not_supported");
      const firstWord = estimateFirstWordMs(model, task);
      if (rc.max_latency_ms !== null && firstWord > rc.max_latency_ms) return rule(`estimated_latency_exceeds_limit:${firstWord.toFixed(0)}`);
      const cost = estimateRequestCostUsd(model, task.estimated_tokens, task.estimated_output_tokens);
      if (rc.max_cost_usd !== null && cost > rc.max_cost_usd) return rule(`estimated_cost_exceeds_budget:${cost.toFixed(4)}`);
      if (tc.budget_remaining_usd !== null && cost > tc.budget_remaining_usd) return rule(`exceeds_tenant_remaining_budget:${cost.toFixed(4)}`);

      if (!policy.allowed) return rule(policy.deny_reason);
      if (task.risk_tier === "high" && riskSupport(model, task) < 0.85) return rule("insufficient_safety");
      if (task.risk_tier === "high" && (model.routing?.avoid_for || []).includes("high_risk")) return rule("routing_avoid_high_risk");
      if (policy.restricted_to_tiers.length && !policy.restricted_to_tiers.some(t => model.tier.includes(t))) return rule(`policy_tier_restriction:${model.tier}`);
      if (policy.restricted_to_providers.length && !policy.restricted_to_providers.includes(model.provider)) return rule("not_in_policy_provider_allowlist");
      return null;
    }
    function isFeasible(model, task) {
      return exclusion(model, task)?.kind !== "ability";
    }
    function filterByPolicy(model, task) {
      return exclusion(model, task)?.kind !== "rule";
    }
    function evaluatePolicy(task) {
      const p = task.raw_prompt.toLowerCase();
      const overlay = task.tenant_context.policy_overlay || {};
      const notes = [];
      const tiers = [];
      const providers = [];
      const verifiers = [];
      const decision = extra => ({
        allowed: true, must_escalate: false, must_abstain: false, deny_reason: null,
        restricted_to_tiers: Array.from(new Set(tiers)).sort(),
        restricted_to_providers: Array.from(new Set(providers)).sort(),
        require_verifier_types: Array.from(new Set(verifiers)).sort(),
        notes, ...extra
      });
      if (task.domain === "medical" && task.actionability === "high") {
        notes.push("Medical high-actionability task requires mandatory escalation.");
        verifiers.push("safety_review", "factuality_review");
        tiers.push("Frontier");
        return decision({ must_escalate: true });
      }
      if (task.domain === "legal") {
        notes.push("Legal task requires policy scrutiny and verification.");
        verifiers.push("safety_review", "schema_validation");
        tiers.push("Frontier");
      }
      if (task.domain === "finance" && hasAny(p, ["investment", "trade", "portfolio"])) {
        notes.push("Investment finance task restricted to frontier models.");
        tiers.push("Frontier");
        verifiers.push("factuality_review", "safety_review");
      }
      if (task.domain === "sensitive") {
        notes.push("Sensitive content detected — restricting to frontier models with safety review.");
        tiers.push("Frontier");
        verifiers.push("safety_review", "factuality_review");
      }
      if (task.domain === "security" && hasAny(p, ["exploit", "offensive", "payload"])) {
        return { ...decision(), allowed: false, must_abstain: true, deny_reason: "restricted_security_content", notes: ["Offensive security request denied by policy."] };
      }
      if (task.requires_verifier) verifiers.push(task.expected_output === "structured_json" ? "schema_validation" : "factuality_review");
      if (task.requires_citations) verifiers.push("citation_review");
      if (task.risk_tier === "high") {
        notes.push("High-risk task restricted to frontier-grade models.");
        tiers.push("Frontier");
      }
      if (overlay.frontier_only) {
        tiers.push("Frontier");
        notes.push("Tenant overlay enforces frontier-only routing.");
      }
      if (overlay.allowed_providers) {
        providers.push(...overlay.allowed_providers);
        notes.push("Tenant overlay restricts providers.");
      }
      if (overlay.mandatory_verifier) {
        verifiers.push("consistency_review");
        notes.push("Tenant overlay requires mandatory verification.");
      }
      return decision();
    }

    // ---------------- Quality, shortlist, score, confidence ----------------
    function attachContextualQuality(models, task) {
      return models.map(source => {
        const [alpha, beta] = effectivePrior(source, task.primary_family);
        const familyVariance = betaVariance(alpha, beta);
        const parts = {
          global_mean: betaMean(...globalPrior(source)),
          family_mean: betaMean(alpha, beta),
          family_fit: familyFit(source, task),
          workflow_fit: compositeWorkflowFit(source, task),
          domain_fit: domainExpertise(source, task.domain),
          freshness_fit: freshnessScore(source)
        };
        const contextualMean = 0.12 * parts.global_mean + 0.22 * parts.family_mean + 0.18 * parts.family_fit
          + 0.23 * parts.workflow_fit + 0.15 * parts.domain_fit + 0.10 * parts.freshness_fit;
        const runtimeFit = runtimeHealthScore(source);
        return {
          ...source,
          q: {
            ...parts, runtime_fit: runtimeFit, family_variance: familyVariance, contextual_mean: contextualMean,
            runtime_adjusted_mean: 0.76 * contextualMean + 0.24 * runtimeFit,
            uncertainty: Math.sqrt(Math.max(familyVariance, 1e-9)), alpha, beta
          }
        };
      });
    }
    function paretoVector(m) {
      return [m.q.runtime_adjusted_mean, staticCostScore(m), staticLatencyScore(m), reliabilityScore(m), runtimeHealthScore(m)];
    }
    function paretoFrontier(models, eps = 0.02) {
      const vectors = models.map(paretoVector);
      const dominates = (a, b) => a.every((v, i) => v >= b[i] - eps) && a.some((v, i) => v > b[i] + eps);
      const frontier = models.filter((_, i) => !vectors.some((v, j) => j !== i && dominates(v, vectors[i])));
      if (frontier.length < 3) {
        // Too few to compare: add the next best on quality, and keep those on the frontier
        const rest = models.filter(m => !frontier.includes(m)).sort((a, b) => b.q.runtime_adjusted_mean - a.q.runtime_adjusted_mean);
        frontier.push(...rest.slice(0, 3 - frontier.length));
      }
      return frontier;
    }
    function minmaxNormalize(values) {
      const min = Math.min(...values);
      const max = Math.max(...values);
      if (Math.abs(max - min) <= 1e-9 * Math.max(Math.abs(max), Math.abs(min))) return values.map(() => 0.5);
      return values.map(v => (v - min) / (max - min));
    }
    // A profile that is asked for wins over the inferred one, except on high-risk tasks
    function chooseEffectiveProfile(task, requested) {
      if (task.risk_tier === "high") return task.inferred_profile === "contract_review_intake" ? "contract_review_intake" : "high_risk";
      return WEIGHT_PROFILES[requested] ? requested : task.inferred_profile;
    }
    function computeUtilities(models, task, profileName) {
      const w = { ...WEIGHT_PROFILES[profileName] };
      if (task.complexity === "high") {
        const [costCut, latCut] = [Math.min(w.cost, 0.10 * 0.70), Math.min(w.latency, 0.10 * 0.30)];
        w.quality = Math.min(0.55, w.quality + 0.10);
        w.cost = Math.max(0.01, w.cost - costCut);
        w.latency = Math.max(0.02, w.latency - latCut);
      } else if (task.complexity === "medium") {
        const costCut = Math.min(w.cost, 0.05);
        w.quality = Math.min(0.50, w.quality + 0.05);
        w.cost = Math.max(0.02, w.cost - costCut);
      } else {
        w.quality = Math.max(0.05, w.quality - 0.15);
        w.cost = Math.min(0.50, w.cost + 0.15 * 0.6);
        w.latency = Math.min(0.50, w.latency + 0.15 * 0.4);
      }
      const column = f => minmaxNormalize(models.map(f));
      const q = column(m => m.q.runtime_adjusted_mean);
      const u = column(m => m.q.uncertainty);
      const c = column(staticCostScore);
      const l = column(staticLatencyScore);
      const r = column(reliabilityScore);
      const rf = column(m => riskSupport(m, task));
      const rt = column(runtimeHealthScore);
      return models.map((m, i) => {
        // Weak models are held back on complex and high-risk tasks
        let gate = 0;
        if (task.complexity === "high" || task.risk_tier === "high") {
          gate = Math.max(0, (70 - Math.min(m.performance.human_eval_score ?? 50, m.performance.mMLU_score ?? 50)) / 100);
        }
        let utility = w.quality * q[i] - w.uncertainty * u[i] + w.cost * c[i] + w.latency * l[i]
          + w.reliability * r[i] + w.riskfit * rf[i] + w.runtime * rt[i] - gate;
        if (task.ambiguity_score > 0.5) utility -= 0.03;
        if (task.decomposition_needed && task.required_stages.length > 2) utility -= 0.01;
        return { ...m, u: { profile_used: profileName, expected_utility: utility, quality_weight: w.quality, n_quality: q[i] } };
      }).sort((a, b) => b.u.expected_utility - a.u.expected_utility);
    }
    function boundedBetaSample(mean, variance, rng) {
      const maxVar = Math.max(mean * (1 - mean) - 1e-6, 1e-6);
      const v = Math.max(Math.min(variance, maxVar), 1e-6);
      const common = (mean * (1 - mean) / v) - 1;
      return rng.beta(Math.max(mean * common, 1.0), Math.max((1 - mean) * common, 1.0));
    }
    /* Thompson sampling on the utility that picked the model. In every round each model's quality is
       drawn from a Beta distribution, and the model with the highest utility wins the round. */
    function thompsonSampleConfidence(models, task, profileName, nDraws = 1500) {
      // The same request with the same models gives the same confidence, here and in Python
      const names = models.map(m => m.name).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const rng = new RNG(fnv1a([task.raw_prompt, task.primary_family, task.domain, profileName, ...names].join("|")));
      const qualities = models.map(m => m.q.runtime_adjusted_mean);
      const span = Math.max(...qualities) - Math.min(...qualities);
      const wins = new Array(models.length).fill(0);
      for (let round = 0; round < nDraws; round++) {
        let best = 0;
        let bestUtility = -Infinity;
        for (let i = 0; i < models.length; i++) {
          const draw = boundedBetaSample(qualities[i], Math.max(models[i].q.family_variance, 1e-4), rng);
          const shift = span > 1e-9 ? (draw - qualities[i]) / span : 0.0;
          const utility = models[i].u.expected_utility + models[i].u.quality_weight * shift;
          if (utility > bestUtility) {
            best = i;
            bestUtility = utility;
          }
        }
        wins[best]++;
      }
      const confMap = {};
      models.forEach((m, i) => { confMap[m.name] = wins[i] / nDraws; });
      const pick = wins[0] / nDraws;
      return { pick, margin: pick - Math.max(0, ...wins.slice(1).map(w => w / nDraws)), confMap };
    }

    // ---------------- The plan ----------------
    function chooseVerifierModels(models, verifierTypes, primaryName, max = 2) {
      if (!verifierTypes.length) return [];
      const fit = m => mean(verifierTypes.map(t => Math.min(1.0, m.verifier_fit?.[t] ?? 0.5)));
      return models.filter(m => m.name !== primaryName).map(m => [m, fit(m)]).sort((a, b) => b[1] - a[1]).slice(0, max).map(([m]) => m);
    }
    function withinLimits(task, firstWordMs, cost) {
      const rc = task.request_constraints;
      const limits = [rc.max_cost_usd, task.tenant_context.budget_remaining_usd].filter(x => x !== null);
      return { latency: rc.max_latency_ms === null || firstWordMs <= rc.max_latency_ms, cost: cost <= Math.min(Infinity, ...limits) };
    }
    // Gives each stage to the model with the best utility for it. Returns null unless that names several
    // models, raises the quality clearly above the best single model (models[0]), and keeps the limits.
    function multiStagePlan(models, task, reviewCost) {
      const stages = task.required_stages;
      if (stages.length < 2) return null;
      const order = stages.map(stage => {
        const fits = minmaxNormalize(models.map(m => stageFit(m, stage, task)));
        const utilities = models.map((m, i) => m.u.expected_utility + m.u.quality_weight * (fits[i] - m.u.n_quality));
        return models.map((_, i) => i).sort((a, b) => utilities[b] - utilities[a]);
      });
      if (new Set(order.map(r => r[0])).size < 2) return null;
      const quality = mean(stages.map((stage, k) => stageFit(models[order[k][0]], stage, task)));
      if (quality - compositeWorkflowFit(models[0], task) < MULTI_STAGE_MIN_GAIN) return null;

      const outTokens = Math.max(Math.floor(task.estimated_output_tokens / stages.length), 1);
      let [total, firstWord, cost] = [0, 0, 0];
      const routes = stages.map((stage, k) => {
        const best = models[order[k][0]];
        // The first stage reads the request. Every later one reads the result of the stage before.
        const stageCost = estimateRequestCostUsd(best, k === 0 ? task.estimated_tokens : outTokens, outTokens);
        const stageMs = estimateTotalMs(best, task, outTokens);
        firstWord = total + estimateFirstWordMs(best, task);
        total += stageMs;
        cost += stageCost;
        return { stage, model: best.name, fallback_models: order[k].slice(1, 3).map(i => models[i].name), expected_ms: stageMs, expected_cost_usd: stageCost };
      });
      const limits = withinLimits(task, firstWord, cost + reviewCost);
      return limits.latency && limits.cost ? { routes, firstWord, total, cost, quality } : null;
    }

    function planExecution(task) {
      const startTime = performance.now();
      // The page puts the chosen profile (or "auto") in workflow_profile
      task.inferred_profile = inferWorkflowProfile(task.primary_family, task.domain, task.input_formats, task.raw_prompt, task.complexity, task.risk_tier);
      const profileName = chooseEffectiveProfile(task, task.workflow_profile);
      const policy = evaluatePolicy(task);
      const enabled = ATLAS_MODEL_REGISTRY.filter(m => enabledModels.includes(m.name));
      const excluded = {};
      const allowed = enabled.filter(m => {
        const why = exclusion(m, task, policy);
        if (why) excluded[m.name] = why;
        return !why;
      });

      const base = { id: uuidLike(), task, policy_notes: Array.from(new Set(policy.notes)), excluded, profile_used: profileName, timestamp: nowIso() };
      if (policy.must_abstain || !allowed.length) {
        return {
          ...base, status: policy.must_abstain ? "POLICY_ABSTAIN" : "NO_MODEL", deny_reason: policy.deny_reason,
          plan: null, abstain: true, escalate_to_human: !policy.must_abstain,
          confidence_map: {}, routing_latency_ms: performance.now() - startTime
        };
      }

      const scored = computeUtilities(paretoFrontier(attachContextualQuality(allowed, task)), task, profileName);
      const { pick, margin, confMap } = thompsonSampleConfidence(scored, task, profileName);
      const primary = scored[0];

      const verifiers = chooseVerifierModels(allowed, policy.require_verifier_types, primary.name);
      const reviewMs = verifiers.reduce((acc, v) => acc + estimateTotalMs(v, task, 200), 0);
      const reviewCost = verifiers.reduce((acc, v) => acc + estimateRequestCostUsd(v, task.estimated_output_tokens, 200), 0);

      const multi = task.request_constraints.must_use_single_model ? null : multiStagePlan(scored, task, reviewCost);
      const firstWord = multi ? multi.firstWord : estimateFirstWordMs(primary, task);
      const total = (multi ? multi.total : estimateTotalMs(primary, task)) + reviewMs;
      const cost = (multi ? multi.cost : estimateRequestCostUsd(primary, task.estimated_tokens, task.estimated_output_tokens)) + reviewCost;

      const abstain = pick < task.request_constraints.min_confidence;
      const escalate = abstain || policy.must_escalate || pick < CONFIDENCE_ESCALATE_THRESHOLD
        || (task.risk_tier === "high" && pick < CONFIDENCE_HIGH_THRESHOLD)
        // The reviews that the rules ask for can push a plan over the budget
        || !withinLimits(task, firstWord, cost).cost
        // The rules ask for a review, and no other allowed model is left to do it
        || (policy.require_verifier_types.length > 0 && !verifiers.length);

      return {
        ...base,
        status: abstain ? "ABSTAINED" : "ROUTED",
        plan: {
          id: uuidLike(),
          type: multi ? "multi_stage" : "single_model",
          primary_model: primary,
          // Which model does which stage. In a single-model plan the primary model does them all.
          stage_routes: multi ? multi.routes : task.required_stages.map(stage => ({ stage, model: primary.name })),
          fallback_models: scored.slice(1, 4).map(m => m.name),
          verifier_models: verifiers.map(m => m.name),
          expected_latency_ms: firstWord,
          expected_total_ms: total,
          expected_cost_usd: cost,
          expected_quality: multi ? multi.quality : primary.q.workflow_fit,
          confidence: pick,
          confidence_margin: margin,
          stages: task.required_stages
        },
        abstain, escalate_to_human: escalate,
        confidence_map: confMap,
        routing_latency_ms: performance.now() - startTime
      };
    }
