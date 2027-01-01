"""
글 단계(1~5) 기준표 · 다음 질문 단계 정하기 · 도움말 · 학교 국어와의 연결

- 학년이 아니라 글에 나타난 모습으로 단계를 정합니다. 3~6학년이 같은 기준을 씁니다.
- 다섯 단계는 이 앱이 만든 기준이며 교육부의 공식 단계가 아닙니다.
- 아이 화면에는 단계 번호를 보여 주지 않습니다. 질문과 도움말만 보여 줍니다.
"""

import math
import re

DIMS = ("vocabulary", "grammar", "logic", "empathy")
DIM_NAMES = {"vocabulary": "어휘", "grammar": "문법", "logic": "논리", "empathy": "공감"}

# 기준이 바뀌면 이 번호를 올립니다. 번호가 다른 글끼리는 점수를 비교하지 않습니다.
# (번호가 없는 글은 1 = '5학년 평균' 기준으로 평가한 예전 글)
RUBRIC_VERSION = 2

START_LEVEL = 3       # 처음에는 누구나 3단계 질문
MIN_ESSAYS = 2        # 이만큼 쓰면 AI가 임시 단계를 정함
RECENT_ESSAYS = 3     # 글이 쌓이면 최근 몇 편으로 단계를 다시 맞출지

RUBRIC = {
    "vocabulary": [
        "'재미있다, 좋다' 같은 낱말만 되풀이한다",
        "쉬운 낱말로 뜻은 전하지만 같은 낱말이 잦다",
        "마음이나 생각을 나타내는 알맞은 낱말을 쓴다 (용기, 걱정)",
        "상황에 꼭 맞는 낱말을 여러 개 쓰고 되풀이가 적다",
        "믿음, 책임 같은 추상적인 낱말을 자기 말로 풀어 쓴다",
    ],
    "grammar": [
        "문장이 끝맺어지지 않거나, 뜻을 알기 어려운 곳이 있다",
        "짧은 문장은 완성하지만 맞춤법과 띄어쓰기를 자주 틀린다",
        "문장 대부분이 바르고, 이어 주는 말을 쓴다. 실수가 몇 군데 있다",
        "실수가 드물고, 긴 문장도 앞뒤가 맞는다",
        "실수가 거의 없고, 문장의 길이와 짜임이 다양하다",
    ],
    "logic": [
        "질문에 대한 답이 없거나 줄거리만 있다",
        "답은 있지만 이유가 없거나 '그냥, 좋아서'에 그친다",
        "답과 알맞은 이유가 하나 있다",
        "이야기 속 장면이나 행동으로 이유를 뒷받침한다",
        "근거가 서로 이어지고, 다른 생각도 살핀 뒤 정리한다",
    ],
    "empathy": [
        "'재미있었다'처럼 책 전체의 소감만 있다",
        "'불쌍하다'처럼 인물에 대한 느낌을 한마디로 쓴다",
        "인물의 마음과 그 까닭을 짐작한다",
        "인물의 처지를 자기 경험이나 생각과 잇는다",
        "여러 인물의 입장을 헤아리거나 이야기의 뜻을 삶과 세상으로 넓힌다",
    ],
}

