"""Golden-sample regression for method-name extraction. Run: python -m pytest (or this file)."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from extract.candidates import colon_prefix, schwartz_hearst, extract_candidates
from extract.filters import is_valid_answer, to_answer, classify
from extract.clue import make_clue


def test_colon_prefix():
    assert colon_prefix("ReAct: Synergizing Reasoning and Acting in Language Models") == "ReAct"
    assert colon_prefix("SWE-bench: Can Language Models Resolve Real-World GitHub Issues?") == "SWE-bench"
    assert colon_prefix("A study of scaling laws") is None  # no colon


def test_schwartz_hearst():
    assert "ViT" in schwartz_hearst("An Image is Worth 16x16 Words: the Vision Transformer (ViT) ...")
    assert "DPO" in schwartz_hearst("we introduce Direct Preference Optimization (DPO), a method ...")


def test_valid_names():
    good = ["ReAct", "SWE-bench", "ViT", "DPO", "LoRA", "T5", "U-Net", "BitFit", "GPT-4"]
    for g in good:
        assert is_valid_answer(g), f"should accept {g}"


def test_rejected_names():
    bad = ["Towards", "Understanding", "A Survey of Everything", "learning", "the", "On"]
    for b in bad:
        assert not is_valid_answer(b), f"should reject {b}"


def test_reject_generic_short_acronyms():
    # 2-letter generic acronyms are noise, not method names
    for b in ["IT", "ST", "RE", "MT", "QA"]:
        assert not is_valid_answer(b), f"should reject generic acronym {b}"


def test_reject_malformed_edges():
    for b in ["META-", "-Math-Code", "Net.", "/slash"]:
        assert not is_valid_answer(b), f"should reject malformed {b}"


def test_colon_clue_uses_subtitle_when_name_absent_from_abstract():
    # name appears only in the title; clue should come from the subtitle, not a
    # sentence about a different method
    abstract = "We address these limitations by proposing REXEL, a highly efficient system."
    clue = make_clue(abstract, "DOCIE", "DOCIE", subtitle="Document-level Information Extraction")
    assert clue and "REXEL" not in clue
    assert "Information Extraction" in clue


def test_to_answer_keeps_special_drops_space():
    assert to_answer("SWE-bench") == "SWE-BENCH"
    assert to_answer("Chain of Thought") == "CHAINOFTHOUGHT"
    assert classify("SWE-bench")["has_special"] is True
    assert classify("Chain of Thought")["has_space"] is True


def test_clue_masks_answer():
    abs = "We propose ReAct, a paradigm that interleaves reasoning traces and actions. ReAct outperforms baselines."
    clue = make_clue(abs, "ReAct", "ReAct")
    assert clue and "ReAct".lower() not in clue.lower()
    assert "____" in clue


def test_end_to_end_react():
    title = "ReAct: Synergizing Reasoning and Acting in Language Models"
    abstract = "We explore ReAct, an approach that interleaves reasoning and acting for language models."
    cands = extract_candidates(title, abstract)
    names = [c.name for c in cands]
    assert "ReAct" in names
    valid = [c for c in cands if is_valid_answer(c.name)]
    assert any(c.name == "ReAct" for c in valid)


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    passed = 0
    for fn in fns:
        fn()
        print(f"ok  {fn.__name__}")
        passed += 1
    print(f"\n{passed}/{len(fns)} golden tests passed")
