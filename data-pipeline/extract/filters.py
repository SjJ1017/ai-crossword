"""Decide whether a candidate string is a usable puzzle answer.

Goal: keep things that look like *proper names* (ReAct, SWE-bench, ViT, DPO),
drop ordinary phrases ("Towards Robust Learning", "Understanding", "A Survey").
"""
from __future__ import annotations

import re

MIN_LEN = 2
MAX_LEN = 18

# Common English / title words that colon-prefixes often start with. If the whole
# candidate is one of these (or a phrase built only from them), reject it.
BLACKLIST = {
    "a", "an", "the", "on", "in", "of", "for", "to", "and", "or",
    "towards", "toward", "rethinking", "understanding", "improving", "learning",
    "exploring", "revisiting", "beyond", "scaling", "efficient", "robust",
    "survey", "study", "analysis", "note", "notes", "introduction", "overview",
    "how", "why", "what", "when", "can", "do", "does", "is", "are",
}

# Short common words + field-generic acronyms we never want as answers.
STOP_ACRONYMS = {
    "AND", "THE", "FOR", "WITH", "FROM", "THAT", "THIS",
    # generic ML/NLP field terms, not coined method names:
    "NLP", "NLG", "NLU", "NLI", "NER", "POS", "MT", "IR", "QA", "AI", "ML", "DL",
    "RL", "LLM", "LLMS", "KG", "ETL", "LID", "SOTA", "GPU", "CPU", "API", "SFT",
    "MLP", "CNN", "RNN", "LSTM", "PLM", "PLMS", "EM", "MLE", "KL", "AUC", "ROC",
    # generic acronyms that are field jargon, not a paper's coined method:
    "COT", "VLM", "VLMS", "MLLM", "MLLMS", "DST", "ICL", "RAG", "RLHF", "PEFT",
    "TOD", "ASR", "TTS", "OCR", "NMT", "WSD", "SRL", "AMR", "IE", "EE", "RE",
    "MRC", "RC", "KGE", "KGC", "GNN", "GCN", "GNNS", "SSL", "CL", "MOE",
    "BLEU", "ROUGE", "F1", "CVE",
}

_SPECIAL = re.compile(r"[-/.+_]")
_HAS_UPPER = re.compile(r"[A-Z]")
_HAS_DIGIT = re.compile(r"[0-9]")
_HAS_LOWER = re.compile(r"[a-z]")
_CAMEL = re.compile(r"[a-z][A-Z]")


def classify(name: str) -> dict:
    return {
        "has_space": bool(re.search(r"\s", name)),
        "has_special": bool(_SPECIAL.search(name)),
    }


def _looks_like_name(name: str) -> bool:
    """At least one signal that this is a coined name, not an ordinary word."""
    if _HAS_UPPER.search(name) and (_HAS_DIGIT.search(name) or _SPECIAL.search(name)):
        return True
    if _CAMEL.search(name):  # camelCase / MixedCase like ReAct, BitFit
        return True
    if _HAS_DIGIT.search(name):  # T5, GPT4, BERT-base
        return True
    if _SPECIAL.search(name):  # SWE-bench, U-Net
        return True
    if name.isupper() and 3 <= len(name) <= 8:  # acronym: DPO, VIT (2-char ones are too generic)
        return True
    # Mixed-case single word that isn't a dictionary-common word (heuristic):
    if _HAS_UPPER.search(name) and _HAS_LOWER.search(name) and name.lower() not in BLACKLIST:
        return True
    return False


def is_valid_answer(name: str) -> bool:
    if name is None:
        return False
    n = name.strip()
    if not (MIN_LEN <= len(n) <= MAX_LEN):
        return False
    if " " in n:  # multi-word phrases are excluded from the grid (kept as metadata upstream)
        return False
    low = n.lower()
    if low in BLACKLIST:
        return False
    if n.upper() in STOP_ACRONYMS:
        return False
    # reject malformed edges like "META-", "-Math-Code", "U-Net."
    if n[0] in "-/._+" or n[-1] in "-/._+":
        return False
    # must contain at least one letter
    if not re.search(r"[A-Za-z]", n):
        return False
    return _looks_like_name(n)


def to_answer(name: str) -> str:
    """Grid form: uppercase, spaces removed (special chars kept)."""
    return re.sub(r"\s+", "", name).upper()