# 도움말: 영역마다, 지금 단계에서 다음 단계로 가는 한 가지 (아이가 읽는 글)
HELPS = {
    "vocabulary": [
        "'재미있다', '좋다' 대신 다른 낱말을 하나 써 보세요. 예를 들면 '놀랍다', '뿌듯하다'가 있어요.",
        "같은 낱말을 여러 번 썼다면, 하나는 뜻이 비슷한 다른 낱말로 바꿔 보세요.",
        "장면이나 마음에 꼭 맞는 낱말을 골라 써 보세요. 예를 들면 '망설이다', '막막하다'가 있어요.",
        "'믿음', '책임' 같은 낱말을 하나 골라, 그 뜻을 내 말로 풀어 써 보세요.",
        "내 글에서 가장 중요한 낱말을 하나 골라, 왜 그 낱말인지 써 보세요.",
    ],
    "grammar": [
        "한 문장에 한 가지 생각만 쓰고, 끝에 마침표를 찍어 보세요.",
        "다 쓴 뒤 소리 내어 읽으며 띄어쓰기와 맞춤법을 살펴보세요.",
        "'그래서', '하지만'으로 문장을 이어 보고, 틀린 글자가 없는지 다시 읽어 보세요.",
        "짧은 문장과 긴 문장을 섞어서 써 보세요.",
        "가장 마음에 드는 문장을 하나 골라, 더 또렷하게 다듬어 보세요.",
    ],
    "logic": [
        "질문에 대한 내 답을 맨 앞에 한 문장으로 써 보세요.",
        "내 생각 뒤에 '왜냐하면'으로 이유를 하나 붙여 보세요.",
        "내 이유를 잘 보여 주는 이야기 속 장면을 하나 넣어 보세요.",
        "나와 다르게 생각하는 사람은 뭐라고 할까요? 그 생각을 쓰고, 내 생각으로 답해 보세요.",
        "글을 쓰면서 새로 알게 된 생각을 마지막에 한 문장으로 정리해 보세요.",
    ],
    "empathy": [
        "이야기 속 인물을 한 명 골라, 그 인물의 기분을 한 문장 써 보세요.",
        "인물의 마음을 쓰고, 왜 그런 마음이 들었을지도 써 보세요.",
        "나도 인물과 비슷한 마음이 든 적이 있나요? 그때 이야기를 한 문장 넣어 보세요.",
        "다른 인물은 어떤 마음이었을까요? 그 마음도 한 문장 써 보세요.",
        "이 이야기가 우리 생활에 주는 뜻을 한 문장 써 보세요.",
    ],
}

# '이렇게 고쳐 보면 좋아요'에 붙이는 빈칸 틀. AI가 답을 대신 써 주지 않도록 틀은 여기 있는 것만 씁니다.
# 문법은 낱말을 바로 고쳐 알려 주면 되므로 틀이 없습니다.
FRAMES = {
    "vocabulary": [
        "이 장면에서 나는 ___ 마음이 들었어요.",
        "이 장면에서 나는 ___ 마음이 들었어요.",
        "이 장면에서 나는 ___ 마음이 들었어요.",
        "내가 생각하는 '___'의 뜻은 ___예요.",
        "내가 생각하는 '___'의 뜻은 ___예요.",
    ],
    "logic": [
        "나는 ___라고 생각해요.",
        "나는 ___라고 생각해요. 왜냐하면 ___ 때문이에요.",
        "___ 장면을 보면 ___라는 것을 알 수 있어요.",
        "___라고 생각하는 사람도 있을 거예요. 하지만 나는 ___라고 생각해요.",
        "이 글을 쓰면서 ___라는 것을 새로 알게 됐어요.",
    ],
    "empathy": [
        "___의 마음은 ___ 것 같아요.",
        "___의 마음은 ___ 것 같아요. 왜냐하면 ___ 때문이에요.",
        "나도 ___ 때 비슷한 마음이 든 적이 있어요.",
        "___의 마음도 생각해 보면, ___ 것 같아요.",
        "이 이야기를 읽고 우리 생활에서 ___을 떠올렸어요.",
    ],
}

# 평균이 같을 때 도움말을 고르는 순서. 질문이 이미 논리 단계에 맞으므로 논리는 마지막입니다.
HELP_PRIORITY = ("empathy", "vocabulary", "grammar", "logic")

# 2022 개정 국어과 교육과정(교육부 고시 제2022-33호 [별책 5])의 성취기준 문장.
# 어느 단계와 가까운지는 이 앱의 해석입니다.
STANDARDS = [
    ("4국03-01", "중심 문장과 뒷받침 문장을 갖추어 문단을 쓰고, 문장과 문단을 중심으로 고쳐 쓴다.", "논리 3~4단계"),
    ("4국03-03", "대상에 대한 자신의 의견과 그렇게 생각한 이유가 드러나게 글을 쓴다.", "논리 3단계"),
    ("4국05-02", "자신의 경험을 바탕으로 작품 속 세계와 현실 세계를 비교하여 작품을 감상한다.", "공감 4단계"),
    ("6국03-02", "적절한 근거를 사용하고 인용의 출처를 밝히며 주장하는 글을 쓴다.", "논리 4~5단계"),
    ("6국05-06", "작품을 읽고 자신의 삶과 연관 지어 성찰하는 태도를 지닌다.", "공감 5단계"),
]


