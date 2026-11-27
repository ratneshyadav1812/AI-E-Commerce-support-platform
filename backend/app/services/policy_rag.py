import re
from pathlib import Path
from typing import Dict, List

POLICY_PATH = Path(__file__).resolve().parents[2] / "data" / "return_policy.md"

RETURN_WINDOW_BY_CATEGORY: Dict[str, int] = {
    "electronics": 7,
    "apparel": 14,
    "home_kitchen": 10,
    "books": 15,
    "beauty": 5,
    "general": 7,
}


def get_return_window_days(category: str) -> int:
    return RETURN_WINDOW_BY_CATEGORY.get(category.lower().strip(), RETURN_WINDOW_BY_CATEGORY["general"])


def _load_policy_sections() -> List[Dict[str, str]]:
    if not POLICY_PATH.exists():
        return []
    text = POLICY_PATH.read_text(encoding="utf-8")
    sections: List[Dict[str, str]] = []
    current_title = "Overview"
    current_lines: List[str] = []
    for line in text.splitlines():
        if line.startswith("## "):
            if current_lines:
                sections.append({"title": current_title, "content": "\n".join(current_lines).strip()})
            current_title = line.replace("## ", "").strip()
            current_lines = []
        else:
            current_lines.append(line)
    if current_lines:
        sections.append({"title": current_title, "content": "\n".join(current_lines).strip()})
    return sections


def search_return_policy(query_or_category: str) -> Dict[str, object]:
    """Retrieve matching return policy rules from the local policy markdown using keyword scoring."""
    normalized = query_or_category.lower().strip()
    tokens = set(re.findall(r"[a-z0-9_]+", normalized))
    sections = _load_policy_sections()

    scored: List[tuple[int, Dict[str, str]]] = []
    for sec in sections:
        haystack = f"{sec['title']} {sec['content']}".lower()
        score = sum(2 if t in sec["title"].lower() else 1 for t in tokens if t in haystack)
        if score > 0:
            scored.append((score, sec))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    matched_sections = [pair[1] for pair in scored[:3]] if scored else sections[:2]

    window_days = get_return_window_days(normalized)
    return {
        "category": normalized or "general",
        "return_window_days": window_days,
        "auto_refund_limit_inr": 5000,
        "matched_sections": matched_sections,
        "summary": (
            f"Category '{normalized or 'general'}' has a {window_days}-day return window from delivery. "
            "Refunds above ₹5,000 require human review and escalation."
        ),
    }