def rubric_prompt() -> str:
    """AI에게 주는 영역별 1~5단계 기준"""
    lines = []
    for dim in DIMS:
        lines.append(f"[{DIM_NAMES[dim]} {dim}]")
        lines += [f"  {n}점: {text}" for n, text in enumerate(RUBRIC[dim], 1)]
    return "\n".join(lines)


def standards_prompt() -> str:
    return "\n".join(f"  [{code}] {text} ({near}와 가까움)" for code, text, near in STANDARDS)


def round_half_down(value: float) -> int:
    """반올림하되, 꼭 가운데(2.5 등)면 낮은 단계로 둡니다."""
    return max(1, min(5, math.ceil(value - 0.5)))


_SENTENCE_END = re.compile(r"(?:(?<!보)다|요|까|죠|네|음|함|자)(?=[\s.!?,\"'”’]|$)")


def is_one_sentence(text: str) -> bool:
    """한 문장 이하인지 어림합니다. 마침표를 빼먹는 아이가 많아 '~다, ~요' 같은 끝맺음도 셉니다."""
    by_mark = len([s for s in re.split(r"[.!?\n]+", text) if s.strip()])
    return max(by_mark, len(_SENTENCE_END.findall(text))) <= 1


_QUOTED = re.compile(r"['\"‘“]([^'\"‘’“”]*)['\"’”]")
LONG_QUOTE = 12  # 이보다 긴 따옴표 글은 낱말 고치기가 아니라 '대신 써 준 문장'으로 봅니다.


def _remove_written_answers(improve: str, student_text: str) -> str:
    """AI가 지어 준 예시 문장이 든 문장을 뺍니다. 맞춤법 고치기('나쁜 것')와 학생 글 인용은 남깁니다."""
    out, pos = [], 0
    for m in _QUOTED.finditer(improve):
        if m.start() < pos:
            continue
        quote = m.group(1).strip()
        if len(quote) <= LONG_QUOTE or quote.rstrip(".!?… ") in student_text:
            continue
        # 따옴표가 든 문장의 처음(앞 문장이 끝난 곳)부터 끝까지 뺍니다.
        before = improve[pos:m.start()]
        starts = [x.end() for x in re.finditer(r"[.!?]\s+|\n+", before)]
        out.append(before[:starts[-1]] if starts else "")
        end = re.search(r"[.!?\n]|$", improve[m.end():])
        pos = m.end() + end.end()
    out.append(improve[pos:])
    return re.sub(r"[ \t]{2,}", " ", "".join(out)).strip()


def improve_with_frame(improve: str, focus, scores: dict, student_text: str) -> str:
    """고칠 점 = AI의 조언(답을 써 준 문장은 뺌) + 미리 정한 빈칸 틀 하나"""
    def level(dim):
        try:
            return max(1, min(5, int(scores.get(dim))))
        except (TypeError, ValueError):
            return START_LEVEL

    if focus not in DIMS:
        focus = min(HELP_PRIORITY, key=level)
    n = level(focus) - 1
    text = _remove_written_answers(improve, student_text) or HELPS[focus][n]
    frame = FRAMES.get(focus)
    return f"{text}\n이 틀에 내 생각을 채워 보세요: “{frame[n]}”" if frame else text


def rubric_version(essay: dict) -> int:
    return (essay.get("evaluation") or {}).get("rubric_version") or 1


def counts_for_level(essay: dict) -> bool:
    """단계 계산에 쓰는 글인지 (지금 기준으로 평가했고, 제외 표시가 없는 글)"""
    ev = essay.get("evaluation") or {}
    return rubric_version(essay) == RUBRIC_VERSION and not ev.get("level_excluded")


def score_of(essay: dict, dim: str) -> int:
    return int((((essay.get("evaluation") or {}).get("dimensions") or {}).get(dim) or {}).get("value") or 0)


def comparable(essays: list) -> list:
    """서로 점수를 견주어도 되는 글만 고릅니다. 예전 기준 점수와 지금 기준 점수는 섞지 않습니다."""
    current = [e for e in essays if rubric_version(e) == RUBRIC_VERSION]
    return [e for e in current if counts_for_level(e)] or current or essays


def help_by_id(help_id):
    """'empathy-2' 같은 도움말 번호로 도움말을 찾습니다. 없으면 None"""
    m = re.fullmatch(r"([a-z]+)-([1-5])", help_id) if isinstance(help_id, str) else None
    if not m or m.group(1) not in HELPS:
        return None
    return {"id": help_id, "text": HELPS[m.group(1)][int(m.group(2)) - 1]}


def plan_for(essays: list) -> dict:
    """한 학생의 글 전체를 보고 다음 글의 질문 단계와 도움말을 정합니다.

    source: start = 아직 2편이 안 됨(3단계 질문), ai = AI가 정한 임시 단계, teacher = 선생님이 정한 단계
    """
    def submitted(e):
        return (e.get("student_essay") or {}).get("submitted_at") or ""

    counted = sorted((e for e in essays if counts_for_level(e)), key=submitted, reverse=True)
    plan = {"level": START_LEVEL, "source": "start", "counted": len(counted), "needed": MIN_ESSAYS,
            "recent": 0, "levels": None, "help_dim": None, "help": None}
    if len(counted) >= MIN_ESSAYS:
        recent = counted[:RECENT_ESSAYS]
        avg = {d: sum(score_of(e, d) for e in recent) / len(recent) for d in DIMS}
        levels = {d: round_half_down(avg[d]) for d in DIMS}
        weakest = min(HELP_PRIORITY, key=lambda d: avg[d])
        plan.update(level=levels["logic"], source="ai", recent=len(recent), levels=levels,
                    help_dim=weakest, help=help_by_id(f"{weakest}-{levels[weakest]}"))

    # 선생님이 정한 단계는 글에 함께 적어 둡니다. 가장 나중에 정한 것만 씁니다. (level 이 None 이면 '자동')
    overrides = [e["level_override"] for e in essays if e.get("level_override")]
    if overrides:
        latest = max(overrides, key=lambda o: o.get("set_at") or "")
        if latest.get("level"):
            plan.update(level=latest["level"], source="teacher")
    return plan


GRADES = {"4": "3~4학년", "6": "5~6학년"}
AREAS = {"01": "듣기·말하기", "02": "읽기", "03": "쓰기", "04": "문법", "05": "문학", "06": "매체"}


def _school_link(lead: str, code: str) -> dict:
    """성취기준 번호는 학부모가 알기 어려우므로, 몇 학년 어느 영역에서 무엇을 배우는지 풀어 씁니다."""
    goal = next(text for c, text, _ in STANDARDS if c == code)
    return {"text": f"{lead} {GRADES[code[0]]} 국어 {AREAS[code[2:4]]}에서 배우는 이 내용과 이어져요.", "goal": goal, "code": code}


def school_links(avg: dict) -> list:
    """학부모 리포트의 '학교 국어와 이어지는 점'. 성적에 대한 약속은 쓰지 않습니다."""
    logic, empathy = round_half_down(avg["logic"]), round_half_down(avg["empathy"])
    if logic >= 4:
        first = ("근거를 들어 생각을 펼치는 모습은", "6국03-02")
    elif logic == 3:
        first = ("생각과 이유를 함께 쓰는 모습은", "4국03-03")
    else:
        first = ("생각에 이유를 붙이는 연습은", "4국03-03")
    if empathy >= 5:
        second = ("이야기를 삶으로 넓혀 생각하는 모습은", "6국05-06")
    elif empathy == 4:
        second = ("인물의 처지를 자기 경험과 잇는 모습은", "4국05-02")
    else:
        second = ("인물의 마음을 헤아리는 연습은", "4국05-02")
    return [_school_link(*first), _school_link(*second)]


def explain_link(link: dict) -> dict:
    """번호만 적혀 있던 예전 리포트의 문장도 새 설명으로 보여 줍니다. (저장된 리포트는 바꾸지 않음)"""
    if link.get("goal") or not any(c == link.get("code") for c, _, _ in STANDARDS):
        return link
    return _school_link(re.split(r" \d~\d학년 국어", link.get("text") or "")[0], link["code"])
